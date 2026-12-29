// Called during the build by prerender in @preact/preset-vite (vite.config.ts), never in the
// browser. index.html then contains the whole page, so browsers can paint it right away without
// waiting for JavaScript; JavaScript only attaches the events afterwards (hydrate, src/main.tsx).
//
// Rules for components: rendering here runs in Node, without window, document, localStorage or
// matchMedia. Anything that depends on the visitor (theme, URL, screen size, saved data) is read in
// useEffect or chosen through CSS. While hydrating, Preact does not correct attributes that differ
// from this HTML, so a mismatch causes no error but looks wrong.
import type { ReactElement } from "react"
import { renderToString } from "preact-render-to-string"
import handFont from "@/assets/hilmy-hand.woff2"
import { TOOL_ICONS } from "@/assets/tools/icons"
import { PROFILE, SITE_URL, SOCIALS, TOOLS } from "@/data"

export default function prerenderPage(app: ReactElement) {
  // Fail the build when TOOLS names an icon whose file does not exist, instead of showing an empty box.
  const missing = TOOLS.filter((tool) => !TOOL_ICONS[tool.icon]).map((tool) => `src/assets/tools/${tool.icon}.svg`)
  if (missing.length) throw new Error(`Tool icons not found: ${missing.join(", ")}`)

  // Structured data for search engines: the owner of the site and their official accounts (sameAs).
  // Format: https://developers.google.com/search/docs/appearance/structured-data/profile-page
  const profilePage = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url: SITE_URL,
    mainEntity: {
      "@type": "Person",
      name: PROFILE.name,
      alternateName: PROFILE.handle,
      description: `${PROFILE.role}. ${PROFILE.tagline.replaceAll(" • ", ", ")}.`,
      image: new URL(PROFILE.photo.src, SITE_URL).href,
      url: SITE_URL,
      sameAs: [SOCIALS.github, SOCIALS.linkedin, SOCIALS.instagram].filter(Boolean),
    },
  }

  return {
    html: renderToString(app),
    head: {
      elements: new Set([
        // The profile photo (largest element on the first screen) starts loading before <body> is read.
        { type: "link", props: { rel: "preload", as: "image", href: PROFILE.photo.src, fetchpriority: "high" } },
        // The handwriting is used from the first line on: loaded early, the titles do not change shape after the first paint.
        { type: "link", props: { rel: "preload", as: "font", type: "font/woff2", href: handFont, crossorigin: "" } },
        // "<" is escaped so the content of the JSON cannot close the <script> tag.
        { type: "script", props: { type: "application/ld+json", children: JSON.stringify(profilePage).replace(/</g, "\\u003c") } },
      ]),
    },
  }
}
