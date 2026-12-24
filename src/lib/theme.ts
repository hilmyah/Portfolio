// Light/dark theme. Styles that depend on the theme use the .dark class in CSS (dark:...) instead
// of reading state from here, so the prerendered HTML matches the first render in the browser.

export type Theme = "light" | "dark"

const STORAGE_KEY = "theme"

// A saved choice wins; if there is none yet, follow the OS theme.
// public/theme-init.js does the same before the page is shown, so there is no white flash.
function readInitialTheme(): Theme {
  if (typeof window === "undefined") return "light"
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved === "light" || saved === "dark") return saved
  } catch {
    // localStorage is blocked (certain private modes)
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

function applyTheme(theme: Theme) {
  if (typeof document !== "undefined") document.documentElement.classList.toggle("dark", theme === "dark")
}

let current = readInitialTheme()
applyTheme(current)

export function getTheme(): Theme {
  return current
}

export function setTheme(theme: Theme) {
  if (theme === current) return
  current = theme
  applyTheme(theme)
  try {
    window.localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // cannot be saved: the choice only lasts until the page is closed
  }
}

export function toggleTheme(): Theme {
  const next: Theme = current === "dark" ? "light" : "dark"
  setTheme(next)
  return next
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
}
