// shadcn/ui New York registry (MIT); scoped for Obsidian.
import * as React from "react"
import * as AccordionPrimitive from "@radix-ui/react-accordion"
import { ChevronDown } from "lucide-react"

import { cn } from "./utils"

const Accordion = AccordionPrimitive.Root

const AccordionItem = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Item>
>(({ className, ...props }, ref) => (
  <AccordionPrimitive.Item
    ref={ref}
    data-slot="accordion-item"
    className={cn("tmd-border-0 tmd-border-b tmd-border-solid tmd-border-border", className)}
    {...props}
  />
))
AccordionItem.displayName = "AccordionItem"

const AccordionTrigger = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Trigger>
>(({ className, children, ...props }, ref) => (
  <AccordionPrimitive.Header className="tmd-m-0 tmd-flex">
    <AccordionPrimitive.Trigger
      ref={ref}
      className={cn(
        "tmd-accordion-trigger tmd-flex tmd-min-h-11 tmd-flex-1 tmd-items-center tmd-justify-between tmd-gap-3 tmd-py-3 tmd-text-left tmd-text-sm tmd-font-medium [&[data-state=open]>svg]:tmd-rotate-180",
        className
      )}
      {...props}
    >
      {children}
      <ChevronDown aria-hidden="true" className="tmd-h-4 tmd-w-4 tmd-shrink-0 tmd-text-muted-foreground motion-safe:tmd-transition-transform motion-safe:tmd-duration-200" />
    </AccordionPrimitive.Trigger>
  </AccordionPrimitive.Header>
))
AccordionTrigger.displayName = AccordionPrimitive.Trigger.displayName

const AccordionContent = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <AccordionPrimitive.Content
    ref={ref}
    className="tmd-accordion-motion tmd-overflow-hidden tmd-text-sm"
    {...props}
  >
    <div className={cn("tmd-pb-3 tmd-pt-0", className)}>{children}</div>
  </AccordionPrimitive.Content>
))
AccordionContent.displayName = AccordionPrimitive.Content.displayName

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent }
