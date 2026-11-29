import { nextJsConfig } from "@workspace/eslint-config/next-js"

/** @type {import("eslint").Linter.Config} */
export default [
  ...nextJsConfig,
  // public/ holds static and built assets (e.g. the widget.js embed bundle).
  { ignores: ["public/**"] },
]
