const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const round2 = (value) => Math.round(value * 100) / 100;

const CLUSTER_MIN_AGE_DAYS = 3;
const CITY_LEVEL_2_THRESHOLD = 12;
const MS_PER_DAY = 86_400_000;

const isClusterMature = (cluster, now = new Date()) => {
  const players = cluster.player_count ?? cluster.active_players ?? 0;
  if (players < 5) return false;
  const ageMs = now.getTime() - new Date(cluster.created_at).getTime();
  return ageMs >= CLUSTER_MIN_AGE_DAYS * MS_PER_DAY;
};

const resolveCityLevel = (activePlayers) => {
  if (activePlayers >= 500) return 6;
  if (activePlayers >= 200) return 5;
  if (activePlayers >= 80) return 4;
  if (activePlayers >= 30) return 3;
  if (activePlayers >= CITY_LEVEL_2_THRESHOLD) return 2;
  return 1;
};

const findMergePair = (clusters, now = new Date()) => {
  const mature = clusters.filter(
    (cluster) =>
      (cluster.status === "forming" || cluster.status === "active") &&
      isClusterMature(cluster, now),
  );

  if (mature.length < 2) return null;

  const sorted = [...mature].sort(
    (a, b) => (b.player_count ?? 0) - (a.player_count ?? 0),
  );

  return { clusterA: sorted[0], clusterB: sorted[1] };
};

export async function evaluateCityGovernance(admin, cityId) {
  const { count: playerCount } = await admin
    .from("players")
    .select("id", { count: "exact", head: true })
    .eq("city_id", cityId)
    .eq("is_initialized", true);

  const { data: clusters } = await admin
    .from("cluster_overview")
    .select(
      "id, city_id, code, name, status, active_players, merged_into_junta_id, created_at, player_count",
    )
    .eq("city_id", cityId);

  for (const cluster of clusters ?? []) {
    await admin
      .from("clusters")
      .update({
        active_players: cluster.player_count,
        status: cluster.player_count >= 3 ? "active" : "forming",
      })
      .eq("id", cluster.id);
  }

  const { data: unlockEvents } = await admin
    .from("city_unlock_events")
    .select("trigger_code")
    .eq("city_id", cityId);

  const existing = new Set((unlockEvents ?? []).map((event) => event.trigger_code));
  const applied = [];
  const cityLevel = resolveCityLevel(playerCount ?? 0);
  const mergePair = findMergePair(clusters ?? []);

  const record = async (code, metadata) => {
    await admin.from("city_unlock_events").upsert(
      { city_id: cityId, trigger_code: code, metadata },
      { onConflict: "city_id,trigger_code" },
    );
    applied.push(code);
  };

  if ((playerCount ?? 0) >= 1 && !existing.has("T01_cluster_assign")) {
    await record("T01_cluster_assign", { city_level: cityLevel });
  }

  const matureCount = (clusters ?? []).filter((cluster) =>
    isClusterMature(cluster),
  ).length;

  if (matureCount >= 1 && !existing.has("T02_cluster_mature")) {
    await record("T02_cluster_mature", { mature_clusters: matureCount });
  }

  if (cityLevel >= 2 && !existing.has("T03_city_level_2")) {
    await record("T03_city_level_2", { city_level: cityLevel });
  }

  if (mergePair && cityLevel >= 2 && !existing.has("T04_junta_formed")) {
    const formed = await formJuntaFromClusters(admin, cityId, mergePair);
    if (formed) {
      await record("T04_junta_formed", {
        junta_id: formed.id,
        cluster_ids: [mergePair.clusterA.id, mergePair.clusterB.id],
      });

      if (!existing.has("T05_offices_l2_open")) {
        await openJuntaElection(admin, cityId, formed.id);
        await record("T05_offices_l2_open", {
          junta_id: formed.id,
          office_type_code: "presidente_junta",
        });
      }
    }
  }

  let extraJuntas = 0;
  while (cityLevel >= 2 && extraJuntas < 100) {
    const { data: freshClusters } = await admin
      .from("cluster_overview")
      .select(
        "id, city_id, code, name, status, active_players, merged_into_junta_id, created_at, player_count",
      )
      .eq("city_id", cityId);

    const nextPair = findMergePair(freshClusters ?? []);
    if (!nextPair) break;

    const formed = await formJuntaFromClusters(admin, cityId, nextPair);
    if (!formed) break;

    extraJuntas += 1;
    await openJuntaElection(admin, cityId, formed.id);
  }

  await admin.from("cities").update({ level: cityLevel }).eq("id", cityId);

  await syncJuntaMembership(admin, cityId);
  await syncCityAggregates(admin, cityId);

  return {
    applied,
    cityLevel,
    playerCount: playerCount ?? 0,
    mergePair: Boolean(mergePair),
    extraJuntas,
  };
}

