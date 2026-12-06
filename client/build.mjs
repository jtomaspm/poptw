import { copyFile, mkdir } from "node:fs/promises";
import { build } from "esbuild";

await mkdir("dist/chrome", { recursive: true });
await Promise.all([
  build({
    entryPoints: ["chrome/background.js", "chrome/panel.js", "chrome/options.js", "chrome/popup.js"],
    outdir: "dist/chrome",
    bundle: true,
    format: "iife",
    target: "chrome120"
  }),
  copyFile("chrome/manifest.template.json", "dist/chrome/manifest.json"),
  ...["options.html", "panel.css", "popup.html", "popup.css"].map(file =>
    copyFile(`chrome/${file}`, `dist/chrome/${file}`))
]);
