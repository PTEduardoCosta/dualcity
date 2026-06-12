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

const files = [
  "schema.sql",
  "onboarding.sql",
  "seeds.sql",
  "seasons.sql",
  "seasons-seeds.sql",
  "governance.sql",
  "governance-seeds.sql",
  "elections.sql",
  "economy.sql",
  "economy-seeds.sql",
];
const sql = files
  .map((file) => {
    const path = resolve(root, "supabase", file);
    return `-- >>> ${file}\n${readFileSync(path, "utf8")}`;
  })
  .join("\n\n");

let client;
try {
  client = await createPgClient();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

try {
  console.log("Connected. Running schema.sql → onboarding.sql → seeds.sql ...");
  await client.query(sql);
  const { rows } = await client.query(
    "select " +
      "(select count(*)::int from public.cities) as cities, " +
      "(select count(*)::int from public.action_types) as action_types, " +
      "(select count(*)::int from public.events) as events",
  );
  console.log("Done.", rows[0]);
} catch (error) {
  console.error("Bootstrap failed:", error.message);
  process.exit(1);
} finally {
  await client.end();
}
