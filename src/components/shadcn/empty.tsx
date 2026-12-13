// shadcn/ui New York registry (MIT); adapted for scoped utilities in Obsidian.
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "./utils"

function Empty({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty"
      className={cn(
        "tmd-flex tmd-min-w-0 tmd-flex-1 tmd-flex-col tmd-items-center tmd-justify-center tmd-gap-6 tmd-rounded-lg tmd-border-dashed tmd-p-6 tmd-text-center tmd-text-balance md:tmd-p-12",
        className
      )}
      {...props}
    />
  )
}

function EmptyHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-header"
      className={cn(
        "tmd-flex tmd-max-w-sm tmd-flex-col tmd-items-center tmd-gap-2 tmd-text-center",
        className
      )}
      {...props}
    />
  )
}

const emptyMediaVariants = cva(
  "tmd-mb-2 tmd-flex tmd-shrink-0 tmd-items-center tmd-justify-center [&_svg]:tmd-pointer-events-none [&_svg]:tmd-shrink-0",
  {
    variants: {
      variant: {
        default: "tmd-bg-transparent",
        icon: "tmd-flex tmd-size-10 tmd-shrink-0 tmd-items-center tmd-justify-center tmd-rounded-lg tmd-bg-muted tmd-text-foreground [&_svg:not([class*='size-'])]:tmd-size-6",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function EmptyMedia({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof emptyMediaVariants>) {
  return (
    <div
      data-slot="empty-icon"
      data-variant={variant}
      className={cn(emptyMediaVariants({ variant, className }))}
      {...props}
    />
  )
}

function EmptyTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-title"
      className={cn("tmd-text-lg tmd-font-medium tmd-tracking-tight", className)}
      {...props}
    />
  )
}

function EmptyDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <div
      data-slot="empty-description"
      className={cn(
        "tmd-text-sm/relaxed tmd-text-muted-foreground [&>a]:tmd-underline [&>a]:tmd-underline-offset-4 [&>a:hover]:tmd-text-primary",
        className
      )}
      {...props}
    />
  )
}

function EmptyContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-content"
      className={cn(
        "tmd-flex tmd-w-full tmd-max-w-sm tmd-min-w-0 tmd-flex-col tmd-items-center tmd-gap-4 tmd-text-sm tmd-text-balance",
        className
      )}
      {...props}
    />
  )
}

export {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
  EmptyMedia,
}
