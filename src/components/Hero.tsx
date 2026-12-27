import * as React from "react"
import { PROFILE } from "@/data"
import { MusicPlayer } from "@/components/MusicPlayer"
import { heroPhotoLoaded, releaseAfterHeroPhoto } from "@/lib/heroPhoto"
import { prefersReducedMotion } from "@/lib/theme"
import { usePauseOffscreen } from "@/lib/usePauseOffscreen"

// Hobby stickers around the photo. Their positions are randomized once per visitor and saved in
// localStorage, so they do not move every time the page is opened.
const STICKER_EMOJIS = ["💻", "☕", "🎸", "📚", "🎬", "🧥", "🎵", "⛰️", "🥐", "🚴", "✂️"]

// Bump the version in this key when the data shape changes, so old layouts are no longer used.
const STORAGE_KEY = "heroStickerInstances:v11"

type Sticker = {
  id: number
  emoji: string
  topPct: number
  leftPct: number
  rotateDeg: number
  scale: number
  z: number
  anim: "bob" | "drift"
  delayMs: number
  durationMs: number
}

type Side = "top" | "right" | "bottom" | "left"
type Range = readonly [number, number]

const MAX_ATTEMPTS = 64
const MIN_DISTANCE_PCT = 13 // minimum distance between stickers, in percent of the photo box
const EDGE_PADDING = 12 // px from the corners of the photo card
const OUTSIDE_DISTANCE: Range = [6, 14] // px outside the card edge
const EDGE_OFFSET: Range = [-4, 4] // px from the card edge, for stickers that sit on the edge
const TANGENT_JITTER: Range = [-14, 14]
const ROTATE: Range = [-9, 9]
const SCALE_OUTSIDE: Range = [1.02, 1.15]
const SCALE_EDGE: Range = [0.95, 1.06]
const DELAY_MS: Range = [0, 900]
const DURATION_MS: Range = [3400, 6400]

const random = ([min, max]: Range) => Math.random() * (max - min) + min

function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function loadLayout(): Sticker[] | null {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as Sticker[] | null
    return Array.isArray(parsed) && parsed.length === STICKER_EMOJIS.length ? parsed : null
  } catch {
    return null
  }
}

function saveLayout(layout: Sticker[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(layout))
  } catch {
    // localStorage is not available: the layout is randomized again on the next visit
  }
}

/** Random point on one side of the card, slightly outside (60%) or right on the edge (40%). */
function pointNear(card: DOMRect, side: Side): { x: number; y: number; outside: boolean } {
  const outside = Math.random() < 0.6
  const t = (random([0.12, 0.88]) + random([0.12, 0.88])) / 2 // tends toward the middle of the side
  const distance = random(OUTSIDE_DISTANCE)
  const edge = random(EDGE_OFFSET)
  const tangent = random(TANGENT_JITTER)
  const alongX = card.left + EDGE_PADDING + t * (card.width - EDGE_PADDING * 2) + tangent
  const alongY = card.top + EDGE_PADDING + t * (card.height - EDGE_PADDING * 2) + tangent
  switch (side) {
    case "top":
      return { x: alongX, y: card.top + (outside ? -distance : -2 + edge), outside }
    case "bottom":
      return { x: alongX, y: card.bottom + (outside ? distance : 2 + edge), outside }
    case "left":
      return { x: card.left + (outside ? -distance : -2 + edge), y: alongY, outside }
    case "right":
      return { x: card.right + (outside ? distance : 2 + edge), y: alongY, outside }
  }
}

function generateLayout(box: DOMRect, card: DOMRect): Sticker[] {
  const emojis = shuffle(STICKER_EMOJIS)
  const sides = shuffle(emojis.map((_, i): Side => (["top", "right", "bottom", "left"] as const)[i % 4]))
  const placed: Sticker[] = []

  emojis.forEach((emoji, id) => {
    let sticker: Sticker | null = null
    for (let attempt = 0; attempt < MAX_ATTEMPTS && !sticker; attempt++) {
      const { x, y, outside } = pointNear(card, sides[id])
      const candidate: Sticker = {
        id,
        emoji,
        topPct: ((y - box.top) / box.height) * 100,
        leftPct: ((x - box.left) / box.width) * 100,
        rotateDeg: random(ROTATE),
        scale: random(outside ? SCALE_OUTSIDE : SCALE_EDGE),
        z: 20,
        anim: Math.random() < 0.5 ? "bob" : "drift",
        delayMs: Math.floor(random(DELAY_MS)),
        durationMs: Math.floor(random(DURATION_MS)),
      }
      const farEnough = placed.every((p) => Math.hypot(p.leftPct - candidate.leftPct, p.topPct - candidate.topPct) >= MIN_DISTANCE_PCT)
      if (farEnough) sticker = candidate
    }
    // No free spot found: place it near the top left corner of the card.
    placed.push(
      sticker ?? {
        id,
        emoji,
        topPct: random([-6, 0]),
        leftPct: random([-6, 0]),
        rotateDeg: random([-6, 6]),
        scale: 1,
        z: 20,
        anim: "bob",
        delayMs: 0,
        durationMs: 4200,
      }
    )
  })
  return placed
}

