import {
  BOT_EMAIL_DOMAIN,
  BOT_PASSWORD,
  LISBOA_CITY_ID,
} from "./env.mjs";

const ARCHETYPES = ["monster", "sub_monster", "dual", "chameleon"];
const ALIGNMENTS = ["law", "underworld", "neutral"];

const attributeSets = [
  { intelligence: 7, strength: 2, charisma: 1 },
  { intelligence: 2, strength: 7, charisma: 1 },
  { intelligence: 3, strength: 2, charisma: 5 },
  { intelligence: 4, strength: 3, charisma: 3 },
  { intelligence: 1, strength: 4, charisma: 5 },
];

export const buildBotProfile = (index) => {
  const num = String(index).padStart(3, "0");
  const attrs = attributeSets[index % attributeSets.length];
  const alignment = ALIGNMENTS[index % ALIGNMENTS.length];

  return {
    email: `bot${num}@${BOT_EMAIL_DOMAIN}`,
    password: BOT_PASSWORD,
    displayName: `Bot ${num}`,
    nationality: index % 2 === 0 ? "Portugal" : "Espanha",
    archetype: ARCHETYPES[index % ARCHETYPES.length],
    alignment,
    ...attrs,
  };
};

export async function loadAuthUserCache(admin) {
  const cache = new Map();
  let page = 1;

  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);

    for (const user of data?.users ?? []) {
      if (user.email) cache.set(user.email, user.id);
    }

    if ((data?.users?.length ?? 0) < 1000) break;
    page += 1;
  }

  return cache;
}

export async function ensureBotUser(admin, profile, userCache = null) {
  const cached = userCache?.get(profile.email);
  if (cached) return cached;

  const { data, error } = await admin.auth.admin.createUser({
    email: profile.email,
    password: profile.password,
    email_confirm: true,
  });

  if (error) {
    throw new Error(`Create bot user failed (${profile.email}): ${error.message}`);
  }

  userCache?.set(profile.email, data.user.id);
  return data.user.id;
}

export async function upsertBotPlayer(admin, authUserId, profile, cityId) {
  const nowIso = new Date().toISOString();

  const { data: existing } = await admin
    .from("players")
    .select("id")
    .eq("auth_user_id", authUserId)
    .maybeSingle();

  const payload = {
    display_name: profile.displayName,
    nationality: profile.nationality,
    archetype: profile.archetype,
    intelligence: profile.intelligence,
    strength: profile.strength,
    charisma: profile.charisma,
    city_id: cityId,
    is_initialized: true,
    energy: 100,
    pressure: Math.min(20, profile.strength),
    wealth: 500 + profile.charisma * 25,
    addiction: 0,
    legal_reputation: profile.alignment === "law" ? 50 : 10,
    criminal_reputation: profile.alignment === "underworld" ? 50 : 10,
    energy_updated_at: nowIso,
    pressure_updated_at: nowIso,
    rest_locked_until: null,
    rest_cooldown_until: null,
  };

  if (existing) {
    const { data, error } = await admin
      .from("players")
      .update(payload)
      .eq("id", existing.id)
      .select("id, display_name, alignment:archetype")
      .single();

    if (error) throw new Error(error.message);
    return { ...data, botAlignment: profile.alignment };
  }

  const { data, error } = await admin
    .from("players")
    .insert({ auth_user_id: authUserId, ...payload })
    .select("id, display_name")
    .single();

  if (error) throw new Error(error.message);
  return { ...data, botAlignment: profile.alignment };
}

export async function assignBotCluster(admin, playerId, cityId) {
  const { data: clusters } = await admin
    .from("cluster_overview")
    .select("id, player_count, created_at")
    .eq("city_id", cityId)
    .in("status", ["forming", "active"])
    .order("player_count", { ascending: true })
    .order("created_at", { ascending: true });

  let clusterId =
    (clusters ?? []).find((cluster) => (cluster.player_count ?? 0) < 8)?.id ??
    null;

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

  if (!clusterId) return null;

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

  return clusterId;
}

export async function matureClustersForSimulation(admin, cityId, ageDays = 4) {
  const matureAt = new Date(Date.now() - ageDays * 86_400_000).toISOString();

  const { data: clusters } = await admin
    .from("cluster_overview")
    .select("id, player_count")
    .eq("city_id", cityId)
    .in("status", ["forming", "active"]);

  const matureIds = (clusters ?? [])
    .filter((cluster) => (cluster.player_count ?? 0) >= 5)
    .map((cluster) => cluster.id);

  if (matureIds.length === 0) return 0;

  const { error } = await admin
    .from("clusters")
    .update({ created_at: matureAt })
    .in("id", matureIds);

  if (error) throw new Error(error.message);
  return matureIds.length;
}

