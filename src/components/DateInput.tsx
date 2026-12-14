import * as React from "react";
import { usesMobileToolbar } from "../mobileToolbar";
import { Input } from "./shadcn/input";

export function DateInput({ className, compact, ...props }: Omit<React.ComponentProps<"input">, "type"> & { compact?: boolean }) {
  const size = compact ? " tmd-mt-1 tmd-schedule-date" : "";
  if (!usesMobileToolbar()) return <Input {...props} type="date" className={(className ?? "") + size} />;

  // Size the visible frame separately from WebKit's native date widget.
  // Leave the actual control in place for native selection and accessibility.
  return <div className={"tmd-date-frame" + size}>
    <Input {...props} type="date" className={className} />
  </div>;
}
