import { copyFile, readFile } from "node:fs/promises";
import { build } from "esbuild";
import { buildMainStyles } from "./shadcn-styles.mjs";

const notices = await Promise.all([
  ["sql.js", "../node_modules/sql.js/LICENSE"],
  ["shadcn/ui", "../src/components/shadcn/LICENSE.md"],
  ["Radix Primitives", "../node_modules/@radix-ui/react-slot/LICENSE"],
  ["Lucide", "../node_modules/lucide-react/LICENSE"],
  ["class-variance-authority", "../node_modules/class-variance-authority/LICENSE"],
  ["clsx", "../node_modules/clsx/license"],
  ["tailwind-merge", "../node_modules/tailwind-merge/LICENSE.md"],
].map(async ([name, path]) => name + " license\n" + (await readFile(new URL(path, import.meta.url), "utf8")).trim()));

await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  outfile: "dist/main.js",
  platform: "node",
  external: ["obsidian"],
  loader: { ".wasm": "base64", ".sql": "text" },
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    __TMD_SHADCN_CSS__: JSON.stringify(await buildMainStyles()),
  },
  banner: { js: `/*! ${notices.join("\n\n")}\n*/` },
});
await copyFile("manifest.json", "dist/manifest.json");