export async function seedBots(
  admin,
  { count = 15, cityId = LISBOA_CITY_ID, mature = true, onProgress = null } = {},
) {
  const bots = [];
  const userCache = await loadAuthUserCache(admin);
  const startedAt = Date.now();

  for (let i = 1; i <= count; i += 1) {
    const profile = buildBotProfile(i);
    const authUserId = await ensureBotUser(admin, profile, userCache);
    const player = await upsertBotPlayer(admin, authUserId, profile, cityId);
    const clusterId = await assignBotCluster(admin, player.id, cityId);

    bots.push({
      id: player.id,
      name: profile.displayName,
      email: profile.email,
      alignment: profile.alignment,
      clusterId,
    });

    if (count >= 50 && i % 50 === 0) {
      const elapsed = ((Date.now() - startedAt) / 1000).toFixed(0);
      console.log(`  … ${i}/${count} bots (${elapsed}s)`);
    }

    onProgress?.(i, count);
  }

  let matured = 0;
  if (mature) {
    matured = await matureClustersForSimulation(admin, cityId);
  }

  return { bots, matured };
}

export async function listSimBots(admin, cityId = LISBOA_CITY_ID) {
  const { data: players } = await admin
    .from("players")
    .select(
      "id, display_name, archetype, intelligence, strength, charisma, energy, pressure, wealth, legal_reputation, criminal_reputation, cluster_id, junta_id",
    )
    .eq("city_id", cityId)
    .eq("is_initialized", true)
    .like("display_name", "Bot %")
    .order("display_name", { ascending: true });

  return players ?? [];
}

export async function resetSimulationGovernance(admin, cityId) {
  const { data: juntas } = await admin
    .from("juntas")
    .select("id")
    .eq("city_id", cityId);

  const juntaIds = (juntas ?? []).map((junta) => junta.id);

  if (juntaIds.length) {
    const { data: elections } = await admin
      .from("elections")
      .select("id")
      .in("scope_id", juntaIds);

    const electionIds = (elections ?? []).map((election) => election.id);

    if (electionIds.length) {
      await admin.from("election_ballots").delete().in("election_id", electionIds);
      await admin.from("election_investments").delete().in("election_id", electionIds);
      await admin.from("election_candidates").delete().in("election_id", electionIds);
      await admin.from("elections").delete().in("id", electionIds);
    }

    await admin.from("juntas").delete().in("id", juntaIds);
  }

  await admin
    .from("clusters")
    .update({ status: "active", merged_into_junta_id: null })
    .eq("city_id", cityId);

  await admin
    .from("players")
    .update({ junta_id: null })
    .eq("city_id", cityId);

  await admin
    .from("city_unlock_events")
    .delete()
    .eq("city_id", cityId)
    .in("trigger_code", ["T04_junta_formed", "T05_offices_l2_open"]);

  return { juntasCleared: juntaIds.length };
}

export async function cleanupSimBots(admin, cityId = LISBOA_CITY_ID) {
  const { data: bots } = await admin
    .from("players")
    .select("id, auth_user_id, display_name")
    .like("display_name", "Bot %");

  if (!bots?.length) {
    return { players: 0, users: 0 };
  }

  const playerIds = bots.map((bot) => bot.id);

  await admin.from("action_logs").delete().in("player_id", playerIds);
  await admin.from("player_businesses").delete().in("player_id", playerIds);
  await admin.from("election_ballots").delete().in("player_id", playerIds);
  await admin.from("election_investments").delete().in("player_id", playerIds);
  await admin.from("election_candidates").delete().in("player_id", playerIds);
  await admin.from("player_influence").delete().in("player_id", playerIds);
  await admin.from("players").delete().in("id", playerIds);

  const { data: users } = await admin.auth.admin.listUsers({ perPage: 500 });
  let deletedUsers = 0;

  for (const user of users?.users ?? []) {
    if (user.email?.endsWith(`@${BOT_EMAIL_DOMAIN}`)) {
      await admin.auth.admin.deleteUser(user.id);
      deletedUsers += 1;
    }
  }

  return { players: bots.length, users: deletedUsers };
}
