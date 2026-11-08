import { execSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { fileURLToPath, pathToFileURL } from "node:url"

import tailwindcss from "@tailwindcss/vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import viteReact from "@vitejs/plugin-react"
import { nitro } from "nitro/vite"
import { defineConfig } from "vite"

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
  version: string
}

function gitCommit(): string {
  if (process.env.KANSOKU_UI_GIT_COMMIT) return process.env.KANSOKU_UI_GIT_COMMIT
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim()
  } catch {
    return "unknown"
  }
}

export default defineConfig(({ command }) => ({
  server: {
    port: 3000,
    strictPort: true,
    // Under Playwright (which sets VITE_HIDE_DEVTOOLS), a test that closes its page while server
    // functions are still answering leaves an "aborted" request error, which Vite replays as an
    // overlay on the next test's page, over whatever that test clicks. Errors that matter still
    // fail tests: the page does not render, or the console fixture sees them.
    hmr: { overlay: process.env.VITE_HIDE_DEVTOOLS !== "1" },
  },
  resolve: { tsconfigPaths: true },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __GIT_COMMIT__: JSON.stringify(gitCommit()),
  },
  // Start's documentation requires React's plugin after Start's.
  // Bundle every dependency into the server output. Left external, a CommonJS dependency keeps a
  // runtime require("react") that Nitro cannot see, which fails outside this repository's
  // node_modules. Only for builds: the dev server's module runner cannot inline CommonJS.
  ...(command === "build" ? { ssr: { noExternal: true } } : {}),
  plugins: [
    tailwindcss(),
    tanstackStart({ srcDirectory: "src" }),
    viteReact(),
    nitro({
      preset: "node-server",
      ...(command === "build"
        ? {
            entry: fileURLToPath(new URL("./server/entry.mjs", import.meta.url)),
            // Nitro's package-private imports need an alias for an entry outside its package.
            alias: {
              "#nitro/runtime": fileURLToPath(
                new URL(
                  "./dist/runtime/internal",
                  pathToFileURL(createRequire(import.meta.url).resolve("nitro/package.json")),
                ),
              ),
            },
          }
        : {}),
    }),
  ],
}))