async function formJuntaFromClusters(admin, cityId, mergePair) {
  const code = `junta_${mergePair.clusterA.code}_${mergePair.clusterB.code}`.slice(0, 60);
  const name = `Junta ${mergePair.clusterA.name} + ${mergePair.clusterB.name}`;

  const { data: junta } = await admin
    .from("juntas")
    .insert({ city_id: cityId, code, name, status: "forming" })
    .select("id")
    .single();

  if (!junta) return null;

  const totalPlayers =
    (mergePair.clusterA.player_count ?? 0) + (mergePair.clusterB.player_count ?? 0);

  await admin
    .from("clusters")
    .update({ status: "merged", merged_into_junta_id: junta.id })
    .in("id", [mergePair.clusterA.id, mergePair.clusterB.id]);

  await admin
    .from("players")
    .update({ junta_id: junta.id })
    .in("cluster_id", [mergePair.clusterA.id, mergePair.clusterB.id]);

  await admin
    .from("juntas")
    .update({ status: "active", active_players: totalPlayers })
    .eq("id", junta.id);

  return junta;
}

async function openJuntaElection(admin, cityId, juntaId) {
  const { data: existingElection } = await admin
    .from("elections")
    .select("id")
    .eq("scope_type", "junta")
    .eq("scope_id", juntaId)
    .eq("status", "open")
    .maybeSingle();

  if (existingElection) return existingElection.id;

  const { data: election } = await admin
    .from("elections")
    .insert({
      office_type_code: "presidente_junta",
      scope_type: "junta",
      scope_id: juntaId,
      city_id: cityId,
    })
    .select("id")
    .single();

  if (!election) return null;

  const { data: members } = await admin
    .from("players")
    .select("id, display_name")
    .eq("junta_id", juntaId)
    .eq("is_initialized", true);

  if (members?.length) {
    await admin.from("election_candidates").insert(
      members.map((member) => ({
        election_id: election.id,
        player_id: member.id,
        display_name: member.display_name,
        is_outsider: true,
      })),
    );
  }

  return election.id;
}

export async function syncCityAggregates(admin, cityId) {
  const { data: players } = await admin
    .from("players")
    .select("wealth, legal_reputation, criminal_reputation")
    .eq("city_id", cityId)
    .eq("is_initialized", true);

  const rows = players ?? [];
  const count = rows.length;
  if (count === 0) return null;

  const avg = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const avgLegal = avg(rows.map((row) => Number(row.legal_reputation)));
  const avgCrime = avg(rows.map((row) => Number(row.criminal_reputation)));
  const avgWealth = avg(rows.map((row) => Number(row.wealth)));
  const totalLegal = rows.reduce((sum, row) => sum + Number(row.legal_reputation), 0);
  const totalCrime = rows.reduce((sum, row) => sum + Number(row.criminal_reputation), 0);

  const repSum = totalLegal + totalCrime;
  const morality =
    repSum > 0
      ? clamp(50 + ((totalLegal - totalCrime) / repSum) * 50, 0, 100)
      : 50;
  const economyIndex = round2(avgWealth * count * 0.15);

  await admin
    .from("cities")
    .update({
      population_active: count,
      morality: round2(morality),
      economy_index: economyIndex,
    })
    .eq("id", cityId);

  return {
    population: count,
    morality: round2(morality),
    economyIndex,
    avgLegal: Math.round(avgLegal),
    avgCrime: Math.round(avgCrime),
    repRatio: avgLegal > 0 ? round2(avgCrime / avgLegal) : null,
  };
}

