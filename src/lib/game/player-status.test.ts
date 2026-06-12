import { describe, expect, it } from "vitest";

import {
  applyPassiveRegeneration,
  ENERGY_MAX,
  PRESSURE_MAX,
} from "@/lib/game/player-status";

const buildPlayer = (energy: number, pressure: number) => ({
  energy,
  energy_updated_at: new Date("2025-01-01T00:00:00Z").toISOString(),
  pressure,
  pressure_updated_at: new Date("2025-01-01T00:00:00Z").toISOString(),
});

describe("applyPassiveRegeneration", () => {
  it("regenerates energy over time", () => {
    const player = buildPlayer(80, 0);
    const now = new Date("2025-01-01T01:30:00Z"); // 1.5h

    const result = applyPassiveRegeneration(player, now);

    // 10 pts/hora => +15, limitado a 95
    expect(result.energy).toBeCloseTo(95);
    expect(result.pressure).toBe(0);
    expect(result.changed).toBe(true);
  });

  it("decays pressure over time", () => {
    const player = buildPlayer(ENERGY_MAX, 40);
    const now = new Date("2025-01-01T02:00:00Z"); // 2h

    const result = applyPassiveRegeneration(player, now);

    // -5 pts/hora => -10 -> 30
    expect(result.pressure).toBeCloseTo(30);
    expect(result.energy).toBe(ENERGY_MAX);
    expect(result.changed).toBe(true);
  });

  it("clamps energy and pressure within bounds", () => {
    const player = buildPlayer(99, PRESSURE_MAX);
    const now = new Date("2025-01-01T10:00:00Z"); // 10h

    const result = applyPassiveRegeneration(player, now);

    expect(result.energy).toBe(ENERGY_MAX);
  expect(result.pressure).toBeCloseTo(50);
  });
});

