import * as React from "react"
import { Pen } from "@/components/ui/pen"

/** Scroll percentage of the page (whole number from 0 to 100) and whether the button should show. */
function useScrollProgress() {
  const [state, setState] = React.useState({ progress: 0, visible: false })

  React.useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const root = document.documentElement
      const top = window.scrollY || root.scrollTop
      const max = root.scrollHeight - root.clientHeight
      const progress = max > 0 ? Math.round(Math.min(100, Math.max(0, (top / max) * 100))) : 0
      const visible = top > 200
      // Re-render only when the number changes, not on every scroll event.
      setState((s) => (s.progress === progress && s.visible === visible ? s : { progress, visible }))
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("scroll", onScroll)
    }
  }, [])

  return state
}

export function ScrollTop() {
  const { progress, visible } = useScrollProgress()
  if (!visible) return null

  return (
    <button
      onClick={() => window.scrollTo({ top: 0 })}
      className="corner-button right-5 pl-2 pr-3 sm:right-6"
    >
      <Pen name="up" className="bob h-6 w-6 text-pen" />
      <span>
        <span className="max-sm:sr-only">back to </span>top • {progress}%
      </span>
    </button>
  )
}
