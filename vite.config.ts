import path from "node:path"
import preact from "@preact/preset-vite"
import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"
import { precompress, securityTxt } from "./vite.plugins"

export default defineConfig({
  // The code is still written against the React API (imports from "react"), but what gets bundled
  // is Preact through preact/compat: the page's JavaScript drops from about 95 KB to 25 KB (gzip).
  // prerender: during the build, the page is rendered once into #root in index.html
  // (src/prerender.tsx), so browsers paint it right away without waiting for JavaScript.
  // precompress and securityTxt run only during the build, see vite.plugins.ts.
  plugins: [preact({ prerender: { enabled: true, renderTarget: "#root" } }), tailwindcss(), securityTxt(), precompress()],
  // During development, /api/ is forwarded to the live site, so the network commands in the
  // terminal use the real backend (server/netapi.mjs). Change the target to try a local backend.
  server: {
    proxy: {
      "/api": { target: "https://hilmyah.my.id", changeOrigin: true },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
})
