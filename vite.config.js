import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Writes sw.js, see src/serviceWorker.js.
const serviceWorker = () => ({
  name: "service-worker",
  apply: "build",
  enforce: "post",
  generateBundle(_, bundle) {
    const { "index.html": page, ...files } = bundle;
    const constants = `const PAGE = ${JSON.stringify(page.source)};\n`
      + `const FILES = ${JSON.stringify(Object.keys(files).map((name) => `/${name}`))};\n`;
    this.emitFile({
      type: "asset", fileName: "sw.js", source: constants + readFileSync(new URL("src/serviceWorker.js", import.meta.url), "utf8"),
    });
  },
});

export default defineConfig({
  plugins: [react(), serviceWorker()],
  test: {
    environment: "node",
  },
});
