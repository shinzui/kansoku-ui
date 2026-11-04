import { cn } from "cn"
import {
  composeRenderProps,
  Switch as SwitchPrimitive,
  type SwitchProps as SwitchPrimitiveProps,
} from "react-aria-components"

function Switch({
  className,
  size = "default",
  children,
  ...props
}: SwitchPrimitiveProps & {
  size?: "sm" | "default"
}) {
  return (
    <SwitchPrimitive
      data-slot="switch"
      data-size={size}
      className={cn(
        "peer group/switch relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap outline-none data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {composeRenderProps(children, (children, { isSelected }) => (
        <>
          {/* shadcn's root is the track; here the track is a child so a label can sit beside it. */}
          <span
            data-slot="switch-track"
            className="inline-flex shrink-0 items-center rounded-full border border-transparent bg-input transition-all group-data-[size=default]/switch:h-[18.4px] group-data-[size=default]/switch:w-[32px] group-data-[size=sm]/switch:h-[14px] group-data-[size=sm]/switch:w-[24px] group-data-focus-visible/switch:border-ring group-data-focus-visible/switch:ring-3 group-data-focus-visible/switch:ring-ring/50 group-data-invalid/switch:border-destructive group-data-invalid/switch:ring-3 group-data-invalid/switch:ring-destructive/20 group-data-selected/switch:bg-primary dark:bg-input/80 dark:group-data-selected/switch:bg-primary"
          >
            <span
              data-slot="switch-thumb"
              data-selected={isSelected || undefined}
              className="pointer-events-none block rounded-full bg-background ring-0 transition-transform group-data-[size=default]/switch:size-4 group-data-[size=default]/switch:not-data-selected:translate-x-0 group-data-[size=default]/switch:data-selected:translate-x-[calc(100%-2px)] group-data-[size=sm]/switch:size-3 group-data-[size=sm]/switch:not-data-selected:translate-x-0 group-data-[size=sm]/switch:data-selected:translate-x-[calc(100%-2px)] dark:not-data-selected:bg-foreground dark:data-selected:bg-primary-foreground"
            />
          </span>
          {children}
        </>
      ))}
    </SwitchPrimitive>
  )
}

export { Switch }