export async function syncJuntaMembership(admin, cityId) {
  const { data: mergedClusters } = await admin
    .from("clusters")
    .select("id, merged_into_junta_id")
    .eq("city_id", cityId)
    .eq("status", "merged")
    .not("merged_into_junta_id", "is", null);

  let synced = 0;

  for (const cluster of mergedClusters ?? []) {
    const { data: updated } = await admin
      .from("players")
      .update({ junta_id: cluster.merged_into_junta_id })
      .eq("cluster_id", cluster.id)
      .eq("city_id", cityId)
      .select("id");

    synced += updated?.length ?? 0;
  }

  const { data: openElections } = await admin
    .from("elections")
    .select("id, scope_id")
    .eq("city_id", cityId)
    .eq("scope_type", "junta")
    .eq("status", "open");

  for (const election of openElections ?? []) {
    const { data: members } = await admin
      .from("players")
      .select("id, display_name")
      .eq("junta_id", election.scope_id)
      .eq("is_initialized", true);

    const { data: existingCandidates } = await admin
      .from("election_candidates")
      .select("player_id")
      .eq("election_id", election.id);

    const known = new Set((existingCandidates ?? []).map((row) => row.player_id));
    const missing = (members ?? []).filter((member) => !known.has(member.id));

    if (missing.length) {
      await admin.from("election_candidates").insert(
        missing.map((member) => ({
          election_id: election.id,
          player_id: member.id,
          display_name: member.display_name,
          is_outsider: true,
        })),
      );
    }
  }

  return synced;
}

export async function fastForwardMissions(admin, cityId, minutes = 60) {
  const cutoff = new Date(Date.now() - minutes * 60_000).toISOString();

  const { data: logs } = await admin
    .from("action_logs")
    .select("id")
    .eq("city_id", cityId)
    .eq("status", "running");

  if (!logs?.length) return 0;

  const ids = logs.map((log) => log.id);
  await admin
    .from("action_logs")
    .update({ executed_at: cutoff })
    .in("id", ids);

  return ids.length;
}

export async function fastForwardBusinessIncome(admin, cityId, hours = 2) {
  const cutoff = new Date(Date.now() - hours * 3_600_000).toISOString();

  const { data: businesses } = await admin
    .from("player_businesses")
    .select("id")
    .eq("city_id", cityId)
    .eq("status", "active");

  if (!businesses?.length) return 0;

  await admin
    .from("player_businesses")
    .update({ last_collected_at: cutoff })
    .in(
      "id",
      businesses.map((row) => row.id),
    );

  return businesses.length;
}

const computeSuccessChance = (action, player) => {
  const base = 0.62 - action.risk_level * 0.08;
  const bonus =
    action.alignment === "law"
      ? player.intelligence * 0.025
      : action.alignment === "underworld"
        ? player.strength * 0.025
        : player.charisma * 0.02;
  return clamp(base + bonus, 0.12, 0.92);
};

export async function rechargeCityBots(admin, cityId, botIds = null) {
  const nowIso = new Date().toISOString();
  let query = admin
    .from("players")
    .update({
      energy: 100,
      pressure: 10,
      energy_updated_at: nowIso,
      pressure_updated_at: nowIso,
    })
    .eq("city_id", cityId)
    .eq("is_initialized", true);

  if (botIds?.length) {
    query = query.in("id", botIds);
  }

  const { data } = await query.select("id");
  return data?.length ?? 0;
}

export async function loadMissionCatalog(admin) {
  const { data } = await admin
    .from("action_types")
    .select(
      "id, code, alignment, risk_level, energy_cost, pressure_delta, legal_rep_delta, criminal_rep_delta, duration_minutes",
    )
    .order("alignment", { ascending: true })
    .order("code", { ascending: true });

  return data ?? [];
}

