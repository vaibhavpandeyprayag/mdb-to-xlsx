import { defineConfig } from "vite";
import { nodePolyfills } from "vite-plugin-node-polyfills";

// mdb-reader's browser build pulls in a few Node built-ins (via its decryption
// dependencies), so polyfill just those. crypto is intentionally not included.
export default defineConfig({
  // Relative asset paths so the build also works inside the Electron app.
  base: "./",
  plugins: [
    nodePolyfills({
      include: ["buffer", "process", "stream", "events", "util"],
      globals: { Buffer: true, process: true, global: true },
    }),
  ],
  build: { chunkSizeWarningLimit: 1500 },
});
