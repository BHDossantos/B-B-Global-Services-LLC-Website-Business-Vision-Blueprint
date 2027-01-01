import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

// Flat config (ESLint 9+). Same rule set the old .eslintrc.json used:
// "extends": "next/core-web-vitals".
const config = [
  ...nextCoreWebVitals,
  {
    ignores: [".next/**", "out/**", "node_modules/**", "next-env.d.ts"],
  },
];

export default config;
