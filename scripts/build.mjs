import { copyFile, readFile } from "node:fs/promises";
import { build } from "esbuild";

const license = await readFile(new URL("../node_modules/sql.js/LICENSE", import.meta.url), "utf8");

await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  outfile: "dist/main.js",
  platform: "node",
  external: ["obsidian"],
  loader: { ".wasm": "base64", ".sql": "text" },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  banner: { js: `/*! sql.js license\n${license.trim()}\n*/` },
});
await copyFile("manifest.json", "dist/manifest.json");
