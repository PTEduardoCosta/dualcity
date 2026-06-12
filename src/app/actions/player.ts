'use server';

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { clamp, round2 } from "@/lib/game/math";
import { applyPassiveRegeneration } from "@/lib/game/player-status";
import {
  assignPlayerCluster,
  evaluateCityGovernance,
} from "@/lib/game/governance-db";
import {
  isTimestampActive,
  resolveRestOutcome,
  STARTING_WEALTH,
  type RestKind,
} from "@/lib/game/rest-system";

type ArchetypeProfile = "monster" | "sub_monster" | "dual" | "chameleon";

type CompleteOnboardingInput = {
  displayName: string;
  nationality: string;
  intelligence: number;
  strength: number;
  charisma: number;
  cityId: string;
};

const MAX_ATTRIBUTE = 10;
const STARTING_POINTS = 10;

const determineArchetype = (
  intelligence: number,
  strength: number,
  charisma: number,
): ArchetypeProfile => {
  const values = [intelligence, strength, charisma].sort((a, b) => b - a);
  const [highest, middle, lowest] = values;

  if (highest >= 9 && middle <= 1 && lowest <= 1) {
    return "monster";
  }

  if (highest >= 7 && lowest <= 2) {
    return "sub_monster";
  }

  if (lowest <= 1) {
    return "dual";
  }

  return "chameleon";
};

const sanitize = (value: string) => value.trim();

export async function completeOnboarding(
  payload: CompleteOnboardingInput,
): Promise<{ success?: true; error?: string }> {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Sessão inválida. Faz login novamente." };
  }

  const displayName = sanitize(payload.displayName);
  const nationality = sanitize(payload.nationality);
  const intelligence = Number(payload.intelligence);
  const strength = Number(payload.strength);
  const charisma = Number(payload.charisma);
  const cityId = sanitize(payload.cityId);
  const nowIso = new Date().toISOString();

  if (displayName.length < 3) {
    return { error: "O nome da personagem deve ter pelo menos 3 caracteres." };
  }

  if (displayName.length > 50) {
    return { error: "O nome da personagem deve ter no máximo 50 caracteres." };
  }

  if (!nationality) {
    return { error: "Seleciona uma nacionalidade válida." };
  }

  if (nationality.length > 50) {
    return { error: "A nacionalidade deve ter no máximo 50 caracteres." };
  }

  if (!cityId) {
    return { error: "Escolhe uma cidade válida." };
  }

  const attributes = [intelligence, strength, charisma];
  if (attributes.some((value) => Number.isNaN(value))) {
    return { error: "Os atributos devem ser números válidos." };
  }

  if (attributes.some((value) => value < 0 || value > MAX_ATTRIBUTE)) {
    return {
      error: `Cada atributo deve estar entre 0 e ${MAX_ATTRIBUTE} pontos.`,
    };
  }

  const totalAllocated = attributes.reduce((sum, value) => sum + value, 0);
  if (totalAllocated !== STARTING_POINTS) {
    return {
      error: `É obrigatório distribuir exatamente ${STARTING_POINTS} pontos.`,
    };
  }

  const archetype = determineArchetype(intelligence, strength, charisma);

  const { data: cityExists, error: cityError } = await supabase
    .from("cities")
    .select("id")
    .eq("id", cityId)
    .maybeSingle();

  if (cityError || !cityExists) {
    return { error: "Cidade inválida. Atualiza a página e tenta novamente." };
  }

  const { error: updateError } = await supabase
    .from("players")
    .update({
      display_name: displayName,
      nationality,
      intelligence,
      strength,
      charisma,
      archetype,
      is_initialized: true,
      city_id: cityId,
      energy: 100,
      pressure: 0,
      wealth: STARTING_WEALTH,
      energy_updated_at: nowIso,
      pressure_updated_at: nowIso,
    })
    .eq("auth_user_id", user.id);

  if (updateError) {
    return { error: `Erro ao guardar personagem: ${updateError.message}` };
  }

  const { data: playerRow, error: playerLookupError } = await supabase
    .from("players")
    .select("id")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (!playerLookupError && playerRow?.id) {
    await assignPlayerCluster(playerRow.id, cityId);
    await evaluateCityGovernance(cityId);
  }

  revalidatePath("/");

  return { success: true };
}

type ActionState =
  | { status: "success"; message: string }
  | { status: "error"; message: string }
  | { status: null; message: null };

