// shadcn/ui New York registry (MIT); adapted for scoped utilities in Obsidian.
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "./utils"
import { Slot } from "@radix-ui/react-slot"

import { Separator } from "./separator"

function ItemGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      role="list"
      data-slot="item-group"
      className={cn("tmd-group/item-group tmd-flex tmd-flex-col", className)}
      {...props}
    />
  )
}

function ItemSeparator({
  className,
  ...props
}: React.ComponentProps<typeof Separator>) {
  return (
    <Separator
      data-slot="item-separator"
      orientation="horizontal"
      className={cn("tmd-my-0", className)}
      {...props}
    />
  )
}

const itemVariants = cva(
  "tmd-group/item tmd-flex tmd-flex-wrap tmd-items-center tmd-rounded-md tmd-border tmd-border-transparent tmd-text-sm tmd-transition-colors tmd-duration-100 tmd-outline-none focus-visible:tmd-border-ring focus-visible:tmd-ring-[3px] focus-visible:tmd-ring-ring [&:is(a)]:tmd-transition-colors [&:is(a)]:hover:tmd-bg-accent",
  {
    variants: {
      variant: {
        default: "tmd-bg-transparent",
        outline: "tmd-border-border",
        muted: "tmd-bg-muted",
      },
      size: {
        default: "tmd-gap-4 tmd-p-4",
        sm: "tmd-gap-2.5 tmd-px-4 tmd-py-3",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Item({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"div"> &
  VariantProps<typeof itemVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "div"
  return (
    <Comp
      data-slot="item"
      data-variant={variant}
      data-size={size}
      className={cn(itemVariants({ variant, size, className }))}
      {...props}
    />
  )
}

const itemMediaVariants = cva(
  "tmd-flex tmd-shrink-0 tmd-items-center tmd-justify-center tmd-gap-2 group-has-[[data-slot=item-description]]/item:tmd-translate-y-0.5 group-has-[[data-slot=item-description]]/item:tmd-self-start [&_svg]:tmd-pointer-events-none",
  {
    variants: {
      variant: {
        default: "tmd-bg-transparent",
        icon: "tmd-size-8 tmd-rounded-sm tmd-border tmd-bg-muted [&_svg:not([class*='size-'])]:tmd-size-4",
        image:
          "tmd-size-10 tmd-overflow-hidden tmd-rounded-sm [&_img]:tmd-size-full [&_img]:tmd-object-cover",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function ItemMedia({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof itemMediaVariants>) {
  return (
    <div
      data-slot="item-media"
      data-variant={variant}
      className={cn(itemMediaVariants({ variant, className }))}
      {...props}
    />
  )
}

function ItemContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-content"
      className={cn(
        "tmd-flex tmd-flex-1 tmd-flex-col tmd-gap-1 [&+[data-slot=item-content]]:tmd-flex-none",
        className
      )}
      {...props}
    />
  )
}

function ItemTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-title"
      className={cn(
        "tmd-flex tmd-w-fit tmd-items-center tmd-gap-2 tmd-text-sm tmd-leading-snug tmd-font-medium",
        className
      )}
      {...props}
    />
  )
}

function ItemDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="item-description"
      className={cn(
        "tmd-line-clamp-2 tmd-text-sm tmd-leading-normal tmd-font-normal tmd-text-balance tmd-text-muted-foreground",
        "[&>a]:tmd-underline [&>a]:tmd-underline-offset-4 [&>a:hover]:tmd-text-primary",
        className
      )}
      {...props}
    />
  )
}

function ItemActions({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-actions"
      className={cn("tmd-flex tmd-items-center tmd-gap-2", className)}
      {...props}
    />
  )
}

function ItemHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-header"
      className={cn(
        "tmd-flex tmd-basis-full tmd-items-center tmd-justify-between tmd-gap-2",
        className
      )}
      {...props}
    />
  )
}

function ItemFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-footer"
      className={cn(
        "tmd-flex tmd-basis-full tmd-items-center tmd-justify-between tmd-gap-2",
        className
      )}
      {...props}
    />
  )
}

export {
  Item,
  ItemMedia,
  ItemContent,
  ItemActions,
  ItemGroup,
  ItemSeparator,
  ItemTitle,
  ItemDescription,
  ItemHeader,
  ItemFooter,
}
