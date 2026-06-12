import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "supabase");
const files = ["schema.sql", "onboarding.sql", "seeds.sql"];

const parts = [
  "-- Duality bootstrap: schema + onboarding + seeds",
  "-- Generated with: npm run db:bootstrap-file",
  "",
];

for (const file of files) {
  parts.push(`-- ========== ${file} ==========`);
  parts.push(readFileSync(resolve(root, file), "utf8").trim());
  parts.push("");
}

writeFileSync(resolve(root, "bootstrap.sql"), `${parts.join("\n")}\n`, "utf8");
console.log("Wrote supabase/bootstrap.sql");
