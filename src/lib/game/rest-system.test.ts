import { describe, expect, it } from "vitest";

import { resolveRestOutcome } from "@/lib/game/rest-system";

describe("resolveRestOutcome", () => {
  const base = {
    energy: 60,
    pressure: 40,
    wealth: 500,
    addiction: 0,
    cityMorality: 60,
    restCooldownUntil: null,
    restLockedUntil: null,
    now: new Date("2026-06-12T12:00:00Z"),
  };

  it("blocks actions while rest lock is active", () => {
    const result = resolveRestOutcome({
      ...base,
      kind: "bar",
      restLockedUntil: "2026-06-12T13:00:00Z",
    });

    expect(result.ok).toBe(false);
  });

  it("applies home rest with robbery risk in dangerous cities", () => {
    const result = resolveRestOutcome({
      ...base,
      kind: "home",
      cityMorality: 30,
      roll: 0.1,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.pressure).toBe(38);
      expect(result.wealth).toBe(500);
      expect(result.restLockedUntil).toBe("2026-06-12T12:30:00.000Z");
    }
  });

  it("charges wealth for bar rest", () => {
    const result = resolveRestOutcome({
      ...base,
      kind: "bar",
      roll: 1,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.wealth).toBe(350);
      expect(result.pressure).toBe(20);
      expect(result.energy).toBe(63);
      expect(result.addiction).toBe(2);
    }
  });

  it("rejects bar rest without enough wealth", () => {
    const result = resolveRestOutcome({
      ...base,
      kind: "bar",
      wealth: 100,
    });

    expect(result.ok).toBe(false);
  });

  it("stimulant bypasses cooldown but increases pressure", () => {
    const result = resolveRestOutcome({
      ...base,
      kind: "stimulant",
      restCooldownUntil: "2026-06-12T13:00:00Z",
      roll: 1,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.energy).toBe(75);
      expect(result.pressure).toBe(52);
      expect(result.wealth).toBe(420);
      expect(result.restCooldownUntil).toBe("2026-06-12T13:00:00Z");
    }
  });
});
