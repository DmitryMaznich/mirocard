// Макет приза в играх: настоящие сцены из src/features/games + новые экраны из mock.jsx, всё одним index.html.
// node build.mjs <папка с nunito-latin-wght-normal.woff2 и nunito-cyrillic-wght-normal.woff2 (npm @fontsource-variable/nunito)>
import fs from "node:fs";
import path from "node:path";
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";
import sharp from "sharp";
const dir = import.meta.dirname, root = path.join(dir, "../../.."), fonts = path.resolve(process.argv[2]);
const cache = new Map();
async function art(file) {
  if (!cache.has(file)) {
    const buf = fs.readFileSync(path.join(root, "public", file));
    cache.set(file, file.endsWith(".mp3") ? "data:audio/mpeg;base64," + buf.toString("base64")
      : "data:image/webp;base64," + (file.endsWith(".png") ? await sharp(buf).webp({ quality: 82 }).toBuffer() : buf).toString("base64"));
  }
  return cache.get(file);
}
const inlineArt = { name: "inline-art", enforce: "pre", async transform(code, id) {
  if (!id.startsWith(root) || id.includes("node_modules")) return null;
  for (const file of new Set(code.match(/\/game-art\/[\w./-]+\.(?:webp|png|mp3)/g))) code = code.replaceAll(file, await art(file));
  const font = name => "data:font/woff2;base64," + fs.readFileSync(path.join(fonts, `nunito-${name}-wght-normal.woff2`)).toString("base64");
  if (id.endsWith("mock.css")) code = code.replace("FONT_LATIN", font("latin")).replace("FONT_CYRILLIC", font("cyrillic"));
  return { code, map: null };
} };
const out = path.join(root, ".cache/games-rewards-mock");
await build({ configFile: false, root: dir, logLevel: "warn", plugins: [inlineArt, react(), viteSingleFile()], resolve: { alias: { "@": path.join(root, "src") } },
  define: { __APP_VERSION__: '"mock"', __BUILD_TIME__: '""', __GIT_SHA__: '""' }, build: { outDir: out, emptyOutDir: true, rollupOptions: { input: path.join(dir, "mock.html") } } });
fs.copyFileSync(path.join(out, "mock.html"), path.join(dir, "index.html"));
console.log("index.html", Math.round(fs.statSync(path.join(dir, "index.html")).size / 1024), "КБ");
