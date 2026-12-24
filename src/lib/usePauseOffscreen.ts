import * as React from "react"

/**
 * Marks an element with data-offscreen while it is far from the screen. The CSS in index.css then
 * pauses every animation inside it, because browsers compute running animations on every frame
 * (noticeable while scrolling) even when they are not visible.
 */
export function usePauseOffscreen(ref: React.RefObject<HTMLElement | null>) {
  React.useEffect(() => {
    const el = ref.current
    if (!el || !("IntersectionObserver" in window)) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) delete el.dataset.offscreen
        else el.dataset.offscreen = ""
      },
      { rootMargin: "200px 0px" }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
}
