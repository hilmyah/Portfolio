#!/usr/bin/env bash
# Zero-downtime portfolio deploy. Run as hilmy, not root:
#
#   bash ~/projects/Portfolio/server/deploy.sh            pull the latest commit, build, activate
#   bash ~/projects/Portfolio/server/deploy.sh rollback   go back to the previous release
#   bash ~/projects/Portfolio/server/deploy.sh purge      purge fixed-name files from Cloudflare
#
# Why not build straight into the folder nginx serves: vite build empties dist/ first, so the site
# would answer 404 during the build, and old JS files that open tabs still need (the terminal chunk)
# would be gone. Here dist/ is only the build folder. The result is copied to
# releases/<time>-<commit>, hashed assets of the previous release are kept for KEEP_ASSET_DAYS days
# (for open tabs and old HTML still in the Cloudflare cache), and the current symlink that nginx
# uses is moved in one step.
# When changes under server/ need root (nginx, netapi), the commands are printed at the end.
set -euo pipefail
umask 022

REPO=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
SITE=$(dirname -- "$REPO")/portfolio-releases # nginx: root <SITE>/current;
ENV_FILE=${PORTFOLIO_DEPLOY_ENV:-$HOME/.config/portfolio-deploy.env} # CF_ZONE_ID and CF_API_TOKEN
SITE_URL=https://hilmyah.my.id
KEEP_RELEASES=5
KEEP_ASSET_DAYS=14

log() { printf '==> %s\n' "$*"; }
warn() { printf 'warning: %s\n' "$*" >&2; }
die() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}

current_release() {
  if [[ -L "$SITE/current" ]]; then readlink -f -- "$SITE/current"; fi
}

releases() {
  find "$SITE/releases" -mindepth 1 -maxdepth 1 -type d | sort
}

# Copy hashed assets younger than KEEP_ASSET_DAYS days from release $1 to release $2. Existing files
# are left alone, since the same name means the same content. cp -p keeps the file time, so the age
# counts from the build that first created the file.
keep_assets() {
  local f
  [[ -d "$1/assets" ]] || return 0
  while IFS= read -r -d '' f; do
    [[ -e "$2/assets/${f##*/}" ]] || cp -p -- "$f" "$2/assets/"
  done < <(find "$1/assets" -maxdepth 1 -type f -mtime "-$KEEP_ASSET_DAYS" -print0)
}

# Point the current symlink at release $1. mv -T uses rename(), so nginx always sees one complete
# release, never a half-finished folder.
activate() {
  ln -sfn -- "releases/${1##*/}" "$SITE/current.next"
  mv -Tf -- "$SITE/current.next" "$SITE/current"
}

# Fixed-name files (outside assets/) that are new or changed in release $2 compared with release $1,
# plus those that no longer exist. An empty $1 means every file in $2.
changed_files() {
  local p
  while IFS= read -r -d '' p; do
    [[ -n "$1" ]] && cmp -s -- "$1/$p" "$2/$p" || printf '%s\n' "$p"
  done < <(cd -- "$2" && find . -type f ! -path './assets/*' ! -name '*.br' -printf '%P\0')
  [[ -n "$1" ]] || return 0
  while IFS= read -r -d '' p; do
    [[ -e "$2/$p" ]] || printf '%s\n' "$p"
  done < <(cd -- "$1" && find . -type f ! -path './assets/*' ! -name '*.br' -printf '%P\0')
}

