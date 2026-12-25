import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Relative base ("./") ensures GitHub Pages works cleanly under any repository name
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
});
