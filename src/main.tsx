import { StrictMode } from "react"
import { createRoot, hydrateRoot } from "react-dom/client"
import "./index.css"
import App from "./App"

const app = (
  <StrictMode>
    <App />
  </StrictMode>
)

// This file also runs in Node during the build (see prerender below), so the browser part is guarded.
if (typeof window !== "undefined") {
  // bait: a message for people who open the browser console to look for holes.
  console.log(
    "%cNice try.%c\nhttps://github.com/hilmyah/Portfolio",
    "font: 700 20px ui-monospace, monospace; color: #f5c542",
    "font: 13px ui-monospace, monospace",
  )

  // Built site: #root already contains the page and only needs its events attached (hydrate).
  // `npm run dev`: #root is still empty, so the page is rendered from scratch.
  const root = document.getElementById("root")!
  if (root.firstElementChild) hydrateRoot(root, app)
  else createRoot(root).render(app)
}

/**
 * Called once during `vite build` to fill index.html (see src/prerender.tsx), never in the browser.
 * The code is imported here so visitors do not download it.
 */
export async function prerender() {
  const { default: prerenderPage } = await import("./prerender")
  return prerenderPage(app)
}
