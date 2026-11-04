import { Button } from "@kansoku-ui/ui/components/button"
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@kansoku-ui/ui/components/sheet"
import { createFileRoute } from "@tanstack/react-router"

import { useTheme } from "@/shell/theme"

export const Route = createFileRoute("/")({ component: Placeholder })

function Placeholder() {
  const { resolved, setTheme } = useTheme()
  return (
    <main className="mx-auto flex max-w-2xl flex-col items-start gap-4 p-8">
      <h1 className="text-2xl font-semibold">kansoku</h1>
      <p className="text-muted-foreground">The application shell arrives with the next plans.</p>
      <div className="flex gap-2">
        <Button onPress={() => setTheme(resolved === "dark" ? "light" : "dark")}>
          Toggle theme
        </Button>
        <SheetTrigger>
          <Button variant="outline">Open sheet</Button>
          <Sheet side="right">
            <SheetHeader>
              <SheetTitle>Right sheet</SheetTitle>
              <SheetDescription>Right sheet placeholder</SheetDescription>
            </SheetHeader>
          </Sheet>
        </SheetTrigger>
      </div>
    </main>
  )
}
