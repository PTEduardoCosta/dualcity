import { clamp, round2 } from "@/lib/game/math";

export type ActionAlignment = "law" | "underworld" | "neutral";

export type ActionTypeRow = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  alignment: ActionAlignment;
  risk_level: number;
  energy_cost: number;
  pressure_delta: number;
  legal_rep_delta: number;
  criminal_rep_delta: number;
  duration_minutes: number;
};

export type ActionLogRow = {
  id: string;
  player_id: string;
  action_type_id: string;
  city_id: string | null;
  status: "queued" | "running" | "success" | "failed";
  success: boolean | null;
  reward_credits: number;
  pressure_after: number | null;
  energy_after: number | null;
  executed_at: string;
  completed_at: string | null;
};

export type ActionLogWithType = ActionLogRow & {
  actionType: ActionTypeRow;
};

export type PlayerAttributes = {
  intelligence: number;
  strength: number;
  charisma: number;
};

export type MissionFilterContext = {
  cityLevel: number;
  cityMorality: number;
  epochOrdinal: number | null;
  alignment?: ActionAlignment | "all";
};

export const QUICK_ACTION_MAX_MINUTES = 5;

export const parseActionLevel = (code: string) => {
  const match = code.match(/_lvl(\d+)/i);
  return match ? Number(match[1]) : 1;
};

export const resolveMaxMissionLevel = (
  cityLevel: number,
  epochOrdinal: number | null,
) => {
  const epochCap = epochOrdinal && epochOrdinal > 0 ? epochOrdinal : cityLevel;
  return Math.max(1, Math.min(cityLevel, epochCap));
};

export const filterAvailableActions = (
  catalog: ActionTypeRow[],
  context: MissionFilterContext,
) => {
  const maxLevel = resolveMaxMissionLevel(
    context.cityLevel,
    context.epochOrdinal,
  );

  return catalog.filter((action) => {
    const level = parseActionLevel(action.code);
    if (level > maxLevel) {
      return false;
    }

    if (
      context.alignment &&
      context.alignment !== "all" &&
      action.alignment !== context.alignment
    ) {
      return false;
    }

    return true;
  });
};

export const splitActionsByDuration = (actions: ActionTypeRow[]) => ({
  quick: actions.filter(
    (action) => action.duration_minutes <= QUICK_ACTION_MAX_MINUTES,
  ),
  operations: actions.filter(
    (action) => action.duration_minutes > QUICK_ACTION_MAX_MINUTES,
  ),
});

export const computeSuccessChance = (
  action: ActionTypeRow,
  attributes: PlayerAttributes,
  roll = Math.random(),
) => {
  void roll;

  const base = 0.62 - action.risk_level * 0.08;
  const attributeBonus =
    action.alignment === "law"
      ? attributes.intelligence * 0.025
      : action.alignment === "underworld"
        ? attributes.strength * 0.025
        : attributes.charisma * 0.02;

  return clamp(base + attributeBonus, 0.12, 0.92);
};

export const rollActionSuccess = (
  action: ActionTypeRow,
  attributes: PlayerAttributes,
  roll = Math.random(),
) => roll < computeSuccessChance(action, attributes, roll);

export const computeCreditReward = (
  action: ActionTypeRow,
  success: boolean,
) => {
  if (!success) {
    return 0;
  }

  return round2(action.energy_cost * 12 + action.risk_level * 20);
};

export const computeMissionDueAt = (
  executedAt: string,
  durationMinutes: number,
) => {
  if (durationMinutes <= 0) {
    return new Date(executedAt);
  }

  return new Date(
    new Date(executedAt).getTime() + durationMinutes * 60_000,
  );
};

export const isMissionDue = (
  log: ActionLogRow,
  actionType: ActionTypeRow,
  now = new Date(),
) => {
  if (log.status !== "running") {
    return false;
  }

  return computeMissionDueAt(log.executed_at, actionType.duration_minutes).getTime() <=
    now.getTime();
};

export const formatRemainingTime = (dueAt: Date, now = new Date()) => {
  const ms = Math.max(0, dueAt.getTime() - now.getTime());
  const totalMinutes = Math.ceil(ms / 60_000);

  if (totalMinutes <= 0) {
    return "A concluir…";
  }

  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
};

export type CanStartMissionInput = {
  energy: number;
  restLocked: boolean;
  activeLog: ActionLogRow | null;
};

export const canStartMission = (
  input: CanStartMissionInput,
  action: ActionTypeRow,
) => {
  if (input.restLocked) {
    return { ok: false as const, reason: "Estás a descansar." };
  }

  if (input.activeLog) {
    return {
      ok: false as const,
      reason: "Já tens uma missão em curso.",
    };
  }

  if (input.energy < action.energy_cost) {
    return {
      ok: false as const,
      reason: `Energia insuficiente (necessário ${action.energy_cost}).`,
    };
  }

  return { ok: true as const };
};

export const alignmentLabel = (alignment: ActionAlignment) => {
  if (alignment === "law") return "Lei";
  if (alignment === "underworld") return "Submundo";
  return "Neutro";
};