async function executeMission(admin, player, cityId, action) {
  const { data: running } = await admin
    .from("action_logs")
    .select("id")
    .eq("player_id", player.id)
    .eq("status", "running")
    .maybeSingle();

  if (running) return { action: "mission_skip", reason: "busy", code: action.code };

  if (player.energy < action.energy_cost) {
    return { action: "mission_skip", reason: "no_energy", code: action.code };
  }

  const nowIso = new Date().toISOString();
  const { data: log } = await admin
    .from("action_logs")
    .insert({
      player_id: player.id,
      action_type_id: action.id,
      city_id: cityId,
      status: "running",
      executed_at: nowIso,
    })
    .select("id")
    .single();

  if (!log) return { action: "mission_fail", code: action.code };

  if (action.duration_minutes <= 0) {
    const success = Math.random() < computeSuccessChance(action, player);
    const reward = success
      ? round2(action.energy_cost * 12 + action.risk_level * 20)
      : 0;
    const energyAfter = clamp(player.energy - action.energy_cost, 0, 100);
    const pressureAfter = clamp(
      Number(player.pressure) + Number(action.pressure_delta),
      0,
      100,
    );

    await admin
      .from("action_logs")
      .update({
        status: success ? "success" : "failed",
        success,
        reward_credits: reward,
        energy_after: energyAfter,
        pressure_after: pressureAfter,
        completed_at: nowIso,
      })
      .eq("id", log.id);

    await admin
      .from("players")
      .update({
        energy: energyAfter,
        pressure: pressureAfter,
        wealth: round2(Number(player.wealth) + reward),
        legal_reputation: clamp(
          player.legal_reputation + action.legal_rep_delta,
          0,
          10000,
        ),
        criminal_reputation: clamp(
          player.criminal_reputation + action.criminal_rep_delta,
          0,
          10000,
        ),
        energy_updated_at: nowIso,
        pressure_updated_at: nowIso,
      })
      .eq("id", player.id);

    return { action: "mission_instant", success, reward, code: action.code };
  }

  return { action: "mission_started", code: action.code };
}

export async function botRunMission(admin, player, cityId, preferAlignment, actionCode = null) {
  if (actionCode) {
    const { data: action } = await admin
      .from("action_types")
      .select(
        "id, code, alignment, risk_level, energy_cost, pressure_delta, legal_rep_delta, criminal_rep_delta, duration_minutes",
      )
      .eq("code", actionCode)
      .maybeSingle();

    if (!action) return { action: "mission_skip", reason: "unknown_code" };
    return executeMission(admin, player, cityId, action);
  }

  const { data: running } = await admin
    .from("action_logs")
    .select("id")
    .eq("player_id", player.id)
    .eq("status", "running")
    .maybeSingle();

  if (running) return { action: "mission_skip", reason: "busy" };

  let query = admin
    .from("action_types")
    .select(
      "id, code, alignment, risk_level, energy_cost, pressure_delta, legal_rep_delta, criminal_rep_delta, duration_minutes",
    )
    .lte("energy_cost", player.energy);

  if (preferAlignment) {
    query = query.eq("alignment", preferAlignment);
  }

  const { data: actions } = await query.order("energy_cost", { ascending: true }).limit(5);

  const action = (actions ?? [])[Math.floor(Math.random() * (actions?.length ?? 0))];
  if (!action) return { action: "mission_skip", reason: "no_energy" };

  return executeMission(admin, player, cityId, action);
}

export async function sweepMissionCatalog(admin, bots, cityId, catalog, options = {}) {
  const { onProgress = null } = options;
  const results = [];
  let missionIndex = 0;

  const fetchPlayer = async (botId) => {
    const { data } = await admin
      .from("players")
      .select(
        "id, energy, pressure, wealth, legal_reputation, criminal_reputation, intelligence, strength, charisma, junta_id",
      )
      .eq("id", botId)
      .maybeSingle();
    return data;
  };

  const isBotFree = async (botId) => {
    const { data: running } = await admin
      .from("action_logs")
      .select("id")
      .eq("player_id", botId)
      .eq("status", "running")
      .maybeSingle();
    return !running;
  };

  const drainRunningMissions = async () => {
    const fast = await fastForwardMissions(admin, cityId, 120);
    const completed = await completeDueMissions(admin, cityId);
    return { fast, completed };
  };

  while (missionIndex < catalog.length) {
    let progress = false;

    for (const bot of bots) {
      if (missionIndex >= catalog.length) break;

      const free = await isBotFree(bot.id);
      if (!free) continue;

      let player = await fetchPlayer(bot.id);
      if (!player) continue;

      const mission = catalog[missionIndex];
      missionIndex += 1;
      progress = true;

      if (player.energy < mission.energy_cost) {
        await rechargeCityBots(admin, cityId, [player.id]);
        player = await fetchPlayer(bot.id);
        if (!player) continue;
      }

      const result = await executeMission(admin, player, cityId, mission);
      results.push({ bot: bot.name, mission: mission.code, ...result });
      onProgress?.(missionIndex, catalog.length);
    }

    if (!progress) {
      await drainRunningMissions();
    }
  }

  const drain = await drainRunningMissions();

  return { results, fastForwarded: drain.fast, completed: drain.completed };
}

