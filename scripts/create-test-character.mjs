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

const character = {
  displayName: process.env.TEST_CHARACTER_NAME ?? "Sofia Teste",
  nationality: "Portugal",
  intelligence: 4,
  strength: 3,
  charisma: 3,
  cityId: "6b8a1e7d-0320-4d2e-94e4-9e62b1af650a",
  archetype: "chameleon",
};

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

let { data: player } = await admin
  .from("players")
  .select("id")
  .eq("auth_user_id", userId)
  .maybeSingle();

if (!player) {
  const { data: created, error: createPlayerError } = await admin
    .from("players")
    .insert({
      auth_user_id: userId,
      display_name: character.displayName,
      nationality: character.nationality,
      archetype: character.archetype,
      intelligence: character.intelligence,
      strength: character.strength,
      charisma: character.charisma,
      city_id: character.cityId,
      is_initialized: true,
      energy: 100,
      pressure: 0,
      wealth: 500,
      addiction: 0,
      energy_updated_at: nowIso,
      pressure_updated_at: nowIso,
    })
    .select("id")
    .single();

  if (createPlayerError) {
    throw new Error(`Create player failed: ${createPlayerError.message}`);
  }

  player = created;
} else {
  const { error: updateError } = await admin
    .from("players")
    .update({
      display_name: character.displayName,
      nationality: character.nationality,
      archetype: character.archetype,
      intelligence: character.intelligence,
      strength: character.strength,
      charisma: character.charisma,
      city_id: character.cityId,
      is_initialized: true,
      energy: 100,
      pressure: 0,
      wealth: 500,
      addiction: 0,
      energy_updated_at: nowIso,
      pressure_updated_at: nowIso,
    })
    .eq("auth_user_id", userId);

  if (updateError) {
    throw new Error(`Update player failed: ${updateError.message}`);
  }
}

async function assignCluster(playerId, cityId) {
  const { data: clusters } = await admin
    .from("cluster_overview")
    .select("id, player_count, created_at")
    .eq("city_id", cityId)
    .in("status", ["forming", "active"])
    .order("player_count", { ascending: true })
    .order("created_at", { ascending: true });

  let clusterId =
    (clusters ?? []).find((cluster) => (cluster.player_count ?? 0) < 8)?.id ?? null;

  if (!clusterId) {
    const nextNum = (clusters?.length ?? 0) + 1;
    const { data: created } = await admin
      .from("clusters")
      .insert({
        city_id: cityId,
        code: `bairro_${nextNum}`,
        name: `Bairro ${nextNum}`,
        status: "forming",
      })
      .select("id")
      .single();
    clusterId = created?.id ?? null;
  }

  if (!clusterId) return;

  await admin.from("players").update({ cluster_id: clusterId }).eq("id", playerId);

  const { count } = await admin
    .from("players")
    .select("id", { count: "exact", head: true })
    .eq("cluster_id", clusterId)
    .eq("is_initialized", true);

  await admin
    .from("clusters")
    .update({
      active_players: count ?? 0,
      status: (count ?? 0) >= 3 ? "active" : "forming",
    })
    .eq("id", clusterId);
}

await assignCluster(player.id, character.cityId);

const { data: profile, error: profileError } = await admin
  .from("players")
  .select(
    "display_name, nationality, archetype, intelligence, strength, charisma, is_initialized, cities(name, level)",
  )
  .eq("auth_user_id", userId)
  .single();

if (profileError) {
  throw new Error(profileError.message);
}

console.log(
  JSON.stringify(
    {
      email,
      password,
      loginUrl: "http://localhost:3000/auth",
      character: profile,
    },
    null,
    2,
  ),
);
