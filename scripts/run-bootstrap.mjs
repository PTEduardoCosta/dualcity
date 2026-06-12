import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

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

const dbUrl = process.env.SUPABASE_DB_URL;
if (!dbUrl) {
  console.error(
    "Missing SUPABASE_DB_URL in .env.local\n\n" +
      "Add your database connection string from:\n" +
      "Supabase Dashboard → Project Settings → Database → Connection string (URI)\n" +
      "Use the direct connection (port 5432) or session pooler.\n",
  );
  process.exit(1);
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
];
const sql = files
  .map((file) => {
    const path = resolve(root, "supabase", file);
    return `-- >>> ${file}\n${readFileSync(path, "utf8")}`;
  })
  .join("\n\n");

const client = new pg.Client({
  connectionString: dbUrl,
  ssl: { rejectUnauthorized: false },
});

try {
  await client.connect();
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
