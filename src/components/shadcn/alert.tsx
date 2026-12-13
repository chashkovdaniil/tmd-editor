// shadcn/ui New York registry (MIT); adapted for scoped utilities in Obsidian.
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "./utils"

const alertVariants = cva(
  "tmd-relative tmd-w-full tmd-rounded-lg tmd-border tmd-px-4 tmd-py-3 tmd-text-sm [&>svg+div]:tmd-translate-y-[-3px] [&>svg]:tmd-absolute [&>svg]:tmd-left-4 [&>svg]:tmd-top-4 [&>svg]:tmd-text-foreground [&>svg~*]:tmd-pl-7",
  {
    variants: {
      variant: {
        default: "tmd-bg-background tmd-text-foreground",
        destructive:
          "tmd-border-destructive tmd-text-destructive [&>svg]:tmd-text-destructive",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const Alert = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants>
>(({ className, variant, ...props }, ref) => (
  <div
    ref={ref}
    data-slot="alert"
    role="alert"
    className={cn(alertVariants({ variant }), className)}
    {...props}
  />
))
Alert.displayName = "Alert"

const AlertTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h5
    ref={ref}
    className={cn("tmd-mb-1 tmd-font-medium tmd-leading-none tmd-tracking-tight", className)}
    {...props}
  />
))
AlertTitle.displayName = "AlertTitle"

const AlertDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("tmd-text-sm [&_p]:tmd-leading-relaxed", className)}
    {...props}
  />
))
AlertDescription.displayName = "AlertDescription"

export { Alert, AlertTitle, AlertDescription }
