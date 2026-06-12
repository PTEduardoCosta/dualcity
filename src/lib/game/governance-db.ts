import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  buildJuntaCode,
  buildJuntaName,
  evaluateGovernanceTriggers,
  resolveCityLevel,
  type ClusterRow,
  type CityUnlockEventRow,
  type JuntaRow,
  type PlayerGovernanceState,
} from "@/lib/game/governance";
import { openJuntaElection } from "@/lib/game/elections-db";

const isMissingRelation = (message?: string) =>
  message?.toLowerCase().includes("does not exist") ?? false;

export async function assignPlayerCluster(
  playerId: string,
  cityId: string,
): Promise<{ clusterId: string | null; error?: string }> {
  try {
    const admin = createSupabaseAdminClient();

    const { data: player, error: playerError } = await admin
      .from("players")
      .select("id, city_id")
      .eq("id", playerId)
      .maybeSingle();

    if (playerError || !player || player.city_id !== cityId) {
      return { clusterId: null, error: "Player does not belong to city" };
    }

    const { data: clusters, error: clusterError } = await admin
      .from("cluster_overview")
      .select(
        "id, city_id, code, name, status, active_players, merged_into_junta_id, created_at, player_count",
      )
      .eq("city_id", cityId)
      .in("status", ["forming", "active"])
      .order("player_count", { ascending: true })
      .order("created_at", { ascending: true });

    if (clusterError) {
      if (isMissingRelation(clusterError.message)) {
        return { clusterId: null, error: "governance_schema_missing" };
      }
      return { clusterId: null, error: clusterError.message };
    }

    let clusterId =
      (clusters ?? []).find((cluster) => (cluster.player_count ?? 0) < 8)?.id ??
      null;

    if (!clusterId) {
      const nextNum = (clusters?.length ?? 0) + 1;
      const { data: created, error: createError } = await admin
        .from("clusters")
        .insert({
          city_id: cityId,
          code: `bairro_${nextNum}`,
          name: `Bairro ${nextNum}`,
          status: "forming",
        })
        .select("id")
        .single();

      if (createError || !created) {
        return { clusterId: null, error: createError?.message ?? "create_failed" };
      }

      clusterId = created.id;
    }

    const { error: updateError } = await admin
      .from("players")
      .update({ cluster_id: clusterId })
      .eq("id", playerId);

    if (updateError) {
      return { clusterId: null, error: updateError.message };
    }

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

    return { clusterId };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return { clusterId: null, error: message };
  }
}

const refreshClusterCounts = async (cityId: string) => {
  const admin = createSupabaseAdminClient();
  const { data: clusters } = await admin
    .from("cluster_overview")
    .select("id, player_count")
    .eq("city_id", cityId);

  if (!clusters) {
    return;
  }

  for (const cluster of clusters) {
    await admin
      .from("clusters")
      .update({
        active_players: cluster.player_count,
        status:
          cluster.player_count >= 3
            ? "active"
            : cluster.player_count > 0
              ? "forming"
              : "forming",
      })
      .eq("id", cluster.id);
  }
};

const recordUnlockEvent = async (
  cityId: string,
  triggerCode: string,
  metadata: Record<string, unknown>,
) => {
  const admin = createSupabaseAdminClient();
  await admin.from("city_unlock_events").upsert(
    {
      city_id: cityId,
      trigger_code: triggerCode,
      metadata,
    },
    { onConflict: "city_id,trigger_code" },
  );
};

const mergeClustersIntoJunta = async (
  cityId: string,
  clusterA: ClusterRow,
  clusterB: ClusterRow,
) => {
  const admin = createSupabaseAdminClient();
  const code = buildJuntaCode(clusterA, clusterB);
  const name = buildJuntaName(clusterA, clusterB);

  const { data: junta, error: juntaError } = await admin
    .from("juntas")
    .insert({
      city_id: cityId,
      code,
      name,
      status: "forming",
    })
    .select("id, city_id, code, name, status, active_players, created_at")
    .single();

  if (juntaError || !junta) {
    return null;
  }

  const playerCount =
    (clusterA.player_count ?? clusterA.active_players) +
    (clusterB.player_count ?? clusterB.active_players);

  await admin
    .from("clusters")
    .update({
      status: "merged",
      merged_into_junta_id: junta.id,
    })
    .in("id", [clusterA.id, clusterB.id]);

  await admin
    .from("players")
    .update({ junta_id: junta.id })
    .in("cluster_id", [clusterA.id, clusterB.id]);

  await admin
    .from("juntas")
    .update({
      status: "active",
      active_players: playerCount,
    })
    .eq("id", junta.id);

  return junta as JuntaRow;
};

