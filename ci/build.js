import esbuild from "esbuild";

esbuild.build({
    entryPoints: ["src/index.ts"],
    bundle: true,
    minify: true,
    format: "iife", // Immediately Invoked Function Expression
    outfile: "cdn/poptw.min.js",
}).then(() => {
    console.log("✅ Build complete! Minified script saved to cdn/poptw.min.js");
}).catch(() => process.exit(1));