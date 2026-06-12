import { describe, expect, it } from "vitest";

import {
  alignmentFromStats,
  cityLevelFromPlayers,
  computeBotSuccessChance,
  summarizeWave,
} from "@/lib/sim/bot";

describe("alignmentFromStats", () => {
  it("maps high strength to underworld", () => {
    expect(alignmentFromStats({ intelligence: 2, strength: 7, charisma: 1 })).toBe(
      "underworld",
    );
  });

  it("maps high intelligence to law", () => {
    expect(alignmentFromStats({ intelligence: 7, strength: 2, charisma: 1 })).toBe(
      "law",
    );
  });
});

describe("computeBotSuccessChance", () => {
  it("rewards matching attributes", () => {
    const law = computeBotSuccessChance(2, "law", {
      intelligence: 8,
      strength: 1,
      charisma: 1,
    });
    const weak = computeBotSuccessChance(2, "law", {
      intelligence: 1,
      strength: 1,
      charisma: 1,
    });

    expect(law).toBeGreaterThan(weak);
  });
});

describe("cityLevelFromPlayers", () => {
  it("unlocks level 2 at 12 players", () => {
    expect(cityLevelFromPlayers(11)).toBe(1);
    expect(cityLevelFromPlayers(12)).toBe(2);
    expect(cityLevelFromPlayers(15)).toBe(2);
  });
});

describe("summarizeWave", () => {
  it("counts action types", () => {
    const summary = summarizeWave([
      { action: "mission_instant" },
      { action: "mission_instant" },
      { action: "mission_skip" },
    ]);

    expect(summary.mission_instant).toBe(2);
    expect(summary.mission_skip).toBe(1);
  });
});