/** Tilts the photo toward the cursor with a faint glare. Mouse and trackpad only. */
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
        cardEl.style.setProperty("--glare-x", `${(50 + x * 45).toFixed(1)}%`)
        cardEl.style.setProperty("--glare-y", `${(50 + y * 45).toFixed(1)}%`)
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
  const [stickers, setStickers] = React.useState<Sticker[]>([])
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

  React.useEffect(() => {
    const saved = loadLayout()
    if (saved) {
      setStickers(saved)
      return
    }
    // The card size is only final after the first frame has been laid out.
    const frame = requestAnimationFrame(() => {
      if (!boxRef.current || !cardRef.current) return
      const layout = generateLayout(boxRef.current.getBoundingClientRect(), cardRef.current.getBoundingClientRect())
      setStickers(layout)
      saveLayout(layout)
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <section ref={sectionRef} id="hero" className="relative mx-auto max-w-6xl scroll-mt-32 px-4 pb-10 pt-14 md:py-16 short:py-10">
      <div className="grid grid-cols-1 items-center gap-12 md:grid-cols-2 md:gap-8">
        {/* Same size as the photo. Sticker positions are percentages of this box, so the stickers stay
            at the edge of the photo when the window is resized or the phone is turned. */}
        <div ref={boxRef} className="relative mx-auto w-[min(18rem,76vw)] lg:w-80 short:w-44">
          <div
            ref={cardRef}
            className="hero-tilt relative z-10 aspect-[7/9] w-full rounded-[12px] border border-border bg-muted overflow-hidden shadow-[0_25px_50px_-12px_rgb(0_0_0_/_45%)] rotate-[-2deg]"
          >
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
            <div className="absolute inset-0 bg-[url('@/assets/img/paper-texture.svg')] opacity-20 mix-blend-overlay" />
            <div className="absolute left-2 top-2 rotate-6 bg-yellow-200 px-3 py-1 text-sm shadow border border-yellow-300 text-black short:px-1.5 short:py-0 short:text-xs">hello!</div>
            <div className="pointer-events-none absolute -right-4 top-6 h-10 w-10 rotate-6 bg-[url('@/assets/img/clip.svg')] bg-contain bg-no-repeat opacity-80" />
            <span aria-hidden className="absolute -left-3 -bottom-3 h-10 w-24 rotate-[-4deg] bg-[url('@/assets/img/washi.svg')] bg-contain bg-no-repeat opacity-80" />
          </div>

          {/* The stickers are above the photo but placed at the card edges, so they do not cover the face. */}
          <div className="absolute inset-0 z-20 pointer-events-none">
            {stickers.map((s) => (
              <span
                key={s.id}
                aria-hidden
                role="img"
                className={`sticker absolute text-2xl md:text-3xl transition-transform duration-300 ease-out select-none pointer-events-auto hover:[--scale:1.15] active:[--scale:.95] ${
                  s.anim === "bob" ? "animate-bob-sticker" : "animate-drift-sticker"
                }`}
                style={
                  {
                    top: `${s.topPct}%`,
                    left: `${s.leftPct}%`,
                    zIndex: s.z,
                    "--rot": `${s.rotateDeg}deg`,
                    "--base-scale": s.scale,
                    animationDelay: `${s.delayMs}ms`,
                    // the keyframes hold 10 cycles (see the animation notes in index.css)
                    animationDuration: `${s.durationMs * 10}ms`,
                  } as React.CSSProperties
                }
              >
                {s.emoji}
              </span>
            ))}
          </div>
        </div>

        <MusicPlayer />
      </div>
    </section>
  )
}
