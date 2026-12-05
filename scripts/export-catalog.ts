import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { elpisCatalogSchema } from "../lib/a2ui/catalog-schema";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const target = resolve(root, "server/catalogs/elpis.catalog.json");
const document = elpisCatalogSchema.toJson();
const text = `${JSON.stringify(document, null, 2)}\n`;

if (process.argv.includes("--check")) {
  if (!existsSync(target)) {
    console.error(`Missing ${target}. Run: npm run catalog:export`);
    process.exit(1);
  }
  const current = readFileSync(target, "utf8");
  if (current !== text) {
    console.error("server/catalogs/elpis.catalog.json is out of date.");
    console.error("Run: npm run catalog:export");
    process.exit(1);
  }
  console.log("A2UI catalog is in sync.");
  process.exit(0);
}

mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, text, "utf8");
console.log(`Wrote ${target}`);