export async function completeDueMissions(admin, cityId) {
  const { data: logs } = await admin
    .from("action_logs")
    .select(
      "id, player_id, executed_at, action_types(id, risk_level, energy_cost, pressure_delta, legal_rep_delta, criminal_rep_delta, duration_minutes, code)",
    )
    .eq("city_id", cityId)
    .eq("status", "running");

  let completed = 0;

  for (const row of logs ?? []) {
    const action = Array.isArray(row.action_types)
      ? row.action_types[0]
      : row.action_types;
    if (!action) continue;

    const dueAt =
      new Date(row.executed_at).getTime() +
      action.duration_minutes * 60_000;
    if (dueAt > Date.now()) continue;

    const { data: player } = await admin
      .from("players")
      .select(
        "id, energy, pressure, wealth, legal_reputation, criminal_reputation, intelligence, strength, charisma",
      )
      .eq("id", row.player_id)
      .maybeSingle();

    if (!player) continue;

    const success = Math.random() < computeSuccessChance(action, player);
    const reward = success
      ? round2(action.energy_cost * 12 + action.risk_level * 20)
      : 0;
    const energyAfter = clamp(player.energy - action.energy_cost, 0, 100);
    const pressureAfter = clamp(
      Number(player.pressure) + Number(action.pressure_delta),
      0,
      100,
    );
    const nowIso = new Date().toISOString();

    await admin
      .from("action_logs")
      .update({
        status: success ? "success" : "failed",
        success,
        reward_credits: reward,
        energy_after: energyAfter,
        pressure_after: pressureAfter,
        completed_at: nowIso,
      })
      .eq("id", row.id);

    await admin
      .from("players")
      .update({
        energy: energyAfter,
        pressure: pressureAfter,
        wealth: round2(Number(player.wealth) + reward),
        legal_reputation: clamp(
          player.legal_reputation + action.legal_rep_delta,
          0,
          10000,
        ),
        criminal_reputation: clamp(
          player.criminal_reputation + action.criminal_rep_delta,
          0,
          10000,
        ),
        energy_updated_at: nowIso,
        pressure_updated_at: nowIso,
      })
      .eq("id", player.id);

    completed += 1;
  }

  return completed;
}

export async function botBuyBusiness(admin, player, cityId, preferAlignment) {
  const { data: owned } = await admin
    .from("player_businesses")
    .select("id")
    .eq("player_id", player.id)
    .eq("status", "active")
    .maybeSingle();

  if (owned) return { action: "business_skip", reason: "owned" };

  const { data: city } = await admin
    .from("cities")
    .select("level")
    .eq("id", cityId)
    .maybeSingle();

  let query = admin
    .from("business_types")
    .select("id, code, name, setup_cost, alignment, min_city_level")
    .lte("setup_cost", player.wealth)
    .lte("min_city_level", city?.level ?? 1);

  if (preferAlignment) {
    query = query.eq("alignment", preferAlignment);
  }

  const { data: types } = await query.order("setup_cost", { ascending: true }).limit(3);
  const pick = (types ?? [])[0];
  if (!pick) return { action: "business_skip", reason: "cant_afford" };

  const nowIso = new Date().toISOString();
  await admin.from("player_businesses").insert({
    player_id: player.id,
    business_type_id: pick.id,
    city_id: cityId,
    acquired_at: nowIso,
    last_collected_at: nowIso,
    status: "active",
  });

  await admin
    .from("players")
    .update({ wealth: round2(Number(player.wealth) - pick.setup_cost) })
    .eq("id", player.id);

  return { action: "business_buy", code: pick.code, cost: pick.setup_cost };
}

