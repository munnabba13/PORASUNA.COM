import { register } from "node:module";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import path from "node:path";

const hooksCode = `
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const srcRoot = ${JSON.stringify(path.resolve(process.cwd(), "src"))};

export async function resolve(specifier, context, nextResolve) {
  let candidate = specifier;
  if (specifier.startsWith("@/")) {
    const rel = specifier.slice(2);
    const base = path.join(srcRoot, rel);
    for (const ext of [".ts", ".tsx", ".js", ".mjs", "/index.ts", "/index.tsx"]) {
      if (fs.existsSync(base + ext)) {
        return nextResolve(pathToFileURL(base + ext).href, context);
      }
    }
    candidate = pathToFileURL(base).href;
  }
  return nextResolve(candidate, context);
}
`;

register("data:text/javascript," + encodeURIComponent(hooksCode), pathToFileURL("./"));
