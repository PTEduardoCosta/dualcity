import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const DEFAULT_NAME = "Cidadão Sem Nome";
const BROKEN_NAMES = ["CidadÃ£o Sem Nome", "Cidadao Sem Nome"];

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

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const { data: players, error: readError } = await admin
  .from("players")
  .select("id, display_name");

if (readError) {
  console.error(readError.message);
  process.exit(1);
}

const toFix =
  players?.filter((player) => BROKEN_NAMES.includes(player.display_name)) ?? [];

for (const player of toFix) {
  const { error } = await admin
    .from("players")
    .update({ display_name: DEFAULT_NAME })
    .eq("id", player.id);

  if (error) {
    console.error(`Failed ${player.id}:`, error.message);
    process.exit(1);
  }

  console.log(`Fixed player: ${player.display_name} -> ${DEFAULT_NAME}`);
}

if (!toFix.length) {
  console.log("No broken player names found.");
}

const dbUrl = process.env.SUPABASE_DB_URL;

if (dbUrl) {
  const pg = await import("pg");
  const sql = readFileSync(resolve(root, "supabase", "onboarding.sql"), "utf8");
  const client = new pg.Client({
    connectionString: dbUrl,
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();
  await client.query(sql);
  await client.end();
  console.log("Updated handle_new_user trigger in database.");
} else {
  console.log(
    "Trigger not updated automatically. Re-run supabase/onboarding.sql in Supabase SQL Editor.",
  );
}
