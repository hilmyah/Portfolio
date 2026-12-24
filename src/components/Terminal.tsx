import * as React from "react"
import type { ComponentType } from "react"
import { Reveal } from "@/components/Reveal"
import { usePauseOffscreen } from "@/lib/usePauseOffscreen"

type LoadState = { Window: ComponentType } | "waiting" | "failed"

/**
 * The terminal code (about 11 KB gzip, plus the JetBrains Mono font) loads only when this section
 * is about to become visible. When the page opens, the bandwidth goes to the profile photo first.
 * The terminal window is not visible while waiting anyway (see .terminal-window in index.css), so
 * an empty box as tall as the window is enough to keep the layout from shifting.
 */
function useTerminalWindow(section: React.RefObject<HTMLElement | null>): LoadState {
  const [state, setState] = React.useState<LoadState>("waiting")

  React.useEffect(() => {
    const el = section.current
    if (!el) return
    let active = true
    const load = () =>
      import("@/components/TerminalWindow")
        .then((m) => active && setState({ Window: m.TerminalWindow }))
        .catch(() => active && setState("failed"))

    if (!("IntersectionObserver" in window)) {
      load()
      return () => {
        active = false
      }
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        load()
      },
      { rootMargin: "300px 0px" }
    )
    observer.observe(el)
    return () => {
      active = false
      observer.disconnect()
    }
  }, [section])

  return state
}

export function Terminal() {
  const sectionRef = React.useRef<HTMLElement | null>(null)
  usePauseOffscreen(sectionRef)
  const terminal = useTerminalWindow(sectionRef)

  return (
    <section ref={sectionRef} id="terminal" className="relative mx-auto max-w-6xl scroll-mt-32 px-4 py-16">
      <Reveal>
        <h2 className="font-black text-2xl md:text-3xl mb-6 underline-scribble inline-block">Terminal</h2>
      </Reveal>
      {typeof terminal === "object" ? (
        <terminal.Window />
      ) : (
        <div className="min-h-[calc(26rem+82px)]">
          {terminal === "failed" && (
            <p className="text-sm text-muted-foreground">The terminal could not be loaded. Refresh the page to try again.</p>
          )}
        </div>
      )}
    </section>
  )
}
