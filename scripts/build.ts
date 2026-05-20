const result = await Bun.build({
  entrypoints: [new URL("../src/client/main.ts", import.meta.url).pathname],
  outdir: new URL("../public/assets", import.meta.url).pathname,
  target: "browser",
  sourcemap: "external"
});

if (!result.success) {
  for (const log of result.logs) {
    console.error(log);
  }
  process.exit(1);
}

console.log("Built public/assets/main.js");
