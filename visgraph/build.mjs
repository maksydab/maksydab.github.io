
import { build } from "esbuild";

await build({
    entryPoints: ["browser.ts"],
    outfile: "dist/visgraph.min.js",
    bundle: true,
    minify: true,
    format: "iife",
    target: ["es2017"]
});

await build({
    entryPoints: ["index.ts"],
    outfile: "dist/visgraph.esm.js",
    bundle: true,
    minify: true,
    format: "esm",
    target: ["es2017"]
});

console.log("[build complete]");
