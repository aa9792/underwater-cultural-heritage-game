import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Build the shared browser UI only; Cloudflare-only code stays in its Worker.
export default defineConfig({
  plugins: [react()],
  build: { outDir: "dist-vercel" },
});
