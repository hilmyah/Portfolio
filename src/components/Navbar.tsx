import * as React from "react"
import { createPortal } from "react-dom"
import { Button } from "@/components/ui/button"
import { Pen } from "@/components/ui/pen"
import { SITES } from "@/data"
import { prefersReducedMotion, toggleTheme } from "@/lib/theme"

const SECTIONS = [
  { id: "about", label: "About" },
  { id: "projects", label: "Projects" },
  { id: "terminal", label: "Terminal" },
  { id: "social", label: "Social" },
]

// Theme switch with five notebook pages that open one after another. The theme changes while the
// middle sheet covers the screen, and the overlay is removed after the last sheet has finished.
const FLIP_SHEETS = 5
const FLIP_STAGGER_MS = 80
const FLIP_SWAP_MS = FLIP_STAGGER_MS * Math.floor(FLIP_SHEETS / 2) + 220
const FLIP_DONE_MS = FLIP_STAGGER_MS * (FLIP_SHEETS - 1) + 1500

function usePageFlipTheme() {
  const [flipping, setFlipping] = React.useState(false)
  const busy = React.useRef(false)
  const timers = React.useRef<number[]>([])

  React.useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  const flip = () => {
    if (busy.current) return
    if (prefersReducedMotion()) {
      toggleTheme()
      return
    }
    busy.current = true
    setFlipping(true)
    timers.current = [
      window.setTimeout(toggleTheme, FLIP_SWAP_MS),
      window.setTimeout(() => {
        busy.current = false
        setFlipping(false)
      }, FLIP_DONE_MS),
    ]
  }

  const overlay = flipping
    ? createPortal(
        <div className="theme-pageflip">
          {Array.from({ length: FLIP_SHEETS }, (_, i) => (
            <div key={i} className="sheet" style={{ animationDelay: `${i * FLIP_STAGGER_MS}ms` }}>
              <div className="face front" />
              <div className="face back" />
            </div>
          ))}
        </div>,
        document.body
      )
    : null

  return { flip, overlay }
}

/** The section being read: the last one past a line 35% from the top, or Social at the bottom of the page. */
function useActiveSection() {
  const [active, setActive] = React.useState<string | null>(null)

  React.useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) {
        setActive("social")
        return
      }
      const marker = window.innerHeight * 0.35
      let current: string | null = null
      for (const { id } of SECTIONS) {
        const el = document.getElementById(id)
        if (el && el.getBoundingClientRect().top <= marker) current = id
      }
      setActive(current)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener("scroll", schedule, { passive: true })
    window.addEventListener("resize", schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
    }
  }, [])

  return active
}

/** Links to the other sites on this domain. */
function SiteList() {
  return (
    <ul className="divide-y-2 divide-dotted divide-pen/40">
      {SITES.map(({ host, about, live }) => {
        const text = <span className="mt-2.5 block font-mono text-xs text-muted-foreground">{about}</span>
        return (
          <li key={host} className="text-2xl leading-none">
            {live ? (
              <a href={`https://${host}/`} className="block py-4">
                <span className="pen-link">{host}</span>
                {text}
              </a>
            ) : (
              <div className="py-4">
                <span className="flex justify-between gap-6">
                  {host} <span className="text-pen-green">soon</span>
                </span>
                {text}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function Navbar() {
  const [menuOpen, setMenuOpen] = React.useState(false)
  const menuButton = React.useRef<HTMLButtonElement | null>(null)
  const active = useActiveSection()
  const { flip, overlay } = usePageFlipTheme()

  // Plain links: the browser scrolls and moves the keyboard position along, so the next Tab lands
  // inside the section. The scroll margin in .page-section keeps it clear of the navbar.
  const sectionLink = (id: string, label: string) => (
    <a key={id} href={`#${id}`} className="nav-link px-3 py-2" aria-current={active === id ? "location" : undefined} onClick={() => setMenuOpen(false)}>
      {label}
    </a>
  )

  return (
    <header
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !menuOpen) return
        setMenuOpen(false)
        menuButton.current?.focus()
      }}
      className="margin-line sticky top-0 z-50 bg-background font-hand text-3xl leading-none"
    >
      <nav className="page-width flex items-center justify-between gap-4 py-3 short:py-1">
        <a href="#hero" className="flex items-center gap-2.5 py-1 text-4xl leading-none">
          {/* Link name for screen readers: "Hilmy. Back to top". The visible text has to be part
              of that name (WCAG 2.5.3), so there is no aria-label. */}
          <img src="/icons/logo-temp.svg" width={36} height={36} alt="" className="sway h-9 w-9 rounded-md" />
          Hilmy.<span className="sr-only"> Back to top</span>
        </a>
        <div className="hidden md:flex items-center gap-1">
          {SECTIONS.map(({ id, label }) => sectionLink(id, label))}
          <button type="button" popoverTarget="more" className="nav-link flex items-center gap-1.5 px-3 py-2">
            More <Pen name="down" className="h-4 w-4 text-pen" />
          </button>
          <div id="more" popover="auto" className="more-menu">
            <SiteList />
          </div>
          <Button aria-label="Toggle theme" onClick={flip}>
            {/* The theme icon and label are chosen by CSS (the .dark class from theme-init.js),
                not by state: the prerendered HTML does not know the visitor's theme yet, and it
                has to match the first render in the browser. */}
            <Pen name="sun" className="hidden h-7 w-7 dark:block" />
            <Pen name="moon" className="h-7 w-7 dark:hidden" />
          </Button>
        </div>
        <div className="md:hidden">
          <Button ref={menuButton} aria-label="Menu" aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => setMenuOpen((v) => !v)}>
            <Pen name={menuOpen ? "close" : "menu"} className="h-7 w-7" />
          </Button>
        </div>
      </nav>

      {menuOpen && (
        // The header is sticky, so on low screens the menu has to scroll by itself.
        <div id="mobile-menu" className="max-h-[calc(100dvh-4.5rem)] overflow-y-auto overscroll-contain md:hidden">
          <div className="page-width flex flex-col items-start gap-2 pb-5">
            {SECTIONS.map(({ id, label }) => sectionLink(id, label))}
            <div className="mx-3 mt-1 w-full max-w-xs border-t-2 border-dotted border-pen/40">
              <SiteList />
            </div>
            <Button variant="outline" onClick={flip} className="ml-3 mt-2">
              {/* one wrapping span: Button is a flex box, which would drop the space before "Mode" */}
              <span>
                <span className="dark:hidden">Dark</span>
                <span className="hidden dark:inline">Light</span> Mode
              </span>
            </Button>
          </div>
        </div>
      )}

      <div aria-hidden className="pen-line absolute inset-x-0 -bottom-1 text-pen/50" />

      {overlay}
    </header>
  )
}
