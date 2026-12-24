// All tool icons in one JS file: one request, a hashed name, cached by browsers for a year.
// Loaded by About.tsx once the profile photo is shown; src/prerender.tsx checks it at build time.
//
// To add an icon, put <name>.svg in this folder and use that name in TOOLS (src/data.ts).
// The SVG is read as is (?raw) and turned into a data URI, so the file itself is never modified.

const files = import.meta.glob<string>("./*.svg", { query: "?raw", import: "default", eager: true })

/** File name without .svg -> data URI, ready to use as the src of an <img>. */
export const TOOL_ICONS: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, svg]) => [path.slice(2, -4), `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`])
)
