import * as React from "react"
import { prefersReducedMotion } from "@/lib/theme"

const SPEED = 28 // px per second
const REST_MS = 1600 // short stop at each end
const PAUSE_MS = 2500 // pause after the visitor has moved the text

type Props = { text: string; className?: string }

// One cycle: rest on the left, move right, rest on the right, move back to the left.
function cycle(max: number) {
  const travel = (max / SPEED) * 1000
  return { travel, total: 2 * (REST_MS + travel) }
}

/** Position (px from the left) and direction at time t (ms) within the cycle. */
function positionAt(t: number, max: number): { pos: number; dir: 1 | -1 } {
  const { travel, total } = cycle(max)
  const time = ((t % total) + total) % total
  if (time < REST_MS) return { pos: 0, dir: 1 }
  if (time < REST_MS + travel) return { pos: ((time - REST_MS) / travel) * max, dir: 1 }
  if (time < 2 * REST_MS + travel) return { pos: max, dir: -1 }
  return { pos: max - ((time - 2 * REST_MS - travel) / travel) * max, dir: -1 }
}

/** The inverse of positionAt: the time within the cycle for a given position and direction. */
function timeAt(pos: number, dir: 1 | -1, max: number) {
  const { travel } = cycle(max)
  const progress = Math.min(1, Math.max(0, pos / max))
  return dir > 0 ? REST_MS + progress * travel : 2 * REST_MS + travel + (1 - progress) * travel
}

/** The phase at time t: which edges have to fade, and how many ms until the next phase. */
function phaseAt(t: number, max: number) {
  const { travel, total } = cycle(max)
  const time = ((t % total) + total) % total
  const ends = [REST_MS, REST_MS + travel, 2 * REST_MS + travel, total]
  const index = ends.findIndex((end) => time < end)
  // rest on the left | move right | rest on the right | move left
  const fades = ([[false, true], [true, true], [true, false], [true, true]] as const)[index]
  return { left: fades[0], right: fades[1], remaining: ends[index] - time }
}

/**
 * One line of text that is never cut off. When it is wider than its box, the text slowly moves to
 * the end, stops, and comes back (like the song title in a music player). Visitors can also move it
 * themselves: drag with the mouse, swipe on a touch screen, or scroll on a trackpad.
 * With "reduce motion" turned on in the OS the text stays still, but it can still be moved.
 *
 * The automatic movement is a translate animation (Web Animations API), so the compositor runs it
 * without work per frame on the main thread. As soon as a visitor moves the text, the animation
 * stops and its position is handed over to normal scrolling; after a pause it continues from there.
 */
