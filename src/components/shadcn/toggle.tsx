// shadcn/ui New York registry (MIT); adapted for scoped utilities in Obsidian.
import * as React from "react"
import * as TogglePrimitive from "@radix-ui/react-toggle"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "./utils"

const toggleVariants = cva(
  "tmd-inline-flex tmd-items-center tmd-justify-center tmd-gap-2 tmd-rounded-md tmd-text-sm tmd-font-medium tmd-transition-colors hover:tmd-bg-muted hover:tmd-text-muted-foreground focus-visible:tmd-outline-none focus-visible:tmd-ring-1 focus-visible:tmd-ring-ring disabled:tmd-pointer-events-none disabled:tmd-opacity-50 data-[state=on]:tmd-bg-accent data-[state=on]:tmd-text-accent-foreground [&_svg]:tmd-pointer-events-none [&_svg]:tmd-size-4 [&_svg]:tmd-shrink-0",
  {
    variants: {
      variant: {
        default: "tmd-bg-transparent",
        outline:
          "tmd-border tmd-border-input tmd-bg-transparent tmd-shadow-sm hover:tmd-bg-accent hover:tmd-text-accent-foreground",
      },
      size: {
        default: "tmd-h-9 tmd-px-2 tmd-min-w-9",
        sm: "tmd-h-8 tmd-px-1.5 tmd-min-w-8",
        lg: "tmd-h-10 tmd-px-2.5 tmd-min-w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

const Toggle = React.forwardRef<
  React.ElementRef<typeof TogglePrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof TogglePrimitive.Root> &
    VariantProps<typeof toggleVariants>
>(({ className, variant, size, ...props }, ref) => (
  <TogglePrimitive.Root
    ref={ref}
    className={cn(toggleVariants({ variant, size, className }))}
    {...props}
  />
))

Toggle.displayName = TogglePrimitive.Root.displayName

export { Toggle, toggleVariants }
