import { Input } from "@kansoku-ui/ui/components/input"
import { Label } from "@kansoku-ui/ui/components/label"
import { FileQuestionIcon } from "lucide-react"
import { z } from "zod"

import { RightSidebarContent } from "../right-sidebar"
import { registerTabKind, type TabKindProps } from "./registry"

const stateSchema = z.object({ note: z.string().default("") })
type PlaceholderState = z.infer<typeof stateSchema>

function PlaceholderTab({ tab, update }: TabKindProps<PlaceholderState>) {
  return (
    <div className="flex flex-col gap-2 p-4">
      <p className="text-sm text-muted-foreground">
        A placeholder analysis. Its state persists and is mirrored into the URL.
      </p>
      <Label htmlFor={`note-${tab.id}`}>Note</Label>
      <Input
        id={`note-${tab.id}`}
        aria-label="Note"
        className="max-w-sm"
        value={tab.state.note}
        onChange={(event) => update({ note: event.target.value })}
      />
      <RightSidebarContent>
        <p className="text-sm" data-testid="placeholder-options">
          Options for {tab.title}
        </p>
      </RightSidebarContent>
    </div>
  )
}

// A fixture for the shell's own tests, which run on the dev server; nobody analyses anything with it.
if (import.meta.env.DEV) {
  registerTabKind("placeholder", {
    label: "Placeholder",
    icon: FileQuestionIcon,
    searchSchema: stateSchema,
    component: PlaceholderTab,
    createDefault: () => ({ note: "" }),
  })
}
