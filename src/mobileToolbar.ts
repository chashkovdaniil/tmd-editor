import { Platform } from "obsidian";

// Obsidian's floating navigation occupies space inside the mobile viewport.
export const MOBILE_TOOLBAR_INSET = 96;
export const MOBILE_TOOLBAR_SPACE = `max(${MOBILE_TOOLBAR_INSET}px, calc(64px + env(safe-area-inset-bottom, 0px)))`;
export const usesMobileToolbar = () => Platform?.isMobile === true;
