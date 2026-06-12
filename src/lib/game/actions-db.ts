import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { applyPassiveRegeneration } from "@/lib/game/player-status";
import { isTimestampActive } from "@/lib/game/rest-system";
import { clamp, round2 } from "@/lib/game/math";
import {
  canStartMission,
  computeCreditReward,
  computeMissionDueAt,
  filterAvailableActions,
  isMissionDue,
  rollActionSuccess,
  type ActionLogRow,
  type ActionLogWithType,
  type ActionTypeRow,
  type MissionFilterContext,
  type PlayerAttributes,
} from "@/lib/game/actions";

const isMissingRelation = (message?: string) =>
  message?.toLowerCase().includes("does not exist") ?? false;

export type PlayerMissionState = {
  available: ActionTypeRow[];
  catalog: ActionTypeRow[];
  activeLog: ActionLogWithType | null;
  recentLogs: ActionLogWithType[];
  player: {
    energy: number;
    pressure: number;
    wealth: number;
    legalReputation: number;
    criminalReputation: number;
    restLocked: boolean;
  };
  context: MissionFilterContext;
};

type PlayerMissionRow = {
  id: string;
  energy: number;
  pressure: number;
  wealth: number;
  legal_reputation: number;
  criminal_reputation: number;
  intelligence: number;
  strength: number;
  charisma: number;
  rest_locked_until: string | null;
  energy_updated_at: string | null;
  pressure_updated_at: string | null;
};

const mapActionType = (row: Record<string, unknown>): ActionTypeRow => ({
  id: String(row.id),
  code: String(row.code),
  name: String(row.name),
  description: row.description ? String(row.description) : null,
  alignment: row.alignment as ActionTypeRow["alignment"],
  risk_level: Number(row.risk_level),
  energy_cost: Number(row.energy_cost),
  pressure_delta: Number(row.pressure_delta),
  legal_rep_delta: Number(row.legal_rep_delta),
  criminal_rep_delta: Number(row.criminal_rep_delta),
  duration_minutes: Number(row.duration_minutes),
});

const mapActionLog = (row: Record<string, unknown>): ActionLogRow => ({
  id: String(row.id),
  player_id: String(row.player_id),
  action_type_id: String(row.action_type_id),
  city_id: row.city_id ? String(row.city_id) : null,
  status: row.status as ActionLogRow["status"],
  success: row.success === null || row.success === undefined ? null : Boolean(row.success),
  reward_credits: Number(row.reward_credits),
  pressure_after:
    row.pressure_after === null || row.pressure_after === undefined
      ? null
      : Number(row.pressure_after),
  energy_after:
    row.energy_after === null || row.energy_after === undefined
      ? null
      : Number(row.energy_after),
  executed_at: String(row.executed_at),
  completed_at: row.completed_at ? String(row.completed_at) : null,
});

const playerAttributes = (player: PlayerMissionRow): PlayerAttributes => ({
  intelligence: player.intelligence,
  strength: player.strength,
  charisma: player.charisma,
});

const syncPassiveStats = (player: PlayerMissionRow) => {
  const passive = applyPassiveRegeneration(player);
  return {
    energy: passive.energy,
    pressure: passive.pressure,
    energyUpdatedAt: passive.energyUpdatedAt,
    pressureUpdatedAt: passive.pressureUpdatedAt,
    changed: passive.changed,
  };
};

const resolveMissionOutcome = async (
  player: PlayerMissionRow,
  actionType: ActionTypeRow,
  logId: string,
  roll = Math.random(),
) => {
  const admin = createSupabaseAdminClient();
  const passive = syncPassiveStats(player);
  const success = rollActionSuccess(actionType, playerAttributes(player), roll);
  const reward = computeCreditReward(actionType, success);

  const energyAfter = clamp(
    passive.energy - actionType.energy_cost,
    0,
    100,
  );
  const pressureAfter = clamp(
    passive.pressure + Number(actionType.pressure_delta),
    0,
    100,
  );
  const wealthAfter = round2(Number(player.wealth) + reward);
  const legalReputation = clamp(
    Number(player.legal_reputation) + actionType.legal_rep_delta,
    0,
    10000,
  );
  const criminalReputation = clamp(
    Number(player.criminal_reputation) + actionType.criminal_rep_delta,
    0,
    10000,
  );
  const nowIso = new Date().toISOString();

  await admin
    .from("action_logs")
    .update({
      status: success ? "success" : "failed",
      success,
      reward_credits: reward,
      pressure_after: pressureAfter,
      energy_after: energyAfter,
      completed_at: nowIso,
    })
    .eq("id", logId);

  await admin
    .from("players")
    .update({
      energy: round2(energyAfter),
      pressure: round2(pressureAfter),
      wealth: wealthAfter,
      legal_reputation: legalReputation,
      criminal_reputation: criminalReputation,
      energy_updated_at: nowIso,
      pressure_updated_at: nowIso,
    })
    .eq("id", player.id);

  return { success, reward };
};

