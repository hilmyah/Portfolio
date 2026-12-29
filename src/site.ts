// Domain and social media accounts. Separate from data.ts because the build reads them too
// (vite.plugins.ts generates security.txt from here), so this file must not import images.
// Components still get them through data.ts.

export type Social = {
  email?: string
  github?: string
  linkedin?: string
  instagram?: string
}

// Domain that is also used in the examples of the terminal's network commands (dig, whois, ping).
export const SITE_DOMAIN = "hilmy.net"
export const SITE_URL = `https://${SITE_DOMAIN}/`

/** Other sites on this domain, for the "More" menu in the header. One that is not live yet shows as "soon", without a link. */
export const SITES = [
  { host: `notes.${SITE_DOMAIN}`, about: "blog, tutorials and docs", live: false },
  { host: `tools.${SITE_DOMAIN}`, about: "more tools than the terminal", live: false },
]

export const SOCIALS: Social = {
  email: "andrahilmy558@gmail.com",
  github: "https://github.com/hilmyah",
  linkedin: "https://www.linkedin.com/in/hilmyah/",
  instagram: "https://www.instagram.com/hlmydr/",
}
