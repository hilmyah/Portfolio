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
    <div className="page-width pt-8">
      <section aria-label="Page not found" className="pen-box bg-card px-4 py-3 text-[13px] leading-[1.6] md:text-sm">
        <p className="break-words">
          <span className="text-emerald-700 dark:text-emerald-300">
            {PROMPT_USER}@{PROMPT_HOST}
          </span>
          <span className="text-muted-foreground">:</span>
          <span className="text-pen">~</span>
          <span className="text-muted-foreground">$</span> cd {path}
        </p>
        <p className="break-words text-rose-700 dark:text-rose-300">bash: cd: {path}: No such file or directory</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-muted-foreground">Page not found.</span>
          <button
            type="button"
            onClick={goHome}
            className="pen-box-sm h-7 shrink-0 bg-card px-2.5 text-xs text-pen transition-colors hover:bg-pen/12 pointer-coarse:h-9"
          >
            cd ~
          </button>
        </div>
      </section>
    </div>
  )
}