export async function loadActionCatalog(): Promise<ActionTypeRow[]> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("action_types")
    .select(
      "id, code, name, description, alignment, risk_level, energy_cost, pressure_delta, legal_rep_delta, criminal_rep_delta, duration_minutes",
    )
    .order("risk_level", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    if (isMissingRelation(error.message)) {
      return [];
    }
    throw error;
  }

  return (data ?? []).map((row) => mapActionType(row));
}

export async function completeDueActions(playerId: string) {
  const admin = createSupabaseAdminClient();

  const { data: player, error: playerError } = await admin
    .from("players")
    .select(
      "id, energy, pressure, wealth, legal_reputation, criminal_reputation, intelligence, strength, charisma, rest_locked_until, energy_updated_at, pressure_updated_at",
    )
    .eq("id", playerId)
    .maybeSingle();

  if (playerError || !player) {
    return [];
  }

  const { data: runningLogs, error: logsError } = await admin
    .from("action_logs")
    .select(
      "id, player_id, action_type_id, city_id, status, success, reward_credits, pressure_after, energy_after, executed_at, completed_at, action_types(id, code, name, description, alignment, risk_level, energy_cost, pressure_delta, legal_rep_delta, criminal_rep_delta, duration_minutes)",
    )
    .eq("player_id", playerId)
    .eq("status", "running");

  if (logsError) {
    if (isMissingRelation(logsError.message)) {
      return [];
    }
    return [];
  }

  const outcomes: Array<{ logId: string; success: boolean; reward: number }> = [];

  for (const row of runningLogs ?? []) {
    const actionRef = row.action_types;
    const actionRow = Array.isArray(actionRef) ? actionRef[0] : actionRef;
    if (!actionRow) {
      continue;
    }

    const log = mapActionLog(row);
    const actionType = mapActionType(actionRow);

    if (!isMissionDue(log, actionType)) {
      continue;
    }

    const outcome = await resolveMissionOutcome(
      player as PlayerMissionRow,
      actionType,
      log.id,
    );
    outcomes.push({
      logId: log.id,
      success: outcome.success,
      reward: outcome.reward,
    });

    const { data: refreshedPlayer } = await admin
      .from("players")
      .select(
        "id, energy, pressure, wealth, legal_reputation, criminal_reputation, intelligence, strength, charisma, rest_locked_until, energy_updated_at, pressure_updated_at",
      )
      .eq("id", playerId)
      .maybeSingle();

    if (refreshedPlayer) {
      Object.assign(player, refreshedPlayer);
    }
  }

  return outcomes;
}

export async function loadPlayerMissionState(
  playerId: string,
  cityId: string,
  context: Omit<MissionFilterContext, "alignment">,
): Promise<PlayerMissionState | null> {
  try {
    const admin = createSupabaseAdminClient();
    await completeDueActions(playerId);

    const catalog = await loadActionCatalog();
    if (catalog.length === 0) {
      return null;
    }

    const { data: player, error: playerError } = await admin
      .from("players")
      .select(
        "id, energy, pressure, wealth, legal_reputation, criminal_reputation, intelligence, strength, charisma, rest_locked_until, energy_updated_at, pressure_updated_at",
      )
      .eq("id", playerId)
      .maybeSingle();

    if (playerError || !player) {
      return null;
    }

    const passive = syncPassiveStats(player as PlayerMissionRow);
    const filterContext: MissionFilterContext = {
      ...context,
      alignment: "all",
    };
    const available = filterAvailableActions(catalog, filterContext);

    const { data: logs } = await admin
      .from("action_logs")
      .select(
        "id, player_id, action_type_id, city_id, status, success, reward_credits, pressure_after, energy_after, executed_at, completed_at, action_types(id, code, name, description, alignment, risk_level, energy_cost, pressure_delta, legal_rep_delta, criminal_rep_delta, duration_minutes)",
      )
      .eq("player_id", playerId)
      .order("executed_at", { ascending: false })
      .limit(8);

    const enriched: ActionLogWithType[] = [];
    let activeLog: ActionLogWithType | null = null;

    for (const row of logs ?? []) {
      const actionRef = row.action_types;
      const actionRow = Array.isArray(actionRef) ? actionRef[0] : actionRef;
      if (!actionRow) {
        continue;
      }

      const entry: ActionLogWithType = {
        ...mapActionLog(row),
        actionType: mapActionType(actionRow),
      };

      if (entry.status === "running" && !activeLog) {
        activeLog = entry;
      }

      enriched.push(entry);
    }

    return {
      catalog,
      available,
      activeLog,
      recentLogs: enriched.filter((log) => log.status !== "running"),
      player: {
        energy: passive.energy,
        pressure: passive.pressure,
        wealth: Number(player.wealth),
        legalReputation: Number(player.legal_reputation),
        criminalReputation: Number(player.criminal_reputation),
        restLocked: isTimestampActive(player.rest_locked_until),
      },
      context: filterContext,
    };
  } catch {
    return null;
  }
}

