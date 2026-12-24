// Domain and social media accounts. Separate from data.ts because the build reads them too
// (vite.plugins.ts generates security.txt from here), so this file must not import images.
// Components still get them through data.ts.

export type Social = {
  email?: string
  github?: string
  linkedin?: string
  instagram?: string
  facebook?: string
}

// Domain that is also used in the examples of the terminal's network commands (dig, whois, ping).
export const SITE_DOMAIN = "hilmyah.my.id"
export const SITE_URL = `https://${SITE_DOMAIN}/`

export const SOCIALS: Social = {
  email: "andrahilmy558@gmail.com",
  github: "https://github.com/hilmyah",
  linkedin: "https://www.linkedin.com/in/hilmyah/",
  instagram: "https://www.instagram.com/hlmydr/",
  facebook: "https://www.facebook.com/andra.794636",
}
