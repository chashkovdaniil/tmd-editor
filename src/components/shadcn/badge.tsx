// shadcn/ui New York registry (MIT); adapted for scoped utilities in Obsidian.
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "./utils"

const badgeVariants = cva(
  "tmd-inline-flex tmd-items-center tmd-rounded-md tmd-border tmd-px-2.5 tmd-py-0.5 tmd-text-xs tmd-font-semibold tmd-transition-colors focus:tmd-outline-none focus:tmd-ring-2 focus:tmd-ring-ring focus:tmd-ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "tmd-border-transparent tmd-bg-primary tmd-text-primary-foreground tmd-shadow hover:tmd-bg-primary/80",
        secondary:
          "tmd-border-transparent tmd-bg-secondary tmd-text-secondary-foreground hover:tmd-bg-secondary/80",
        destructive:
          "tmd-border-transparent tmd-bg-destructive tmd-text-destructive-foreground tmd-shadow hover:tmd-bg-destructive/80",
        outline: "tmd-text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
