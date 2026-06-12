import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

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

const cities = [
  {
    id: "6b8a1e7d-0320-4d2e-94e4-9e62b1af650a",
    name: "Lisboa — Cidade Piloto",
  },
  {
    id: "f3b64a26-5e44-4b28-9f1f-3164a83428d7",
    name: "Porto — Linha Costeira",
  },
  {
    id: "3c4f2ea1-90c1-4c0d-bfcb-0d34b5c9a9a2",
    name: "Madrid — Centro Ibérico",
  },
];

for (const city of cities) {
  const { error } = await admin
    .from("cities")
    .update({ name: city.name })
    .eq("id", city.id);

  if (error) {
    console.error(`Failed ${city.id}:`, error.message);
    process.exit(1);
  }

  console.log(`Fixed: ${city.name}`);
}

const { data, error: readError } = await admin
  .from("cities")
  .select("id,name")
  .order("name");

if (readError) {
  console.error(readError.message);
  process.exit(1);
}

console.log(JSON.stringify(data, null, 2));
