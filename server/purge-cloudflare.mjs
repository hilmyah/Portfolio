// Purges the given files from the Cloudflare cache. Called by server/deploy.sh once a new release
// is active, so changed HTML and files from public/ show up without waiting for it to expire.
//
// Needs CF_ZONE_ID and CF_API_TOKEN in the environment (an API token with the permission Zone >
// Cache Purge > Purge, only for the zone hilmyah.my.id). Only the given URLs are purged, so the
// cache of other subdomains in the same zone is not touched.
//
// usage: node purge-cloudflare.mjs <site url> <path>...
//   path is relative to the site root; "" means the main page (/)

const API = process.env.CF_API_URL ?? "https://api.cloudflare.com/client/v4" // CF_API_URL is for tests only
const BATCH = 100 // maximum URLs per purge request, the same on every Cloudflare plan
const zone = process.env.CF_ZONE_ID ?? ""
const token = process.env.CF_API_TOKEN ?? ""
const [site, ...paths] = process.argv.slice(2)

if (!/^[0-9a-f]{32}$/.test(zone) || !token) {
  console.error("purge: CF_ZONE_ID (32 hex characters) or CF_API_TOKEN is not set")
  process.exit(2)
}
if (!site) {
  console.error("usage: node purge-cloudflare.mjs <site url> <path>...")
  process.exit(2)
}

const urls = paths.map((p) => new URL(p.split("/").map(encodeURIComponent).join("/"), `${site.replace(/\/$/, "")}/`).href)

for (let i = 0; i < urls.length; i += BATCH) {
  let response
  try {
    response = await fetch(`${API}/zones/${zone}/purge_cache`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ files: urls.slice(i, i + BATCH) }),
      signal: AbortSignal.timeout(15_000),
    })
  } catch (error) {
    console.error(`purge: the Cloudflare API could not be reached (${error.cause?.code ?? error.name})`)
    process.exit(1)
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.success !== true) {
    const reason = data.errors?.map((e) => `${e.code} ${e.message}`).join("; ") || `HTTP ${response.status}`
    console.error(`purge: rejected by Cloudflare (${reason})`)
    process.exit(1)
  }
}
console.log(`purge: ${urls.length} URLs purged from the Cloudflare cache`)
