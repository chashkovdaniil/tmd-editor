declare module "sql.js/dist/sql-wasm-browser.js" {
  export { default } from "sql.js";
}

declare module "*.wasm" {
  const base64: string;
  export default base64;
}
