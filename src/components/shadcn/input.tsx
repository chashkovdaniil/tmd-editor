// shadcn/ui New York registry (MIT); adapted for scoped utilities in Obsidian.
import * as React from "react"

import { cn } from "./utils"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        data-slot="input"
        type={type}
        className={cn(
          "tmd-flex tmd-h-9 tmd-w-full tmd-rounded-md tmd-border tmd-border-input tmd-bg-transparent tmd-px-3 tmd-py-1 tmd-text-base tmd-shadow-sm tmd-transition-colors file:tmd-border-0 file:tmd-bg-transparent file:tmd-text-sm file:tmd-font-medium file:tmd-text-foreground placeholder:tmd-text-muted-foreground focus-visible:tmd-outline-none focus-visible:tmd-ring-1 focus-visible:tmd-ring-ring disabled:tmd-cursor-not-allowed disabled:tmd-opacity-50 md:tmd-text-sm",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
