import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["dist/", "build/", ".venv/"] },
  js.configs.recommended,
  { files: ["web/**"], languageOptions: { globals: globals.browser } },
  { files: ["tests/**", "*.config.js"], languageOptions: { globals: globals.node } },
];
