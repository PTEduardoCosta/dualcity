import { describe, expect, it } from "vitest";

import {
  canStartMission,
  computeCreditReward,
  computeSuccessChance,
  filterAvailableActions,
  isMissionDue,
  parseActionLevel,
  resolveMaxMissionLevel,
  rollActionSuccess,
  splitActionsByDuration,
  type ActionLogRow,
  type ActionTypeRow,
} from "@/lib/game/actions";

const action = (
  overrides: Partial<ActionTypeRow> & Pick<ActionTypeRow, "code">,
): ActionTypeRow => ({
  id: "a1",
  name: "Test",
  description: null,
  alignment: "neutral",
  risk_level: 2,
  energy_cost: 5,
  pressure_delta: 2,
  legal_rep_delta: 0,
  criminal_rep_delta: 0,
  duration_minutes: 15,
  ...overrides,
});

describe("parseActionLevel", () => {
  it("reads level suffix from code", () => {
    expect(parseActionLevel("civic_outreach_lvl2")).toBe(2);
    expect(parseActionLevel("no_level")).toBe(1);
  });
});

describe("filterAvailableActions", () => {
  const catalog = [
    action({ id: "1", code: "civic_outreach_lvl1" }),
    action({ id: "2", code: "public_tender_lvl2" }),
    action({ id: "3", code: "cyber_heist_lvl3" }),
  ];

  it("caps by city level and epoch ordinal", () => {
    const maxLevel = resolveMaxMissionLevel(2, 1);
    expect(maxLevel).toBe(1);

    const filtered = filterAvailableActions(catalog, {
      cityLevel: 2,
      cityMorality: 50,
      epochOrdinal: 1,
    });

    expect(filtered.map((row) => row.code)).toEqual(["civic_outreach_lvl1"]);
  });

  it("filters by alignment tab", () => {
    const filtered = filterAvailableActions(
      [
        action({ id: "1", code: "law_lvl1", alignment: "law" }),
        action({ id: "2", code: "crime_lvl1", alignment: "underworld" }),
      ],
      {
        cityLevel: 3,
        cityMorality: 50,
        epochOrdinal: 3,
        alignment: "law",
      },
    );

    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.alignment).toBe("law");
  });
});

describe("splitActionsByDuration", () => {
  it("separates quick and operation missions", () => {
    const split = splitActionsByDuration([
      action({ code: "quick_lvl1", duration_minutes: 0 }),
      action({ code: "op_lvl2", duration_minutes: 30 }),
    ]);

    expect(split.quick).toHaveLength(1);
    expect(split.operations).toHaveLength(1);
  });
});

describe("canStartMission", () => {
  it("blocks when resting or another mission is active", () => {
    const mission = action({ code: "test_lvl1", energy_cost: 4 });

    expect(
      canStartMission(
        { energy: 10, restLocked: true, activeLog: null },
        mission,
      ).ok,
    ).toBe(false);

    expect(
      canStartMission(
        {
          energy: 10,
          restLocked: false,
          activeLog: { status: "running" } as ActionLogRow,
        },
        mission,
      ).ok,
    ).toBe(false);
  });
});

describe("mission outcomes", () => {
  it("computes bounded success chance", () => {
    const chance = computeSuccessChance(
      action({ code: "risky_lvl3", risk_level: 5 }),
      { intelligence: 10, strength: 0, charisma: 0 },
      0.5,
    );

    expect(chance).toBeGreaterThanOrEqual(0.12);
    expect(chance).toBeLessThanOrEqual(0.92);
  });

  it("awards credits only on success", () => {
    const type = action({ code: "pay_lvl1", energy_cost: 6, risk_level: 2 });
    expect(computeCreditReward(type, true)).toBeGreaterThan(0);
    expect(computeCreditReward(type, false)).toBe(0);
  });

  it("detects due running missions", () => {
    const executedAt = new Date(Date.now() - 20 * 60_000).toISOString();
    const log: ActionLogRow = {
      id: "l1",
      player_id: "p1",
      action_type_id: "a1",
      city_id: null,
      status: "running",
      success: null,
      reward_credits: 0,
      pressure_after: null,
      energy_after: null,
      executed_at: executedAt,
      completed_at: null,
    };

    expect(
      isMissionDue(log, action({ code: "timed_lvl1", duration_minutes: 15 })),
    ).toBe(true);
  });

  it("respects deterministic roll for success", () => {
    const type = action({ code: "safe_lvl1", risk_level: 1 });
    expect(
      rollActionSuccess(
        type,
        { intelligence: 8, strength: 8, charisma: 8 },
        0,
      ),
    ).toBe(true);
    expect(
      rollActionSuccess(
        type,
        { intelligence: 0, strength: 0, charisma: 0 },
        0.99,
      ),
    ).toBe(false);
  });
});
