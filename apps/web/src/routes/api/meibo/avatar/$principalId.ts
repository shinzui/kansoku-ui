import { createFileRoute } from "@tanstack/react-router"

import { meiboDirectory } from "@/server/meibo.server"

/**
 * A Meibo organization member's avatar, proxied with this server's reader token so the browser
 * never holds one (ADR-17). 404 when the directory is off, for anyone outside the organization,
 * or for a member without an avatar; 304 when the `If-None-Match` ETag still holds.
 */
export const Route = createFileRoute("/api/meibo/avatar/$principalId")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const directory = meiboDirectory()
        if (directory === null) return new Response(null, { status: 404 })
        return directory.avatar(params.principalId, request.headers.get("if-none-match"))
      },
    },
  },
})
