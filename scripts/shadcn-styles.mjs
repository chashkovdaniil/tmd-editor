import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import tailwindcss from "tailwindcss";

export async function buildMainStyles() {
  const input = new URL("../src/styles/main-shadcn.css", import.meta.url);
  const css = await readFile(input, "utf8");
  const config = fileURLToPath(new URL("../tailwind.config.cjs", import.meta.url));
  return (await postcss([tailwindcss(config)]).process(css, { from: fileURLToPath(input) })).css;
}
