import * as React from "react"
import { PROFILE } from "@/data"
import { MusicPlayer } from "@/components/MusicPlayer"
import { MarginDoodles, Pen } from "@/components/ui/pen"
import { heroPhotoLoaded, releaseAfterHeroPhoto } from "@/lib/heroPhoto"
import { idle } from "@/lib/idle"
import { prefersReducedMotion } from "@/lib/theme"
import { usePauseOffscreen } from "@/lib/usePauseOffscreen"

// Hobby drawings on both sides of the photo.
const HOBBIES_LEFT = ["laptop", "coffee", "guitar", "books", "film"]
const HOBBIES_RIGHT = ["jacket", "note", "mountain", "croissant", "bike", "scissors"]

/** One column of drawings, each a little off its place so the column does not look like a list. */
function Hobbies({ names }: { names: string[] }) {
  return (
    <div className="flex flex-col justify-around text-pen">
      {names.map((name, i) => (
        <Pen
          key={name}
          name={name}
          className={`h-10 w-10 transition-[scale] hover:scale-125 lg:h-14 lg:w-14 short:h-8 short:w-8 ${idle(i).className}`}
          style={{ ...idle(i).style, translate: `${i % 2 ? 3 : -3}px` }}
        />
      ))}
    </div>
  )
}

/** Tilts the photo toward the cursor. Mouse and trackpad only. */
function useTilt(area: React.RefObject<HTMLDivElement | null>, card: React.RefObject<HTMLDivElement | null>) {
  React.useEffect(() => {
    const areaEl = area.current
    const cardEl = card.current
    if (!areaEl || !cardEl) return
    if (!window.matchMedia("(pointer: fine)").matches || prefersReducedMotion()) return
    let frame = 0
    const apply = (x: number, y: number) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        cardEl.style.setProperty("--tilt-x", `${(x * 7).toFixed(2)}deg`)
        cardEl.style.setProperty("--tilt-y", `${(-y * 7).toFixed(2)}deg`)
      })
    }
    const clamp = (v: number) => Math.max(-1, Math.min(1, v))
    const onMove = (e: PointerEvent) => {
      const r = cardEl.getBoundingClientRect()
      cardEl.dataset.tilting = "true"
      apply(clamp(((e.clientX - r.left) / r.width) * 2 - 1), clamp(((e.clientY - r.top) / r.height) * 2 - 1))
    }
    const onLeave = () => {
      delete cardEl.dataset.tilting
      apply(0, 0)
    }
    areaEl.addEventListener("pointermove", onMove)
    areaEl.addEventListener("pointerleave", onLeave)
    return () => {
      cancelAnimationFrame(frame)
      areaEl.removeEventListener("pointermove", onMove)
      areaEl.removeEventListener("pointerleave", onLeave)
    }
  }, [area, card])
}

export function Hero() {
  const boxRef = React.useRef<HTMLDivElement | null>(null)
  const cardRef = React.useRef<HTMLDivElement | null>(null)
  const sectionRef = React.useRef<HTMLElement | null>(null)
  const photoRef = React.useRef<HTMLImageElement | null>(null)
  useTilt(boxRef, cardRef)
  usePauseOffscreen(sectionRef)

  // The photo finished loading before the page was shown (fast connection or cache): it is painted
  // in the first frame, so the tool icons can be released right away.
  React.useEffect(() => {
    if (photoRef.current?.complete) releaseAfterHeroPhoto()
  }, [])

  return (
    <section ref={sectionRef} id="hero" className="page-width relative scroll-mt-32 pb-10 pt-6 md:pb-16 md:pt-10 short:py-6">
      <MarginDoodles items={[["cassette", 6, 2], ["headphones", 14, 7.5], ["pick", 23, 3.5]]} />
      <div className="grid items-center gap-12 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:gap-10">
        <div ref={boxRef} className="mx-auto grid w-full max-w-[28rem] grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 md:gap-x-2 lg:gap-x-4 short:max-w-72">
          {/* z-10: the tip of the arrow touches the photo */}
          <div className="relative z-10 col-start-2 mb-1 flex items-start text-pen">
            <span className="sway font-hand text-4xl leading-none">hello!</span>
            <Pen name="arrow" className="nudge -mb-1 ml-2 mt-1 h-10 w-20 short:h-6 short:w-12" />
          </div>
          <div className="col-start-1 row-start-2 flex">
            <Hobbies names={HOBBIES_LEFT} />
          </div>
          <div className="breathe col-start-2 row-start-2">
            <div ref={cardRef} className="hero-tilt pen-box aspect-[7/9] bg-card p-2">
              <img
                ref={photoRef}
                src={PROFILE.photo.src}
                width={PROFILE.photo.width}
                height={PROFILE.photo.height}
                alt={PROFILE.photo.alt}
                className="h-full w-full object-cover"
                loading="eager"
                fetchPriority="high"
                decoding="async"
                onLoad={(e) => heroPhotoLoaded(e.currentTarget)}
                onError={(e) => heroPhotoLoaded(e.currentTarget)}
              />
            </div>
          </div>
          <div className="col-start-3 row-start-2 flex">
            <Hobbies names={HOBBIES_RIGHT} />
          </div>
        </div>

        <MusicPlayer />
      </div>
    </section>
  )
}