const buildUpdatePayload = (
  energy: number,
  pressure: number,
  time: Date,
) => ({
  energy: round2(clamp(energy, 0, 100)),
  pressure: round2(clamp(pressure, 0, 100)),
  energy_updated_at: time.toISOString(),
  pressure_updated_at: time.toISOString(),
});

const parseRestKind = (value: FormDataEntryValue | null): RestKind | null => {
  if (value === "home" || value === "bar" || value === "stimulant") {
    return value;
  }
  return null;
};

export async function performTestAction(
  prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  void prevState;
  void formData;
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { status: "error", message: "Sessão inválida." };
  }

  const { data: player, error: playerError } = await supabase
    .from("players")
    .select(
      "energy, energy_updated_at, pressure, pressure_updated_at, rest_locked_until",
    )
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (playerError || !player) {
    return { status: "error", message: "Perfil não encontrado." };
  }

  if (isTimestampActive(player.rest_locked_until)) {
    return {
      status: "error",
      message: "Estás a descansar. Não podes executar ações até o descanso terminar.",
    };
  }

  const passive = applyPassiveRegeneration(player);
  let energy = passive.energy;
  let pressure = passive.pressure;
  const energyUpdatedAt = passive.energyUpdatedAt;
  const pressureUpdatedAt = passive.pressureUpdatedAt;
  const requiresUpdate = passive.changed;

  const ACTION_COST = 10;
  const PRESSURE_GAIN = 5;

  if (energy < ACTION_COST) {
    if (requiresUpdate) {
      await supabase
        .from("players")
        .update({
          energy: round2(energy),
          pressure: round2(pressure),
          energy_updated_at: energyUpdatedAt.toISOString(),
          pressure_updated_at: pressureUpdatedAt.toISOString(),
        })
        .eq("auth_user_id", user.id);
      revalidatePath("/");
    }
    return {
      status: "error",
      message: "Energia insuficiente (necessário pelo menos 10).",
    };
  }

  energy = clamp(energy - ACTION_COST, 0, 100);
  pressure = clamp(pressure + PRESSURE_GAIN, 0, 100);
  const now = new Date();
  const payload = buildUpdatePayload(energy, pressure, now);

  await supabase
    .from("players")
    .update(payload)
    .eq("auth_user_id", user.id);

  revalidatePath("/");

  return {
    status: "success",
    message: "Ação concluída: -10 energia, +5 pressão.",
  };
}

export async function performRestAction(
  prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  void prevState;

  const restKind = parseRestKind(formData.get("restKind"));
  if (!restKind) {
    return { status: "error", message: "Tipo de descanso inválido." };
  }

  const supabase = createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { status: "error", message: "Sessão inválida." };
  }

  const { data: player, error: playerError } = await supabase
    .from("players")
    .select(
      "energy, energy_updated_at, pressure, pressure_updated_at, wealth, addiction, rest_locked_until, rest_cooldown_until, city_id, cities(morality)",
    )
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (playerError || !player) {
    return { status: "error", message: "Perfil não encontrado." };
  }

  const passive = applyPassiveRegeneration(player);
  const cityRef = player.cities;
  const city = Array.isArray(cityRef) ? cityRef[0] : cityRef;
  const cityMorality =
    typeof city?.morality === "number" ? city.morality : 50;

  const outcome = resolveRestOutcome({
    kind: restKind,
    energy: passive.energy,
    pressure: passive.pressure,
    wealth: typeof player.wealth === "number" ? player.wealth : 0,
    addiction: typeof player.addiction === "number" ? player.addiction : 0,
    cityMorality,
    restCooldownUntil: player.rest_cooldown_until,
    restLockedUntil: player.rest_locked_until,
  });

  if (!outcome.ok) {
    if (passive.changed) {
      await supabase
        .from("players")
        .update({
          energy: round2(passive.energy),
          pressure: round2(passive.pressure),
          energy_updated_at: passive.energyUpdatedAt.toISOString(),
          pressure_updated_at: passive.pressureUpdatedAt.toISOString(),
        })
        .eq("auth_user_id", user.id);
      revalidatePath("/");
    }
    return { status: "error", message: outcome.message };
  }

  const now = new Date();
  await supabase
    .from("players")
    .update({
      ...buildUpdatePayload(outcome.energy, outcome.pressure, now),
      wealth: outcome.wealth,
      addiction: outcome.addiction,
      rest_locked_until: outcome.restLockedUntil,
      rest_cooldown_until: outcome.restCooldownUntil,
    })
    .eq("auth_user_id", user.id);

  revalidatePath("/");

  return {
    status: "success",
    message: outcome.message,
  };
}

