import * as React from "react"
import { PROMPT_HOST, PROMPT_USER } from "@/data"

// nginx answers every URL other than the main page with a 404 status and this page as the body
// (server/nginx/portfolio.conf). This component shows, in terminal style above the portfolio, that
// the address does not exist. The URL is read only after hydration (effect): the prerendered HTML
// is made for "/", so the first render in the browser has to be empty as well.

const HOME_PATHS = new Set(["/", "/index.html"])
const MAX_SHOWN = 64

function missingPath(): string | null {
  const { pathname } = window.location
  if (HOME_PATHS.has(pathname)) return null
  let shown = pathname
  try {
    shown = decodeURIComponent(pathname)
  } catch {
    // broken %-encoding: show it as it is
  }
  return shown.length > MAX_SHOWN ? `${shown.slice(0, MAX_SHOWN - 3)}...` : shown
}

export function NotFound() {
  const [path, setPath] = React.useState<string | null>(null)

  React.useEffect(() => setPath(missingPath()), [])

  React.useEffect(() => {
    if (!path) return
    const title = document.title
    document.title = `Not found | ${title}`
    return () => {
      document.title = title
    }
  }, [path])

  if (!path) return null

  const goHome = () => {
    window.history.replaceState(null, "", "/")
    setPath(null)
  }

  return (
    // pb-4: the stickers above the hero photo stick out at the top and must not cover this box.
    <div className="mx-auto max-w-6xl px-4 pb-4 pt-6">
      <section
        aria-label="Page not found"
        className="rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-3 font-mono text-[13px] leading-[1.6] text-neutral-200 card-shadow md:text-sm"
      >
        <p className="break-words">
          <span className="text-emerald-300">
            {PROMPT_USER}@{PROMPT_HOST}
          </span>
          <span className="text-neutral-500">:</span>
          <span className="text-sky-300">~</span>
          <span className="text-neutral-500">$</span> cd {path}
        </p>
        <p className="break-words text-rose-300">bash: cd: {path}: No such file or directory</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-neutral-400">Page not found.</span>
          <button
            type="button"
            onClick={goHome}
            className="h-7 rounded px-2.5 text-xs text-neutral-300 pointer-coarse:h-9 ring-1 ring-neutral-700 transition-colors hover:bg-neutral-800 hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            cd ~
          </button>
        </div>
      </section>
    </div>
  )
}
