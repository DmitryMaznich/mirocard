/* global process */
// Vite for the stand: serves the published deck's topic.json (unzipped into $OUT/deck) next to the app's sources.
import { createServer } from "vite";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../..", import.meta.url));
const deck = { name: "deck", configureServer(v) { v.middlewares.use("/__deck/topic.json", (_q, r) => { r.setHeader("content-type", "application/json"); fs.createReadStream(`${process.env.OUT}/deck/topic.json`).pipe(r); }); } };
const s = await createServer({ root, configFile: `${root}/vite.config.js`, server: { port: 5199, host: "127.0.0.1", hmr: false, watch: null }, plugins: [deck] });
await s.listen();
console.log("up");
