import { createCsrfMiddleware, createMiddleware, createStart } from "@tanstack/react-start"

import { configurationProblem } from "./server/startup"

/**
 * In production, a server with no valid connections answers 503 and says what to set, before
 * rendering anything. In development, the root route's guidance page is more useful.
 */
const configurationCheck = createMiddleware({ type: "request" }).server(({ next }) => {
  if (!import.meta.env.DEV) {
    const problem = configurationProblem()
    if (problem) {
      return new Response(`${problem}\n`, {
        status: 503,
        headers: { "content-type": "text/plain; charset=utf-8" },
      }) as never
    }
  }
  return next()
})

/**
 * Defining this file turns off Start's automatic CSRF protection, so it is added here explicitly.
 * Behind a gateway that terminates TLS or rewrites Host, the public origin differs from the one
 * this process sees: `KANSOKU_UI_PUBLIC_ORIGIN` names it, read when the server starts.
 */
export const startInstance = createStart(() => {
  const origin = process.env.KANSOKU_UI_PUBLIC_ORIGIN
  return {
    requestMiddleware: [
      configurationCheck,
      createCsrfMiddleware({
        filter: (context) => context.handlerType === "serverFn",
        ...(origin ? { origin } : {}),
      }),
    ],
  }
})
