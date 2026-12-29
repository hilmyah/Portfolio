import * as React from "react"
import { Pen } from "@/components/ui/pen"
import { PROFILE, SOCIALS } from "@/data"
import { usePauseOffscreen } from "@/lib/usePauseOffscreen"
import { cn } from "@/lib/utils"

const LINKS = [
  { label: "GitHub", href: SOCIALS.github },
  { label: "LinkedIn", href: SOCIALS.linkedin },
  { label: "Instagram", href: SOCIALS.instagram },
  { label: "Email", href: SOCIALS.email && `mailto:${SOCIALS.email}` },
]

/** [drawing, left edge, bottom edge, width, height, movement]. In --u (index.css); left counts from the middle of the screen. */
const SCENE: [name: string, left: number, bottom: number, width: number, height: number, move?: string][] = [
  ["sunny", 13.5, 4.8, 7, 7, "rays"],
  ["cloud", -72, 7, 9, 4, "drift"],
  ["cloud", -50, 7.6, 9, 4, "drift"],
  ["cloud", -34, 8.3, 7.4, 3.2, "drift"],
  ["cloud", 0.5, 7.4, 9, 4, "drift"],
  ["cloud", 25, 8, 7.4, 3.2, "drift"],
  ["cloud", 58, 7.2, 9, 4, "drift"],
  ["mountains", -83, 0.2, 23.5, 11],
  ["mountains", -25, 0.2, 23.5, 11],
  ["mountains", 33, 0.2, 23.5, 11],
  ["pine", -61, 0.4, 3.6, 5.4, "sway"],
  ["pine", -55, 0.4, 4.4, 6.6, "sway"],
  ["pine", -50, 0.4, 3, 4.5, "sway"],
  ["pine", -38, 0.4, 3.6, 5.4, "sway"],
  ["pine", -31, 0.4, 2.7, 4, "sway"],
  ["pine", -0.5, 0.4, 3.6, 5.4, "sway"],
  ["pine", 4, 0.4, 2.7, 4, "sway"],
  ["pine", 11.5, 0.4, 2.4, 3.6, "sway"],
  ["pine", 21.5, 0.4, 3.4, 5.1, "sway"],
  ["pine", 26, 0.4, 2.6, 3.9, "sway"],
  ["pine", 37, 0.4, 3.8, 5.7, "sway"],
  ["pine", 42, 0.4, 2.8, 4.2, "sway"],
  ["pine", 60, 0.4, 4.2, 6.3, "sway"],
  ["pine", 65.5, 0.4, 3, 4.5, "sway"],
  ["pine", 74, 0.4, 3.6, 5.4, "sway"],
]

/** The landscape that closes the page. Clouds, sun and trees move on their own. */
function Landscape() {
  const u = (n: number) => `calc(${n} * var(--u))`
  return (
    <div aria-hidden className="landscape mt-8 text-pen">
      {SCENE.map(([name, left, bottom, width, height, move], i) => (
        <Pen
          key={i}
          name={name}
          // Phones only show the middle part, so what lies far outside it is not drawn there.
          className={cn("absolute origin-bottom", move, Math.abs(left) > 26 && "max-[30rem]:hidden")}
          style={{ left: `calc(50% + ${left} * var(--u))`, bottom: u(bottom), width: u(width), height: u(height), "--d": `${i * -1.1}s` } as React.CSSProperties}
        />
      ))}
      <div className="pen-line absolute -inset-x-6 bottom-0" />
    </div>
  )
}

export function Footer() {
  const footerRef = React.useRef<HTMLElement | null>(null)
  usePauseOffscreen(footerRef)
  return (
    <footer ref={footerRef} id="social" className="scroll-mt-20 pt-4 md:scroll-mt-24">
      <div className="page-width">
        <div aria-hidden className="pen-line text-pen/50" />
        <div className="flex flex-wrap gap-x-5 pt-6 font-hand text-2xl leading-none sm:gap-x-8 sm:text-3xl">
          {LINKS.map(({ label, href }) => {
            if (!href) return null
            const external = !href.startsWith("mailto:")
            return (
              <a key={label} href={href} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined} className="py-2.5">
                <span className="pen-link">{label}</span>
              </a>
            )
          })}
        </div>
        <p className="mt-6 font-hand text-4xl leading-tight md:text-5xl">I yearn for meaningful work and genuine connections.</p>
        <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
          © {new Date().getFullYear()} {PROFILE.name} · brewed with coffee and late-night commits.
        </p>
      </div>
      <Landscape />
    </footer>
  )
}
