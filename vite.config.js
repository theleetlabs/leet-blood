import { copyFileSync } from "node:fs";
import { defineConfig } from "vite";

const TTF = "fonts/dist/leet-blood.ttf";

export default defineConfig({
  base: "./", // GitHub Pages serves the site from /<repository>/
  build: { target: "es2022", assetsInlineLimit: 0 },
  optimizeDeps: { exclude: ["harfbuzzjs"] }, // it loads its .wasm from beside itself
  plugins: [
    {
      name: "download-link",
      configureServer(server) {
        server.middlewares.use((request, _response, next) => {
          if (request.url === "/leet-blood.ttf") request.url = `/${TTF}`;
          next();
        });
      },
      writeBundle: ({ dir }) => copyFileSync(TTF, `${dir}/leet-blood.ttf`),
    },
  ],
});
