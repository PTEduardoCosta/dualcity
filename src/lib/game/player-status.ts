import type { SupabaseClient } from "@supabase/supabase-js";

type GenericSupabaseClient = Pick<SupabaseClient, "from">;
export const ENERGY_MAX = 100;
export const PRESSURE_MAX = 100;
const ENERGY_REGEN_PER_HOUR = 10; // 10 pontos/hora
const PRESSURE_DECAY_PER_HOUR = 5; // -5 pontos/hora

type NumericNullable = number | null;
type TimestampNullable = string | null;

export type PlayerEnergyPressure = {
  energy: NumericNullable;
  energy_updated_at: TimestampNullable;
  pressure: NumericNullable;
  pressure_updated_at: TimestampNullable;
};

type PassiveResult = {
  energy: number;
  pressure: number;
  energyUpdatedAt: Date;
  pressureUpdatedAt: Date;
  changed: boolean;
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const roundTwoDecimals = (value: number) =>
  Math.round(value * 100) / 100;

export const applyPassiveRegeneration = (
  player: PlayerEnergyPressure,
  now = new Date(),
): PassiveResult => {
  const nowTime = now.getTime();

  const energyStored = typeof player.energy === "number" ? player.energy : ENERGY_MAX;
  const pressureStored =
    typeof player.pressure === "number" ? player.pressure : 0;

  const energyTimestamp = player.energy_updated_at
    ? new Date(player.energy_updated_at)
    : now;
  const pressureTimestamp = player.pressure_updated_at
    ? new Date(player.pressure_updated_at)
    : now;

  let energy = clamp(energyStored, 0, ENERGY_MAX);
  let pressure = clamp(pressureStored, 0, PRESSURE_MAX);
  let energyUpdatedAt = energyTimestamp;
  let pressureUpdatedAt = pressureTimestamp;
  let changed = false;

  if (energy < ENERGY_MAX) {
    const deltaMs = Math.max(0, nowTime - energyTimestamp.getTime());
    if (deltaMs > 0) {
      const hours = deltaMs / 3_600_000;
      const regen = ENERGY_REGEN_PER_HOUR * hours;
      const newEnergy = clamp(energy + regen, 0, ENERGY_MAX);
      if (Math.abs(newEnergy - energy) >= 0.01) {
        energy = roundTwoDecimals(newEnergy);
        energyUpdatedAt = now;
        changed = true;
      }
    }
  }

  if (pressure > 0) {
    const deltaMs = Math.max(0, nowTime - pressureTimestamp.getTime());
    if (deltaMs > 0) {
      const hours = deltaMs / 3_600_000;
      const decay = PRESSURE_DECAY_PER_HOUR * hours;
      const newPressure = clamp(pressure - decay, 0, PRESSURE_MAX);
      if (Math.abs(newPressure - pressure) >= 0.01) {
        pressure = roundTwoDecimals(newPressure);
        pressureUpdatedAt = now;
        changed = true;
      }
    }
  }

  return {
    energy,
    pressure,
    energyUpdatedAt,
    pressureUpdatedAt,
    changed,
  };
};

export const syncPlayerEnergyPressure = async (
  supabase: GenericSupabaseClient,
  userId: string,
  player: PlayerEnergyPressure,
) => {
  const passive = applyPassiveRegeneration(player);

  if (passive.changed) {
    await supabase
      .from("players")
      .update({
        energy: Math.min(ENERGY_MAX, passive.energy),
        pressure: Math.min(PRESSURE_MAX, passive.pressure),
        energy_updated_at: passive.energyUpdatedAt.toISOString(),
        pressure_updated_at: passive.pressureUpdatedAt.toISOString(),
      })
      .eq("auth_user_id", userId);
  }

  return {
    energy: Math.min(ENERGY_MAX, passive.energy),
    pressure: Math.min(PRESSURE_MAX, passive.pressure),
    energyUpdatedAt: passive.energyUpdatedAt,
    pressureUpdatedAt: passive.pressureUpdatedAt,
  };
};

