import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const dist = path.resolve(import.meta.dirname, "dist");
const LATIN_FONT = /onest-latin-wght-normal.*\.woff2$/;

/**
 * Finishes the build for installing and speed:
 *  - preloads the one font the first screen needs
 *  - writes the real file list and a version into the service worker
 *  - stores .br and .gz copies, so the server never compresses on the fly
 */
function goku(): Plugin {
  return {
    name: "goku-build",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(_html, ctx) {
        const font = Object.keys(ctx.bundle ?? {}).find((f) => LATIN_FONT.test(f));
        if (!font) return;
        return [{
          tag: "link",
          attrs: { rel: "preload", as: "font", type: "font/woff2", crossorigin: true, href: `/${font}` },
          injectTo: "head",
        }];
      },
    },
    writeBundle() {
      const files = (readdirSync(dist, { recursive: true }) as string[]).map((f) => f.split(path.sep).join("/"));
      const shell = files.filter(
        (f) =>
          f === "theme.js" || f === "manifest.webmanifest" || f === "icons/app.svg" || f === "icons/icon-192.png" ||
          /^assets\/.*\.(js|css)$/.test(f) || LATIN_FONT.test(f),
      );
      const hash = createHash("sha256").update(readFileSync(path.join(dist, "sw.js")));
      for (const f of ["index.html", ...shell].sort()) hash.update(f).update(readFileSync(path.join(dist, f)));
      const sw = path.join(dist, "sw.js");
      writeFileSync(
        sw,
        readFileSync(sw, "utf8")
          .replace('"__VERSION__"', JSON.stringify(hash.digest("hex").slice(0, 12)))
          .replace('["__SHELL__"]', JSON.stringify(["/", ...shell.map((f) => `/${f}`)])),
      );
      for (const f of files.filter((f) => /\.(js|css|html|svg|webmanifest)$/.test(f))) {
        const file = path.join(dist, f);
        const data = readFileSync(file);
        if (data.length < 1024) continue;
        writeFileSync(`${file}.br`, brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }));
        writeFileSync(`${file}.gz`, gzipSync(data, { level: 9 }));
      }
    },
  };
}

// `npm run dev` proxies /api to the GoKu server on port 3000, so the UI
// hot-reloads while talking to real (or mock) devices.
export default defineConfig({
  plugins: [react(), tailwindcss(), goku()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  server: {
    host: true,
    proxy: { "/api": process.env.API_URL ?? "http://localhost:3000" },
  },
});
