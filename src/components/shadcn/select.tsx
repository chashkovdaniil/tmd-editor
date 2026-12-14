// shadcn/ui New York registry (MIT); adapted for scoped utilities in Obsidian.
import * as React from "react"
import * as SelectPrimitive from "@radix-ui/react-select"
import { Check, ChevronDown, ChevronUp } from "lucide-react"

import { cn } from "./utils"
import { MOBILE_TOOLBAR_INSET, usesMobileToolbar } from "../../mobileToolbar"

const Select = SelectPrimitive.Root

const SelectGroup = SelectPrimitive.Group

const SelectValue = SelectPrimitive.Value

const SelectTrigger = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    data-slot="select-trigger"
    className={cn(
      "tmd-flex tmd-h-9 tmd-w-full tmd-items-center tmd-justify-between tmd-whitespace-nowrap tmd-rounded-md tmd-border tmd-border-input tmd-bg-transparent tmd-px-3 tmd-py-2 tmd-text-sm tmd-shadow-sm tmd-ring-offset-background data-[placeholder]:tmd-text-muted-foreground focus:tmd-outline-none focus:tmd-ring-1 focus:tmd-ring-ring disabled:tmd-cursor-not-allowed disabled:tmd-opacity-50 [&>span]:tmd-line-clamp-1",
      className
    )}
    {...props}
  >
    {children}
    <SelectPrimitive.Icon asChild>
      <ChevronDown className="tmd-h-4 tmd-w-4 tmd-opacity-50" />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
))
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName

const SelectScrollUpButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollUpButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollUpButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollUpButton
    ref={ref}
    className={cn(
      "tmd-flex tmd-cursor-default tmd-items-center tmd-justify-center tmd-py-1",
      className
    )}
    {...props}
  >
    <ChevronUp className="tmd-h-4 tmd-w-4" />
  </SelectPrimitive.ScrollUpButton>
))
SelectScrollUpButton.displayName = SelectPrimitive.ScrollUpButton.displayName

const SelectScrollDownButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollDownButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollDownButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollDownButton
    ref={ref}
    className={cn(
      "tmd-flex tmd-cursor-default tmd-items-center tmd-justify-center tmd-py-1",
      className
    )}
    {...props}
  >
    <ChevronDown className="tmd-h-4 tmd-w-4" />
  </SelectPrimitive.ScrollDownButton>
))
SelectScrollDownButton.displayName =
  SelectPrimitive.ScrollDownButton.displayName

const SelectContent = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content> & { portalContainer: HTMLElement | null }
>(({ className, children, position = "popper", portalContainer, collisionPadding = 8, ...props }, ref) => {
  const edges = typeof collisionPadding === "number"
    ? { top: collisionPadding, right: collisionPadding, bottom: collisionPadding, left: collisionPadding }
    : collisionPadding
  const padding = usesMobileToolbar()
    ? { ...edges, bottom: Math.max(edges.bottom ?? 0, MOBILE_TOOLBAR_INSET) }
    : collisionPadding
  return portalContainer ? (
    <SelectPrimitive.Portal container={portalContainer}>
      <SelectPrimitive.Content
        ref={ref}
        data-slot="select-content"
        className={cn(
          "tmd-relative tmd-z-[1000] tmd-max-h-[var(--radix-select-content-available-height)] tmd-min-w-[8rem] tmd-overflow-y-auto tmd-overflow-x-hidden tmd-rounded-md tmd-border tmd-bg-popover tmd-text-popover-foreground tmd-shadow-md tmd-origin-[--radix-select-content-transform-origin]",
          className
        )}
        position={position}
        collisionPadding={padding}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport
          className={cn(
            "tmd-p-1",
            position === "popper" &&
              "tmd-w-full tmd-min-w-[var(--radix-select-trigger-width)]"
          )}
        >
          {children}
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  ) : null
})
SelectContent.displayName = SelectPrimitive.Content.displayName

const SelectLabel = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Label>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Label
    ref={ref}
    className={cn("tmd-px-2 tmd-py-1.5 tmd-text-sm tmd-font-semibold", className)}
    {...props}
  />
))
SelectLabel.displayName = SelectPrimitive.Label.displayName

const SelectItem = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    data-slot="select-item"
    className={cn(
      "tmd-relative tmd-flex tmd-w-full tmd-cursor-default tmd-select-none tmd-items-center tmd-rounded-sm tmd-py-1.5 tmd-pl-2 tmd-pr-8 tmd-text-sm tmd-outline-none focus:tmd-bg-accent focus:tmd-text-accent-foreground data-[disabled]:tmd-pointer-events-none data-[disabled]:tmd-opacity-50",
      className
    )}
    {...props}
  >
    <span className="tmd-absolute tmd-right-2 tmd-flex tmd-h-3.5 tmd-w-3.5 tmd-items-center tmd-justify-center">
      <SelectPrimitive.ItemIndicator>
        <Check className="tmd-h-4 tmd-w-4" />
      </SelectPrimitive.ItemIndicator>
    </span>
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
))
SelectItem.displayName = SelectPrimitive.Item.displayName

const SelectSeparator = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Separator
    ref={ref}
    className={cn("-tmd-mx-1 tmd-my-1 tmd-h-px tmd-bg-muted", className)}
    {...props}
  />
))
SelectSeparator.displayName = SelectPrimitive.Separator.displayName

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
  SelectScrollUpButton,
  SelectScrollDownButton,
}
