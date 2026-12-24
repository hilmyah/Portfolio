// Small plugins for `vite build` (used in vite.config.ts). Neither is active during `npm run dev`.
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { brotliCompressSync, constants } from "node:zlib"
import type { Plugin } from "vite"
import { SITE_DOMAIN, SOCIALS } from "./src/site"

const COMPRESSIBLE = /\.(?:html|js|css|svg|json|txt|xml)$/
const MIN_BYTES = 256 // same as gzip_min_length in nginx: files this small do not need compression

/**
 * Every text file in dist/ gets a .br copy with brotli level 11, which is too slow to compress per
 * request but fine once per build. nginx serves it through brotli_static
 * (server/nginx/portfolio.conf).
 */
export function precompress(): Plugin {
  let outDir = ""
  return {
    name: "portfolio:precompress",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      for (const name of readdirSync(outDir, { recursive: true, encoding: "utf8" })) {
        if (!COMPRESSIBLE.test(name)) continue
        const file = path.join(outDir, name)
        const data = readFileSync(file)
        if (data.length < MIN_BYTES) continue
        const compressed = brotliCompressSync(data, {
          params: {
            [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
            [constants.BROTLI_PARAM_SIZE_HINT]: data.length,
          },
        })
        if (compressed.length < data.length) writeFileSync(`${file}.br`, compressed)
      }
    },
  }
}

/**
 * /.well-known/security.txt (RFC 9116): where to report security holes. Expires is required and
 * should be less than a year away, so it is recalculated on every build: 364 days from midnight UTC
 * on the build day, so building again on the same day gives the same file.
 */
export function securityTxt(): Plugin {
  return {
    name: "portfolio:security-txt",
    apply: "build",
    generateBundle() {
      if (!SOCIALS.email) return
      const expires = new Date()
      expires.setUTCHours(0, 0, 0, 0)
      expires.setUTCDate(expires.getUTCDate() + 364)
      this.emitFile({
        type: "asset",
        fileName: ".well-known/security.txt",
        source: [
          `Contact: mailto:${SOCIALS.email}`,
          `Expires: ${expires.toISOString()}`,
          "Preferred-Languages: en, id",
          `Canonical: https://${SITE_DOMAIN}/.well-known/security.txt`,
          "",
        ].join("\n"),
      })
    },
  }
}
