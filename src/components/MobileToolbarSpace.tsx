import * as React from "react";
import { MOBILE_TOOLBAR_SPACE } from "../mobileToolbar";

export function MobileToolbarSpace() {
  return <div data-tmd-mobile-toolbar-space aria-hidden="true" style={{ height: MOBILE_TOOLBAR_SPACE, flexShrink: 0 }} />;
}