# Purge the Cloudflare cache for files that differ between releases $1 and $2.
purge() {
  local files=() paths=() f
  mapfile -t files < <(changed_files "$1" "$2")
  if ((${#files[@]} == 0)); then
    log "no fixed-name files changed, Cloudflare cache left as is"
    return 0
  fi
  for f in "${files[@]}"; do
    paths+=("$f")
    [[ "$f" != index.html ]] || paths+=("")
  done
  if [[ ! -r "$ENV_FILE" ]]; then
    warn "$ENV_FILE does not exist, so the Cloudflare cache was not purged: ${#paths[@]} URLs (HTML included) may show the old version until the cache expires."
    return 0
  fi
  [[ "$(stat -c %a -- "$ENV_FILE")" == 600 ]] || warn "$ENV_FILE contains an API token, run: chmod 600 $ENV_FILE"
  log "URLs to purge from the Cloudflare cache: ${#paths[@]}"
  (
    set -a
    # shellcheck source=/dev/null
    . "$ENV_FILE"
    set +a
    node "$REPO/server/purge-cloudflare.mjs" "$SITE_URL" "${paths[@]}"
  ) || warn "purge failed (the new release stays active); retry with: bash $REPO/server/deploy.sh purge"
}

# Delete old releases, keeping the newest KEEP_RELEASES and the active one.
prune() {
  local current all=() d n
  current=$(current_release)
  mapfile -t all < <(releases)
  n=$((${#all[@]} - KEEP_RELEASES))
  ((n > 0)) || return 0
  for d in "${all[@]:0:n}"; do
    [[ "$d" == "$current" ]] || rm -rf -- "$d"
  done
}

# Root commands needed by changes under server/ since commit $1. Empty: first deploy.
root_steps() {
  local changed
  if [[ -z "$1" ]]; then
    cat <<EOF

First deploy with release folders. Once only, as root (su -):
  apt install libnginx-mod-http-brotli-static
  cp $REPO/server/nginx/portfolio.conf /etc/nginx/sites-available/portfolio.conf
  cp $REPO/server/nginx/security-headers.conf /etc/nginx/snippets/portfolio-security-headers.conf
  nginx -t && systemctl reload nginx
EOF
    return 0
  fi
  if ! changed=$(git -C "$REPO" diff --name-only "$1" HEAD -- server/ 2>/dev/null); then
    warn "commit $1 not found, check yourself whether server/ changed"
    return 0
  fi
  [[ -n "$changed" ]] || return 0
  local steps=()
  if grep -q '^server/nginx/' <<<"$changed"; then
    steps+=("cp $REPO/server/nginx/portfolio.conf /etc/nginx/sites-available/portfolio.conf"
      "cp $REPO/server/nginx/security-headers.conf /etc/nginx/snippets/portfolio-security-headers.conf"
      "nginx -t && systemctl reload nginx")
  fi
  if grep -q '^server/hilmy-netapi.service$' <<<"$changed"; then
    steps+=("cp $REPO/server/hilmy-netapi.service /etc/systemd/system/" "systemctl daemon-reload" "systemctl restart hilmy-netapi")
  elif grep -qE '^server/(netapi\.mjs|resolv\.conf)$' <<<"$changed"; then
    steps+=("systemctl restart hilmy-netapi")
  fi
  ((${#steps[@]})) || return 0
  printf '\nFiles under server/ changed. Run as root (su -):\n'
  printf '  %s\n' "${steps[@]}"
}

deploy() {
  local current previous_commit commit id new lock_hash stamp installed
  current=$(current_release)
  previous_commit=${current:+${current##*-}}
  cd -- "$REPO"
  commit=$(git rev-parse --short=12 HEAD)

  # Reinstall node_modules only when package-lock.json changed since the last successful npm ci. The
  # stamp is written after the build succeeds: npm can exit with code 0 even though the install
  # failed ("Exit handler never called!"), and this way the next deploy repeats npm ci instead of
  # failing at the build again.
  stamp="$REPO/node_modules/.deploy-lock-sha256"
  lock_hash=$(sha256sum package-lock.json | cut -d' ' -f1)
  installed=0
  if [[ ! -f "$stamp" || "$(<"$stamp")" != "$lock_hash" ]]; then
    log "npm ci"
    rm -f -- "$stamp"
    npm ci --no-audit --no-fund
    installed=1
  fi

  log "build $commit"
  npm run build
  ((installed == 0)) || printf '%s\n' "$lock_hash" >"$stamp"

  id="$(date +%Y%m%d-%H%M%S)-$commit"
  new="$SITE/releases/$id"
  [[ ! -e "$new" ]] || die "$new already exists, try again in a second"
  cp -a -- "$REPO/dist" "$new"
  [[ -z "$current" ]] || keep_assets "$current" "$new"
  activate "$new"
  log "active: $id"

  purge "$current" "$new"
  prune
  root_steps "$previous_commit"
}

rollback() {
  local current all=() i target
  current=$(current_release)
  [[ -n "$current" ]] || die "there is no active release yet"
  mapfile -t all < <(releases)
  for ((i = ${#all[@]} - 1; i > 0; i--)); do
    [[ "${all[i]}" != "$current" ]] || break
  done
  ((i > 0)) || die "no release is older than ${current##*/}"
  target=${all[i - 1]}
  # Tabs that already loaded the rolled-back version can still load its chunks.
  keep_assets "$current" "$target"
  activate "$target"
  log "active: ${target##*/} (rolled back from ${current##*/})"
  purge "$current" "$target"
}

main() {
  [[ $EUID -ne 0 ]] || die "run this as hilmy, not root"
  case "${1:-}" in
    "")
      # Pull first, then run the version of this script that was just pulled.
      git -C "$REPO" pull --ff-only
      exec bash "$REPO/server/deploy.sh" --pulled
      ;;
    --pulled | rollback | purge) ;;
    *) die "usage: deploy.sh [rollback|purge]" ;;
  esac

  mkdir -p -- "$SITE/releases"
  exec 9>"$SITE/.deploy.lock"
  flock -n 9 || die "another deploy is running"
  case "$1" in
    --pulled) deploy ;;
    rollback) rollback ;;
    purge)
      local current
      current=$(current_release)
      [[ -n "$current" ]] || die "there is no active release yet"
      purge "" "$current"
      ;;
  esac
}

# One line on purpose: bash has already read exit before main runs, so a script that changes on disk
# (git pull) is not read halfway through.
main "$@"; exit $?
