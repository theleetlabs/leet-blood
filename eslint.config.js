import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["dist/", "build/", ".venv/", "video/"] },
  js.configs.recommended,
  { files: ["web/**"], languageOptions: { globals: globals.browser } },
  { files: ["tests/**", "scripts/**", "*.config.js"], languageOptions: { globals: globals.node } },
];
