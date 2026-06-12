import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createPgClient } from "./pg-config.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = resolve(root, ".env.local");

if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    if (!process.env[key]) process.env[key] = value;
  }
}

const files = ["governance.sql", "governance-seeds.sql"];
const sql = files
  .map((file) => readFileSync(resolve(root, "supabase", file), "utf8"))
  .join("\n\n");

let client;
try {
  client = await createPgClient();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

try {
  await client.query(sql);
  console.log("Governance schema and seeds applied.");
} catch (error) {
  console.error("Governance migration failed:", error.message);
  process.exit(1);
} finally {
  await client.end();
}
