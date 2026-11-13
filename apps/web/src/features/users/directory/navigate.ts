import { useNavigate } from "@tanstack/react-router"
import { useCallback } from "react"

import type { UsersSearch } from "./search"

/** Changes the page's search and keeps everything else in it. */
export function useUsersNavigate() {
  const navigate = useNavigate()
  return useCallback(
    (update: (search: UsersSearch) => UsersSearch) =>
      void navigate({ to: ".", search: (previous: UsersSearch) => update(previous) } as never),
    [navigate],
  )
}
