import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BROWSER_TARGETS } from "./scripts/browser-targets.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RENDERER = process.env.RENDERER;
if (!RENDERER) throw new Error("RENDERER env var is required (e.g. RENDERER=sentence_puzzle)");

// The app's interface language and dictionaries (src/shared/i18n) stay outside the ZIP: the renderer uses the running
// app's own (window.__Mirocard, src/main.jsx), so it follows the language menu and does not carry every dictionary.
const APP_I18N = { "uiLanguage.js": "__Mirocard.uiLanguage", "useUiTranslation.js": "__Mirocard.useUiTranslation" };
const appI18n = (id) => Object.entries(APP_I18N).find(([file]) => id.endsWith(`shared/i18n/${file}`))?.[1];
const APP_GLOBALS = {
  "react":             "__Mirocard.React",
  "react-dom":         "__Mirocard.ReactDOM",
  "react/jsx-runtime": "__Mirocard.jsxRuntime",
};

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  build: {
    target: BROWSER_TARGETS,
    lib: {
      entry:    path.resolve(__dirname, `src/topics/renderers/${RENDERER}/index.jsx`),
      name:     "__MirocardRenderer",
      formats:  ["iife"],
      fileName: () => "renderer",
    },
    outDir:      path.resolve(__dirname, `tools/${RENDERER}/dist`),
    emptyOutDir: true,
    cssCodeSplit: false,
    rollupOptions: {
      external: (id) => id in APP_GLOBALS || Boolean(appI18n(id)),
      output: {
        globals: (id) => APP_GLOBALS[id] ?? appI18n(id),
      },
    },
  },
});
