export async function captureCitySnapshot(admin, cityId) {
  const [
    { count: playerCount },
    { data: city },
    { data: clusters },
    { data: juntas },
    { data: elections },
    { data: unlockEvents },
    { data: actionLogs },
    { data: businesses },
    { data: players },
  ] = await Promise.all([
    admin
      .from("players")
      .select("id", { count: "exact", head: true })
      .eq("city_id", cityId)
      .eq("is_initialized", true),
    admin
      .from("cities")
      .select("id, name, level, morality, population_active, economy_index")
      .eq("id", cityId)
      .maybeSingle(),
    admin
      .from("cluster_overview")
      .select("id, code, name, status, player_count, created_at")
      .eq("city_id", cityId)
      .order("player_count", { ascending: false }),
    admin
      .from("junta_overview")
      .select("id, code, name, status, player_count")
      .eq("city_id", cityId),
    admin
      .from("elections")
      .select("id, office_type_code, status, scope_type, winner_player_id, opens_at, closes_at")
      .eq("city_id", cityId)
      .order("opens_at", { ascending: false })
      .limit(3),
    admin
      .from("city_unlock_events")
      .select("trigger_code, fired_at, metadata")
      .eq("city_id", cityId)
      .order("fired_at", { ascending: true }),
    admin
      .from("action_logs")
      .select("status, success, reward_credits")
      .eq("city_id", cityId),
    admin
      .from("player_businesses")
      .select("id, status, player_id")
      .eq("city_id", cityId)
      .eq("status", "active"),
    admin
      .from("players")
      .select("wealth, legal_reputation, criminal_reputation, energy, pressure")
      .eq("city_id", cityId)
      .eq("is_initialized", true),
  ]);

  const wealth = (players ?? []).map((p) => Number(p.wealth));
  const avg = (values) =>
    values.length === 0
      ? 0
      : values.reduce((sum, value) => sum + value, 0) / values.length;

  const missionStats = {
    total: actionLogs?.length ?? 0,
    success: actionLogs?.filter((log) => log.status === "success").length ?? 0,
    failed: actionLogs?.filter((log) => log.status === "failed").length ?? 0,
    running: actionLogs?.filter((log) => log.status === "running").length ?? 0,
    creditsEarned:
      actionLogs?.reduce((sum, log) => sum + Number(log.reward_credits ?? 0), 0) ??
      0,
  };

  return {
    at: new Date().toISOString(),
    city: city ?? null,
    players: playerCount ?? 0,
    avgWealth: Math.round(avg(wealth)),
    avgLegalRep: Math.round(avg((players ?? []).map((p) => p.legal_reputation))),
    avgCriminalRep: Math.round(
      avg((players ?? []).map((p) => p.criminal_reputation)),
    ),
    avgEnergy: Math.round(avg((players ?? []).map((p) => Number(p.energy)))),
    avgPressure: Math.round(avg((players ?? []).map((p) => Number(p.pressure)))),
    clusters: (clusters ?? []).map((cluster) => ({
      code: cluster.code,
      name: cluster.name,
      status: cluster.status,
      players: cluster.player_count,
    })),
    juntas: (juntas ?? []).map((junta) => ({
      code: junta.code,
      name: junta.name,
      status: junta.status,
      players: junta.player_count,
    })),
    elections: elections ?? [],
    unlockTriggers: (unlockEvents ?? []).map((event) => event.trigger_code),
    missions: missionStats,
    activeBusinesses: businesses?.length ?? 0,
  };
}

export function printSnapshot(label, snapshot) {
  console.log(`\n=== ${label} ===`);
  console.log(
    `Cidade: ${snapshot.city?.name} · nível ${snapshot.city?.level} · moralidade ${Number(snapshot.city?.morality).toFixed(0)} · índice ${Number(snapshot.city?.economy_index).toFixed(0)}`,
  );
  console.log(
    `Jogadores: ${snapshot.players} · riqueza média ${snapshot.avgWealth} cr · energia média ${snapshot.avgEnergy}`,
  );
  console.log(
    `Rep. lei ${snapshot.avgLegalRep} · crime ${snapshot.avgCriminalRep} · pressão média ${snapshot.avgPressure}`,
  );
  console.log(
    `Bairros (${snapshot.clusters.length}): ${snapshot.clusters.map((c) => `${c.name}[${c.players}]`).join(", ") || "—"}`,
  );
  console.log(
    `Juntas (${snapshot.juntas.length}): ${snapshot.juntas.map((j) => `${j.name}[${j.players}]`).join(", ") || "—"}`,
  );
  console.log(
    `Missões: ${snapshot.missions.total} (${snapshot.missions.success} ok, ${snapshot.missions.failed} falha, ${snapshot.missions.running} em curso) · +${snapshot.missions.creditsEarned.toFixed(0)} cr`,
  );
  console.log(
    `Negócios activos: ${snapshot.activeBusinesses} · triggers: ${snapshot.unlockTriggers.join(", ") || "nenhum"}`,
  );
  if (snapshot.elections.length > 0) {
    const open = snapshot.elections.filter((e) => e.status === "open");
    console.log(
      `Eleições: ${open.length} abertas · ${snapshot.elections.length} total`,
    );
  }
}
