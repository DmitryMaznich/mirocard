import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, "../..");
const deck = path.resolve(process.argv[2]);
const types = { ".webp": "image/webp", ".json": "application/json", ".mp3": "audio/mpeg" };
const files = { name: "files", configureServer(s) { s.middlewares.use((req, res, next) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  const f = url.startsWith("/deck/") ? path.join(deck, url.slice(6)) : url.startsWith("/audio/") ? path.join(repo, "public", url) : null;
  if (!f || !fs.existsSync(f)) return next();
  res.setHeader("Content-Type", types[path.extname(f)] ?? "application/octet-stream"); fs.createReadStream(f).pipe(res);
}); } };
const server = await createServer({ configFile: false, root: here, plugins: [react(), files],
  define: { __APP_VERSION__: '"promo"', __BUILD_TIME__: '"promo"', __GIT_SHA__: '"promo"' },
  resolve: { alias: [{ find: "@/shared/hooks/useTopicFile", replacement: path.join(here, "topicFileStub.js") }, { find: "@", replacement: path.join(repo, "src") }] },
  server: { port: 5298, fs: { allow: [repo] } } });
await server.listen(); console.log("up");