export function ScrollingText({ text, className = "" }: Props) {
  const boxRef = React.useRef<HTMLDivElement | null>(null)
  const textRef = React.useRef<HTMLSpanElement | null>(null)
  const drag = React.useRef<{ x: number; left: number } | null>(null)
  // Filled in by the auto-scroll effect: the drag handlers call it to stop and resume the movement.
  const control = React.useRef({ hold: () => {}, release: () => {} })
  // true while the automatic movement is running; scrollLeft is then always 0 and not the text position.
  const animating = React.useRef(false)
  const [max, setMax] = React.useState(0)
  const [reduceMotion] = React.useState(prefersReducedMotion)
  const overflowing = max > 2

  // The left/right edge fades only while there is hidden text on that side.
  const setFades = React.useCallback((left: boolean, right: boolean) => {
    const box = boxRef.current
    if (!box) return
    box.style.setProperty("--fade-l", left ? "14px" : "0px")
    box.style.setProperty("--fade-r", right ? "18px" : "0px")
  }, [])
  const fadesForScroll = React.useCallback((scrollLeft: number, limit: number) => setFades(scrollLeft > 1, scrollLeft < limit - 1), [setFades])

  // Text width compared with its box. The text is observed too, because its width changes once the font loads.
  React.useEffect(() => {
    const box = boxRef.current
    const span = textRef.current
    if (!box || !span) return
    const measure = () => setMax(Math.max(0, span.offsetWidth - box.clientWidth))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    observer.observe(span)
    return () => observer.disconnect()
  }, [text])

  React.useEffect(() => {
    const box = boxRef.current
    const span = textRef.current
    if (!box || !span) return
    fadesForScroll(box.scrollLeft, max)
    if (!overflowing || reduceMotion) return
    const { travel, total } = cycle(max)

    let animation: Animation | null = null
    let fadeTimer = 0
    let resumeTimer = 0
    let hovered = false
    let held = false // being dragged
    let dir: 1 | -1 = 1

    // The fading edges change only at phase boundaries, so four updates per cycle are enough.
    const scheduleFades = () => {
      window.clearTimeout(fadeTimer)
      if (!animation || animation.playState !== "running") return
      const phase = phaseAt(Number(animation.currentTime ?? 0), max)
      setFades(phase.left, phase.right)
      fadeTimer = window.setTimeout(scheduleFades, phase.remaining + 20)
    }

    const start = (fromTime: number) => {
      animation = span.animate(
        [
          { translate: "0 0", offset: 0 },
          { translate: "0 0", offset: REST_MS / total },
          { translate: `${-max}px 0`, offset: (REST_MS + travel) / total },
          { translate: `${-max}px 0`, offset: (2 * REST_MS + travel) / total },
          { translate: "0 0", offset: 1 },
        ],
        { duration: total, iterations: Infinity }
      )
      animation.currentTime = fromTime
      animating.current = true
      if (hovered) animation.pause()
      scheduleFades()
    }

    // Switch to normal scrolling: stop the animation and hand its position over to scrollLeft.
    const toScroll = () => {
      window.clearTimeout(resumeTimer)
      window.clearTimeout(fadeTimer)
      if (!animation) return
      const at = positionAt(Number(animation.currentTime ?? 0), max)
      dir = at.dir
      animation.cancel()
      animation = null
      animating.current = false
      box.scrollLeft = at.pos
      fadesForScroll(at.pos, max)
    }

    // Go back to the animation from the current scroll position, in the same direction as before.
    const resumeLater = () => {
      window.clearTimeout(resumeTimer)
      resumeTimer = window.setTimeout(() => {
        if (hovered || held || animation) return
        const pos = box.scrollLeft
        box.scrollLeft = 0
        start(timeAt(pos, dir, max))
      }, PAUSE_MS)
    }

    const onEnter = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return
      hovered = true
      animation?.pause()
      window.clearTimeout(fadeTimer)
    }
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return
      hovered = false
      if (animation) {
        animation.play()
        scheduleFades()
      } else if (!held) {
        resumeLater()
      }
    }
    const onTouchStart = () => toScroll()
    const onTouchEnd = () => resumeLater()
    const onWheel = () => {
      toScroll()
      resumeLater()
    }

    control.current = {
      hold: () => {
        held = true
        toScroll()
      },
      release: () => {
        held = false
        resumeLater()
      },
    }
    box.addEventListener("pointerenter", onEnter)
    box.addEventListener("pointerleave", onLeave)
    box.addEventListener("touchstart", onTouchStart, { passive: true })
    box.addEventListener("touchend", onTouchEnd, { passive: true })
    box.addEventListener("wheel", onWheel, { passive: true })

    box.scrollLeft = 0
    start(0)

    return () => {
      window.clearTimeout(fadeTimer)
      window.clearTimeout(resumeTimer)
      animation?.cancel()
      animating.current = false
      control.current = { hold: () => {}, release: () => {} }
      box.removeEventListener("pointerenter", onEnter)
      box.removeEventListener("pointerleave", onLeave)
      box.removeEventListener("touchstart", onTouchStart)
      box.removeEventListener("touchend", onTouchEnd)
      box.removeEventListener("wheel", onWheel)
    }
  }, [max, overflowing, reduceMotion, setFades, fadesForScroll])

  // Dragging with the mouse. On touch screens a swipe is enough, because the box really scrolls.
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!overflowing || e.pointerType !== "mouse" || e.button !== 0) return
    control.current.hold()
    drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current) e.currentTarget.scrollLeft = drag.current.left - (e.clientX - drag.current.x)
  }
  const endDrag = () => {
    if (!drag.current) return
    drag.current = null
    control.current.release()
  }

  const fade = "linear-gradient(to right, transparent, #000 var(--fade-l, 0px), #000 calc(100% - var(--fade-r, 18px)), transparent)"

  return (
    <div
      ref={boxRef}
      className={`min-w-0 no-scrollbar overflow-x-auto overflow-y-hidden whitespace-nowrap ${overflowing ? "cursor-grab select-none active:cursor-grabbing" : ""} ${className}`}
      style={overflowing ? { maskImage: fade, WebkitMaskImage: fade } : undefined}
      title={overflowing ? text : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onScroll={(e) => {
        if (!animating.current) fadesForScroll(e.currentTarget.scrollLeft, max)
      }}
    >
      <span ref={textRef} className="inline-block pr-1">
        {text}
      </span>
    </div>
  )
}
