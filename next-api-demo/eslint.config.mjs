import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Keeps the two sides apart. The screens reach the server only through the API (frontend/data),
// and both sides may use the rules and types in shared/.
const cannotImport = (folder, others) => ({
  files: [`${folder}/**`],
  rules: {
    "no-restricted-imports": ["error", {
      patterns: [{ group: others.map((other) => `@/${other}/**`), message: `Files in ${folder}/ cannot use ${others.join("/ or ")}/. Put code that both sides need in shared/.` }],
    }],
  },
});

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  cannotImport("frontend", ["backend", "app"]),
  cannotImport("backend", ["frontend", "app"]),
  cannotImport("shared", ["frontend", "backend", "app"]),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