export type StartMissionInput = {
  playerId: string;
  cityId: string;
  actionTypeId: string;
};

export async function startMission(input: StartMissionInput) {
  const admin = createSupabaseAdminClient();

  const { data: player, error: playerError } = await admin
    .from("players")
    .select(
      "id, energy, pressure, wealth, legal_reputation, criminal_reputation, intelligence, strength, charisma, rest_locked_until, energy_updated_at, pressure_updated_at",
    )
    .eq("id", input.playerId)
    .maybeSingle();

  if (playerError || !player) {
    return { error: "Perfil não encontrado." };
  }

  await completeDueActions(input.playerId);

  const { data: refreshedPlayer } = await admin
    .from("players")
    .select(
      "id, energy, pressure, wealth, legal_reputation, criminal_reputation, intelligence, strength, charisma, rest_locked_until, energy_updated_at, pressure_updated_at",
    )
    .eq("id", input.playerId)
    .maybeSingle();

  const currentPlayer = (refreshedPlayer ?? player) as PlayerMissionRow;
  const passive = syncPassiveStats(currentPlayer);

  const { data: activeLog } = await admin
    .from("action_logs")
    .select("id, status")
    .eq("player_id", input.playerId)
    .eq("status", "running")
    .maybeSingle();

  const { data: actionType, error: actionError } = await admin
    .from("action_types")
    .select(
      "id, code, name, description, alignment, risk_level, energy_cost, pressure_delta, legal_rep_delta, criminal_rep_delta, duration_minutes",
    )
    .eq("id", input.actionTypeId)
    .maybeSingle();

  if (actionError || !actionType) {
    return { error: "Missão inválida." };
  }

  const mappedAction = mapActionType(actionType);
  const eligibility = canStartMission(
    {
      energy: passive.energy,
      restLocked: isTimestampActive(currentPlayer.rest_locked_until),
      activeLog: activeLog
        ? ({ status: "running" } as ActionLogRow)
        : null,
    },
    mappedAction,
  );

  if (!eligibility.ok) {
    return { error: eligibility.reason };
  }

  const nowIso = new Date().toISOString();

  const { data: createdLog, error: insertError } = await admin
    .from("action_logs")
    .insert({
      player_id: input.playerId,
      action_type_id: mappedAction.id,
      city_id: input.cityId,
      status: "running",
      executed_at: nowIso,
    })
    .select("id")
    .single();

  if (insertError || !createdLog) {
    return { error: insertError?.message ?? "Não foi possível iniciar a missão." };
  }

  if (mappedAction.duration_minutes <= 0) {
    const outcome = await resolveMissionOutcome(
      currentPlayer,
      mappedAction,
      createdLog.id,
    );

    return {
      success: true as const,
      instant: true,
      missionSuccess: outcome.success,
      reward: outcome.reward,
      message: outcome.success
        ? `Missão concluída com sucesso (+${outcome.reward} créditos).`
        : "Missão falhou. Perdeste energia e ganhaste pressão.",
    };
  }

  const dueAt = computeMissionDueAt(nowIso, mappedAction.duration_minutes);

  return {
    success: true as const,
    instant: false,
    dueAt: dueAt.toISOString(),
    message: `Missão iniciada. Conclusão prevista às ${new Intl.DateTimeFormat("pt-PT", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(dueAt)}.`,
  };
}
