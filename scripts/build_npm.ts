import { build, emptyDir } from "@deno/dnt";

const denoJson = JSON.parse(Deno.readTextFileSync("deno.json"));

await emptyDir("./npm");

await build({
  entryPoints: ["./mod.ts"],
  outDir: "./npm",
  shims: {},
  test: false,
  typeCheck: "both",
  package: {
    name: denoJson.name,
    version: denoJson.version,
    description:
      "Type-safe money and currency handling for TypeScript. Integer minor-unit arithmetic, ISO 4217 currencies, explicit rounding.",
    license: "MIT",
    repository: {
      type: "git",
      url: "git+https://github.com/oleiade/colbert.git",
    },
    bugs: { url: "https://github.com/oleiade/colbert/issues" },
    keywords: ["money", "currency", "finance", "iso4217", "typescript", "deno"],
    sideEffects: false,
    engines: { node: ">=18" },
  },
  postBuild() {
    Deno.copyFileSync("LICENSE", "npm/LICENSE");
    Deno.copyFileSync("README.md", "npm/README.md");
  },
});