export async function botCollectBusiness(admin, player, cityId) {
  const { data: owned } = await admin
    .from("player_businesses")
    .select(
      "id, last_collected_at, business_types(hourly_profit, risk_pct, alignment)",
    )
    .eq("player_id", player.id)
    .eq("status", "active")
    .maybeSingle();

  if (!owned) return { action: "collect_skip" };

  const type = Array.isArray(owned.business_types)
    ? owned.business_types[0]
    : owned.business_types;
  if (!type) return { action: "collect_skip" };

  const { data: city } = await admin
    .from("cities")
    .select("morality, economy_index")
    .eq("id", cityId)
    .maybeSingle();

  const hours =
    (Date.now() - new Date(owned.last_collected_at).getTime()) / 3_600_000;
  if (hours < 0.05) return { action: "collect_skip", reason: "too_soon" };

  const gross = type.hourly_profit * hours * 1.1;
  const tax = city?.morality < 40 ? 0.2 : 0.1;
  const pending = round2(gross * (1 - tax));

  if (type.risk_pct > 0 && Math.random() < type.risk_pct / 100) {
    await admin
      .from("player_businesses")
      .update({ status: "seized", last_collected_at: new Date().toISOString() })
      .eq("id", owned.id);
    return { action: "collect_seized", lost: pending };
  }

  await admin
    .from("players")
    .update({ wealth: round2(Number(player.wealth) + pending) })
    .eq("id", player.id);

  await admin
    .from("player_businesses")
    .update({ last_collected_at: new Date().toISOString() })
    .eq("id", owned.id);

  return { action: "collect_ok", amount: pending };
}

export async function botVoteElection(admin, player) {
  if (!player.junta_id) return { action: "vote_skip", reason: "no_junta" };

  const { data: election } = await admin
    .from("elections")
    .select("id")
    .eq("scope_type", "junta")
    .eq("scope_id", player.junta_id)
    .eq("status", "open")
    .maybeSingle();

  if (!election) return { action: "vote_skip", reason: "no_election" };

  const { data: candidates } = await admin
    .from("election_candidates")
    .select("id, player_id")
    .eq("election_id", election.id);

  const pick = (candidates ?? [])[Math.floor(Math.random() * (candidates?.length ?? 0))];
  if (!pick) return { action: "vote_skip", reason: "no_candidates" };

  const influenceSpend = Math.random() < 0.4 ? Math.floor(Math.random() * 3) : 0;

  await admin.from("election_ballots").upsert(
    {
      election_id: election.id,
      player_id: player.id,
      candidate_id: pick.id,
      vote_weight: 1,
      influence_spent: influenceSpend,
      is_late_swing: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "election_id,player_id" },
  );

  if (influenceSpend > 0) {
    const { data: influence } = await admin
      .from("player_influence")
      .select("balance")
      .eq("player_id", player.id)
      .maybeSingle();

    const balance = influence?.balance ?? 3;
    await admin.from("player_influence").upsert(
      {
        player_id: player.id,
        balance: Math.max(0, balance - influenceSpend),
        cap: 10,
      },
      { onConflict: "player_id" },
    );
  }

  return {
    action: "vote_cast",
    candidateId: pick.player_id,
    influence: influenceSpend,
  };
}

export function alignmentFromArchetype(player) {
  if (player.strength >= 6) return "underworld";
  if (player.intelligence >= 6) return "law";
  return "neutral";
}

export async function runBotWave(admin, bots, cityId, waveType, options = {}) {
  const { onProgress = null } = options;
  const results = [];

  for (let index = 0; index < bots.length; index += 1) {
    const bot = bots[index];
    const { data: player } = await admin
      .from("players")
      .select(
        "id, energy, pressure, wealth, legal_reputation, criminal_reputation, intelligence, strength, charisma, junta_id",
      )
      .eq("id", bot.id)
      .maybeSingle();

    if (!player) continue;

    const alignment = bot.alignment ?? alignmentFromArchetype(player);
    let result;

    if (waveType === "missions") {
      result = await botRunMission(admin, player, cityId, alignment);
    } else if (waveType === "business_buy") {
      result = await botBuyBusiness(admin, player, cityId, alignment);
    } else if (waveType === "business_collect") {
      result = await botCollectBusiness(admin, player, cityId);
    } else if (waveType === "vote") {
      result = await botVoteElection(admin, player);
    } else {
      result = { action: "unknown" };
    }

    results.push({ bot: bot.name, ...result });
    onProgress?.(index + 1, bots.length);
  }

  return results;
}
