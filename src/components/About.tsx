import * as React from "react"
import { ABOUT, PROFILE, TOOLS, type Tool } from "@/data"
import { Reveal } from "@/components/Reveal"
import { MarginDoodles, Pen } from "@/components/ui/pen"
import { Tooltip } from "@/components/ui/tooltip"
import { useHeroPhotoLoaded } from "@/lib/heroPhoto"
import { usePauseOffscreen } from "@/lib/usePauseOffscreen"

// Transparent 1x1 GIF, used as the icon src until the icons have loaded: the icon boxes already
// show at their real size, but no request is made.
const BLANK_IMAGE = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"

/**
 * The tool icons (one file, src/assets/tools/icons.ts) load only after the profile photo is shown
 * (see src/lib/heroPhoto.ts), so the first bandwidth goes to the photo. Until then every box uses
 * BLANK_IMAGE, the same as in the prerendered HTML, so the page hydrates without a mismatch.
 *
 * Once the file arrives, the icons are set one by one in separate tasks (effects run after the
 * frame is painted). Browsers parse each SVG when its src is set; 21 icons at once block the main
 * thread for about 90 ms, several times that on phones.
 */
function useToolIcons(): (tool: Tool, index: number) => string {
  const photoLoaded = useHeroPhotoLoaded()
  const [icons, setIcons] = React.useState<Record<string, string> | null>(null)
  const [shown, setShown] = React.useState(0)

  React.useEffect(() => {
    if (!photoLoaded || icons) return
    let active = true
    import("@/assets/tools/icons")
      .then((m) => active && setIcons(m.TOOL_ICONS))
      .catch(() => {
        // loading failed: the icon boxes stay empty, the rest of the page is not affected
      })
    return () => {
      active = false
    }
  }, [photoLoaded, icons])

  React.useEffect(() => {
    if (!icons || shown >= TOOLS.length) return
    const timer = window.setTimeout(() => setShown((n) => n + 1))
    return () => window.clearTimeout(timer)
  }, [icons, shown])

  return (tool, index) => (icons && index < shown ? (icons[tool.icon] ?? BLANK_IMAGE) : BLANK_IMAGE)
}

// The bio cut into pieces around the marked parts, which end up at the odd places.
const BIO = ABOUT.bio.split(new RegExp(`(${ABOUT.marked.join("|")})`))

export function About() {
  const sectionRef = React.useRef<HTMLElement | null>(null)
  usePauseOffscreen(sectionRef)
  const iconFor = useToolIcons()

  return (
    <section ref={sectionRef} id="about" className="page-section">
      <MarginDoodles items={[["cat", 3, 2], ["pencil", 11, 8], ["plant", 19, 3]]} />
      <Reveal className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="max-w-[44rem]">
          <h2 className="heading">About</h2>
          <div className="notepad mt-4">
            {/* More rings than fit: the ones that wrap to a second row are cut off. */}
            <div aria-hidden className="absolute inset-x-4 -top-5 flex h-8 flex-wrap justify-between gap-x-4 overflow-hidden text-pen">
              {Array.from({ length: 24 }, (_, i) => (
                <Pen key={i} name="coil" className="h-8 w-5" />
              ))}
            </div>
            <p>
              Hi! I&apos;m {PROFILE.name}.{" "}
              {BIO.map((text, i) => (i % 2 ? <mark key={i} className="marker">{text}</mark> : text))}
            </p>
            <p className="mt-8 font-hand text-[1.7rem] leading-8">{ABOUT.motto}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 self-center justify-self-start text-pen lg:flex-col">
          <span className="sway font-hand text-4xl leading-none text-balance">Keep learning{"\u00a0"}• Stay kind</span>
          <Pen name="heart" className="beat h-12 w-12 shrink-0" />
        </div>
        <div className="flex max-w-[44rem] flex-wrap gap-3.5 md:gap-3 lg:col-span-2">
          {TOOLS.map((tool, i) => (
            <Tooltip key={tool.name} content={tool.name}>
              {/* white in both themes: some of the logos are black */}
              <img
                src={iconFor(tool, i)}
                alt={`${tool.name} icon`}
                className="ripple pen-box-sm block h-12 w-12 bg-white p-2 md:h-14 md:w-14 md:p-2.5"
                style={{ "--d": `${i * -0.45}s` } as React.CSSProperties}
              />
            </Tooltip>
          ))}
        </div>
      </Reveal>
    </section>
  )
}
