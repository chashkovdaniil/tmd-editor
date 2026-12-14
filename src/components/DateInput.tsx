import * as React from "react";
import { usesMobileToolbar } from "../mobileToolbar";
import { Input } from "./shadcn/input";

export function displayDateValue(value: unknown): string {
  const match = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  return match ? `${match[3]}.${match[2]}.${match[1]}` : "";
}

export function DateInput({ className, compact, ...props }: Omit<React.ComponentProps<"input">, "type"> & { compact?: boolean }) {
  const size = compact ? " tmd-mt-1 tmd-schedule-date" : "";
  if (!usesMobileToolbar()) return <Input {...props} type="date" className={(className ?? "") + size} />;

  // Render the visible date consistently; the system field still owns taps,
  // focus, validation, the picker, and the accessibility value.
  const display = displayDateValue(props.value ?? props.defaultValue);
  return <div className={"tmd-date-frame" + size}>
    <span className="tmd-date-value" aria-hidden="true" data-empty={display ? undefined : ""}>
      {display || "ДД.ММ.ГГГГ"}
    </span>
    <Input {...props} type="date" className={className} />
  </div>;
}
