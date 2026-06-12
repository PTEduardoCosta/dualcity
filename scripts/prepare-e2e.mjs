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

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.TEST_CHARACTER_EMAIL ?? "teste.personagem@example.com";
const password = process.env.TEST_CHARACTER_PASSWORD ?? "TestePersonagem2026!";

if (!url || !serviceKey) {
  console.error("Missing Supabase env vars in .env.local");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const ensureUser = async () => {
  const { data: list } = await admin.auth.admin.listUsers({ perPage: 200 });
  const existing = list?.users.find((user) => user.email === email);

  if (existing) {
    return existing.id;
  }

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (error) {
    throw new Error(`Create user failed: ${error.message}`);
  }

  return data.user.id;
};

const userId = await ensureUser();
const nowIso = new Date().toISOString();

const { data: schemaCheck, error: schemaError } = await admin
  .from("players")
  .select("rest_locked_until, rest_cooldown_until, wealth, addiction")
  .limit(1);

if (schemaError?.message?.includes("rest_locked_until")) {
  console.error(
    "Missing rest columns. Run supabase/player-rest.sql or npm run db:player-rest first.",
  );
  process.exit(1);
}

void schemaCheck;

const playerPayload = {
  display_name: process.env.TEST_CHARACTER_NAME ?? "Sofia Teste",
  nationality: "Portugal",
  archetype: "chameleon",
  intelligence: 4,
  strength: 3,
  charisma: 3,
  city_id: "6b8a1e7d-0320-4d2e-94e4-9e62b1af650a",
  is_initialized: true,
  energy: 100,
  pressure: 0,
  wealth: 500,
  addiction: 0,
  rest_locked_until: null,
  rest_cooldown_until: null,
  energy_updated_at: nowIso,
  pressure_updated_at: nowIso,
};

const { data: existing } = await admin
  .from("players")
  .select("id")
  .eq("auth_user_id", userId)
  .maybeSingle();

if (existing) {
  await admin.from("action_logs").delete().eq("player_id", existing.id);

  const { error } = await admin
    .from("players")
    .update(playerPayload)
    .eq("auth_user_id", userId);

  if (error) {
    throw new Error(`Reset player failed: ${error.message}`);
  }
} else {
  const { error } = await admin
    .from("players")
    .insert({ auth_user_id: userId, ...playerPayload });

  if (error) {
    throw new Error(`Create player failed: ${error.message}`);
  }
}

console.log(
  JSON.stringify(
    {
      ready: true,
      email,
      password,
      character: playerPayload.display_name,
    },
    null,
    2,
  ),
);
