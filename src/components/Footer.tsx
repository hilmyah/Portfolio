import bread from "@/assets/img/bread2.svg"
import clouds from "@/assets/img/clouds.svg"
import coffee from "@/assets/img/coffee2.svg"
import flower from "@/assets/img/flower3.svg"
import milk from "@/assets/img/milk.svg"
import mountain from "@/assets/img/mountain.svg"
import pencil from "@/assets/img/pencil.svg"
import photo from "@/assets/img/photo.svg"
import tapeImage from "@/assets/img/tape.svg"
import toast from "@/assets/img/toast.svg"
import tree from "@/assets/img/tree.svg"
import { PROFILE, SOCIALS } from "@/data"
import { cn } from "@/lib/utils"

// Decorative images around the footer text. Images this small are inlined into the JS file at build
// time (data URI), so they need no request of their own.
// They keep to the parts without text. The bottom right corner stays empty, because the back to top
// button covers it at the end of the page.
const DECORATIONS = [
  [tapeImage, "left-1/2 top-0 -translate-x-1/2 h-6 opacity-70"],
  [mountain, "left-4 bottom-4 h-14 opacity-60 lg:h-16"],
  [tree, "left-28 bottom-4 h-14 opacity-70 lg:left-32 lg:h-16"],
  [flower, "hidden right-8 top-6 h-12 rotate-3 opacity-95 lg:block"],
  [coffee, "hidden right-24 top-7 h-12 opacity-90 lg:block"],
  [clouds, "hidden right-44 top-4 h-12 opacity-60 lg:block"],
  [photo, "hidden right-[22rem] top-4 h-16 rotate-2 opacity-90 lg:block"],
  [pencil, "hidden right-[29rem] top-4 h-16 rotate-6 opacity-95 lg:block"],
  [toast, "hidden left-48 bottom-4 h-12 rotate-3 opacity-95 xl:block"],
  [milk, "hidden right-52 bottom-5 h-12 -rotate-2 opacity-90 xl:block"],
  [bread, "hidden right-64 bottom-5 h-10 -rotate-6 opacity-95 xl:block"],
] as const

// Each social link is taped on at a slight angle, with the tape on a different corner.
const LINKS = [
  { label: "GitHub", href: SOCIALS.github, tilt: "-rotate-1", tape: "-right-2 -top-2" },
  { label: "LinkedIn", href: SOCIALS.linkedin, tilt: "rotate-1", tape: "-left-2 -bottom-2" },
  { label: "Instagram", href: SOCIALS.instagram, tilt: "-rotate-2", tape: "-right-2 -bottom-2" },
  { label: "Email", href: SOCIALS.email && `mailto:${SOCIALS.email}`, tilt: "rotate-2", tape: "-left-2 -top-2" },
]

export function Footer() {
  return (
    <footer id="social" className="relative border-t border-border bg-transparent">
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0">
        {DECORATIONS.map(([src, position]) => (
          <img key={position} src={src} className={cn("absolute", position)} alt="" loading="lazy" decoding="async" />
        ))}
      </div>
      <div className="relative z-10 mx-auto max-w-6xl px-4 pb-24 pt-10 lg:pb-10">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-6">
          <div className="flex flex-wrap items-center justify-center gap-3">
            {LINKS.map(({ label, href, tilt, tape }) => {
              if (!href) return null
              const external = !href.startsWith("mailto:")
              return (
                <a
                  key={label}
                  href={href}
                  target={external ? "_blank" : undefined}
                  rel={external ? "noreferrer" : undefined}
                  className={cn(
                    "relative inline-flex items-center rounded-md border border-border bg-background px-3 py-1 text-sm font-medium transition-transform hover:-translate-y-1 hover:rotate-0 hover:shadow hover:bg-accent pointer-coarse:min-h-11",
                    tilt
                  )}
                >
                  {/* underline that grows on hover (.link-grow in index.css) */}
                  <span className="link-grow">{label}</span>
                  <span className={cn("pointer-events-none absolute h-3 w-8 bg-[url('@/assets/img/tape.svg')] bg-contain bg-no-repeat", tape)} />
                </a>
              )
            })}
          </div>
        </div>
        <p className="mt-6 text-center text-2xl md:text-3xl italic font-handwriting -rotate-1">I yearn for meaningful work and genuine connections.</p>
        <p className="mt-4 text-center text-sm text-neutral-600">
          <span className="inline-block rounded-md ghibli-pill px-2 py-1">
            © {new Date().getFullYear()} {PROFILE.name} · brewed with coffee and late-night commits.
          </span>
        </p>
      </div>
    </footer>
  )
}
