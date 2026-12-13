// shadcn/ui New York registry (MIT); adapted for scoped utilities in Obsidian.
import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "./utils"

const buttonVariants = cva(
  "tmd-inline-flex tmd-items-center tmd-justify-center tmd-gap-2 tmd-whitespace-nowrap tmd-rounded-md tmd-text-sm tmd-font-medium tmd-transition-colors focus-visible:tmd-outline-none focus-visible:tmd-ring-1 focus-visible:tmd-ring-ring disabled:tmd-pointer-events-none disabled:tmd-opacity-50 [&_svg]:tmd-pointer-events-none [&_svg]:tmd-size-4 [&_svg]:tmd-shrink-0",
  {
    variants: {
      variant: {
        default:
          "tmd-bg-primary tmd-text-primary-foreground tmd-shadow hover:tmd-bg-primary/90",
        destructive:
          "tmd-bg-destructive tmd-text-destructive-foreground tmd-shadow-sm hover:tmd-bg-destructive/90",
        outline:
          "tmd-border tmd-border-input tmd-bg-background tmd-shadow-sm hover:tmd-bg-accent hover:tmd-text-accent-foreground",
        secondary:
          "tmd-bg-secondary tmd-text-secondary-foreground tmd-shadow-sm hover:tmd-bg-secondary/80",
        ghost: "hover:tmd-bg-accent hover:tmd-text-accent-foreground",
        link: "tmd-text-primary tmd-underline-offset-4 hover:tmd-underline",
      },
      size: {
        default: "tmd-h-9 tmd-px-4 tmd-py-2",
        sm: "tmd-h-8 tmd-rounded-md tmd-px-3 tmd-text-xs",
        lg: "tmd-h-10 tmd-rounded-md tmd-px-8",
        icon: "tmd-h-9 tmd-w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        data-slot="button"
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
