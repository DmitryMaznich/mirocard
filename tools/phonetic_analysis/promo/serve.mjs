import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
const repo = "/home/user/mirocard";
const server = await createServer({ configFile: false, root: path.join(repo, "tools/phonetic_analysis/promo"), plugins: [react()],
  resolve: { alias: [{ find: "@/shared/hooks/useTopicFile", replacement: path.join(repo, "tools/phonetic_analysis/promo/topicFileStub.js") }, { find: "@/shared/components/ModeIcon", replacement: path.join(repo, "tools/phonetic_analysis/promo/modeIconStub.jsx") }, { find: "@", replacement: path.join(repo, "src") }] },
  server: { port: 5299, fs: { allow: [repo] } } });
await server.listen(); console.log("up");
