import { defineProject } from "vitest/config"

export default defineProject({
  resolve: { tsconfigPaths: true },
  test: {
    name: "charts",
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
  },
})
