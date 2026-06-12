import { describe, expect, it } from "vitest";

import {
  computeCandidateScore,
  computeInvestmentMultiplier,
  computeVoteWeight,
  isLateElectionPhase,
  resolveElectionWinner,
  type ElectionCandidateRow,
} from "@/lib/game/elections";

const candidate = (
  overrides: Partial<ElectionCandidateRow> & Pick<ElectionCandidateRow, "id" | "player_id">,
): ElectionCandidateRow => ({
  election_id: "e1",
  display_name: "Ana",
  is_outsider: true,
  vote_points: 0,
  influence_points: 0,
  investment_points: 0,
  investment_pool: 0,
  ...overrides,
});

describe("computeCandidateScore", () => {
  it("caps investment bonus and adds outsider bonus", () => {
    const score = computeCandidateScore({
      votePoints: 4,
      influencePoints: 6,
      investmentPool: 420,
      isOutsider: true,
    });

    expect(score).toBe(4 + 6 + 8 + 3);
  });
});

describe("resolveElectionWinner", () => {
  it("allows outsider upset with influence and investments", () => {
    const winner = resolveElectionWinner([
      candidate({
        id: "c1",
        player_id: "p1",
        display_name: "Titular",
        is_outsider: false,
        vote_points: 5,
        influence_points: 3,
        investment_pool: 100,
      }),
      candidate({
        id: "c2",
        player_id: "p2",
        display_name: "Bruno",
        is_outsider: true,
        vote_points: 4,
        influence_points: 8,
        investment_pool: 150,
      }),
    ]);

    expect(winner?.player_id).toBe("p2");
  });
});

describe("election phase helpers", () => {
  it("doubles vote weight in late phase", () => {
    const closesAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const locksAt = new Date(Date.now() - 60 * 1000).toISOString();

    expect(isLateElectionPhase(closesAt, locksAt)).toBe(true);
    expect(computeVoteWeight(closesAt, locksAt)).toBe(2);
  });

  it("uses higher payout for outsiders", () => {
    expect(computeInvestmentMultiplier(true)).toBe(3);
    expect(computeInvestmentMultiplier(false)).toBe(2);
  });
});
