import { Button } from "@kansoku-ui/ui/components/button"
import { Input } from "@kansoku-ui/ui/components/input"
import { Label } from "@kansoku-ui/ui/components/label"
import { Textarea } from "@kansoku-ui/ui/components/textarea"
import { createFormHook, createFormHookContexts } from "@tanstack/react-form"
import { useId } from "react"

export const { fieldContext, formContext, useFieldContext, useFormContext } =
  createFormHookContexts()

/** A schema's message, or a plain string a validator returned. */
function messageOf(error: unknown): string | null {
  if (typeof error === "string") return error
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message)
  }
  return null
}

export function FieldError({ errors }: { errors: readonly unknown[] }) {
  const [message] = errors.flatMap((error) => messageOf(error) ?? [])
  return message ? (
    <p role="alert" className="text-xs text-destructive" data-testid="field-error">
      {message}
    </p>
  ) : null
}

export type FormIssues = Record<string, string[]>

/**
 * A schema's issues by dotted path. A schema passed as a form validator pins its errors on fields
 * with no instance (a condition's event, a ratio's numerator), and they then never clear, so forms
 * with nested values validate in `onSubmit` and keep the issues themselves.
 */
export function issuesOf(
  schema: { safeParse: (value: unknown) => { error?: { issues: readonly unknown[] } | undefined } },
  value: unknown,
): FormIssues {
  const issues: FormIssues = {}
  const found = (schema.safeParse(value).error?.issues ?? []) as readonly {
    path: readonly PropertyKey[]
    message: string
  }[]
  for (const { path, message } of found) {
    const key = path.map(String).join(".")
    issues[key] = [...(issues[key] ?? []), message]
  }
  return issues
}

function TextField({
  label,
  placeholder,
  errors,
}: {
  label: string
  placeholder?: string
  errors?: readonly unknown[]
}) {
  const field = useFieldContext<string>()
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Input
        id={id}
        className="h-8 text-xs"
        {...(placeholder ? { placeholder } : {})}
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.target.value)}
      />
      <FieldError errors={errors ?? field.state.meta.errors} />
    </div>
  )
}

function TextAreaField({ label }: { label: string }) {
  const field = useFieldContext<string>()
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Textarea
        id={id}
        className="min-h-16 text-xs"
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.target.value)}
      />
      <FieldError errors={field.state.meta.errors} />
    </div>
  )
}

function SubmitButton({ label }: { label: string }) {
  const form = useFormContext()
  return (
    <form.Subscribe selector={(state) => state.isSubmitting}>
      {(isSubmitting) => (
        <Button type="submit" size="sm" isDisabled={isSubmitting}>
          {isSubmitting ? "Saving…" : label}
        </Button>
      )}
    </form.Subscribe>
  )
}

/** The application's form hook: every non-trivial form is built from these fields. */
export const { useAppForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { TextField, TextAreaField },
  formComponents: { SubmitButton },
})