export async function evaluateCityGovernance(
  cityId: string,
): Promise<{ applied: string[]; error?: string }> {
  try {
    const admin = createSupabaseAdminClient();

    const { count: playerCount, error: countError } = await admin
      .from("players")
      .select("id", { count: "exact", head: true })
      .eq("city_id", cityId)
      .eq("is_initialized", true);

    if (countError) {
      if (isMissingRelation(countError.message)) {
        return { applied: [], error: "governance_schema_missing" };
      }
      return { applied: [], error: countError.message };
    }

    await refreshClusterCounts(cityId);

    const { data: clusters, error: clusterError } = await admin
      .from("cluster_overview")
      .select(
        "id, city_id, code, name, status, active_players, merged_into_junta_id, created_at, player_count",
      )
      .eq("city_id", cityId);

    if (clusterError) {
      return { applied: [], error: clusterError.message };
    }

    const { data: unlockEvents } = await admin
      .from("city_unlock_events")
      .select("id, city_id, trigger_code, fired_at, metadata")
      .eq("city_id", cityId);

    const existingTriggers =
      unlockEvents?.map((event) => event.trigger_code) ?? [];
    const evaluation = evaluateGovernanceTriggers(
      playerCount ?? 0,
      (clusters ?? []) as ClusterRow[],
      existingTriggers,
    );

    const applied: string[] = [];

    for (const trigger of evaluation.triggers) {
      if (trigger === "T04_junta_formed" && evaluation.mergePair) {
        const junta = await mergeClustersIntoJunta(
          cityId,
          evaluation.mergePair.clusterA,
          evaluation.mergePair.clusterB,
        );

        if (junta) {
          await recordUnlockEvent(cityId, trigger, {
            junta_id: junta.id,
            cluster_ids: [
              evaluation.mergePair.clusterA.id,
              evaluation.mergePair.clusterB.id,
            ],
          });
          applied.push(trigger);

          if (!existingTriggers.includes("T05_offices_l2_open")) {
            await openJuntaElection(cityId, junta.id);
            await recordUnlockEvent(cityId, "T05_offices_l2_open", {
              junta_id: junta.id,
              office_type_code: "presidente_junta",
            });
            applied.push("T05_offices_l2_open");
          }
        }
        continue;
      }

      await recordUnlockEvent(cityId, trigger, {
        city_level: evaluation.cityLevel,
      });
      applied.push(trigger);
    }

    const cityLevel = resolveCityLevel(playerCount ?? 0);
    await admin.from("cities").update({ level: cityLevel }).eq("id", cityId);

    return { applied };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return { applied: [], error: message };
  }
}

export async function loadPlayerGovernanceState(
  playerId: string,
  cityId: string | null,
): Promise<PlayerGovernanceState | null> {
  if (!cityId) {
    return null;
  }

  try {
    const admin = createSupabaseAdminClient();

    const { data: player, error: playerError } = await admin
      .from("players")
      .select("cluster_id, junta_id")
      .eq("id", playerId)
      .maybeSingle();

    if (playerError || !player) {
      return null;
    }

    let cluster: ClusterRow | null = null;
    let junta: JuntaRow | null = null;

    if (player.cluster_id) {
      const { data } = await admin
        .from("cluster_overview")
        .select(
          "id, city_id, code, name, status, active_players, merged_into_junta_id, created_at, player_count",
        )
        .eq("id", player.cluster_id)
        .maybeSingle();
      cluster = (data as ClusterRow | null) ?? null;
    }

    if (player.junta_id) {
      const { data } = await admin
        .from("junta_overview")
        .select("id, city_id, code, name, status, active_players, created_at, player_count")
        .eq("id", player.junta_id)
        .maybeSingle();
      junta = (data as JuntaRow | null) ?? null;
    }

    const { count: cityPlayerCount } = await admin
      .from("players")
      .select("id", { count: "exact", head: true })
      .eq("city_id", cityId)
      .eq("is_initialized", true);

    const { data: unlockEvents } = await admin
      .from("city_unlock_events")
      .select("id, city_id, trigger_code, fired_at, metadata")
      .eq("city_id", cityId)
      .order("fired_at", { ascending: false });

    const matureOpenClusters =
      (await admin
        .from("cluster_overview")
        .select("id")
        .eq("city_id", cityId)
        .in("status", ["forming", "active"])).data?.length ?? 0;

    return {
      cluster,
      junta,
      cityLevel: resolveCityLevel(cityPlayerCount ?? 0),
      cityPlayerCount: cityPlayerCount ?? 0,
      unlockEvents: (unlockEvents ?? []) as CityUnlockEventRow[],
      mergePending:
        matureOpenClusters >= 2 &&
        !Boolean(
          unlockEvents?.some((event) => event.trigger_code === "T04_junta_formed"),
        ),
    };
  } catch {
    return null;
  }
}

export async function ensurePlayerGovernance(
  playerId: string,
  cityId: string | null,
): Promise<PlayerGovernanceState | null> {
  if (!cityId) {
    return null;
  }

  const { data: player } = await createSupabaseAdminClient()
    .from("players")
    .select("cluster_id")
    .eq("id", playerId)
    .maybeSingle();

  if (player && !player.cluster_id) {
    await assignPlayerCluster(playerId, cityId);
  }

  await evaluateCityGovernance(cityId);
  return loadPlayerGovernanceState(playerId, cityId);
}
