import { describe, expect, it } from "vitest";

import {
  buildJuntaCode,
  buildJuntaName,
  evaluateGovernanceTriggers,
  findMergePair,
  isClusterMature,
  pickClusterForAssignment,
  resolveCityLevel,
  resolveClusterStatus,
  type ClusterRow,
} from "@/lib/game/governance";

const daysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString();

const baseCluster = (
  overrides: Partial<ClusterRow> & Pick<ClusterRow, "id" | "code" | "name">,
): ClusterRow => ({
  city_id: "city-1",
  status: "forming",
  active_players: 0,
  merged_into_junta_id: null,
  created_at: daysAgo(4),
  player_count: 0,
  ...overrides,
});

describe("resolveClusterStatus", () => {
  it("marks cluster active from 3 players", () => {
    expect(resolveClusterStatus(3, "forming")).toBe("active");
    expect(resolveClusterStatus(2, "forming")).toBe("forming");
  });
});

describe("pickClusterForAssignment", () => {
  it("picks the least populated open cluster", () => {
    const clusters = [
      baseCluster({ id: "a", code: "b1", name: "Bairro 1", player_count: 7 }),
      baseCluster({ id: "b", code: "b2", name: "Bairro 2", player_count: 2 }),
      baseCluster({ id: "c", code: "b3", name: "Bairro 3", player_count: 5 }),
    ];

    expect(pickClusterForAssignment(clusters)?.id).toBe("b");
  });

  it("returns null when all clusters are full", () => {
    const clusters = [
      baseCluster({ id: "a", code: "b1", name: "Bairro 1", player_count: 8 }),
    ];

    expect(pickClusterForAssignment(clusters)).toBeNull();
  });
});

describe("isClusterMature", () => {
  it("requires 5 players and 3 days", () => {
    const mature = baseCluster({
      id: "a",
      code: "b1",
      name: "Bairro 1",
      player_count: 5,
      created_at: daysAgo(4),
    });
    const young = baseCluster({
      id: "b",
      code: "b2",
      name: "Bairro 2",
      player_count: 5,
      created_at: daysAgo(1),
    });

    expect(isClusterMature(mature)).toBe(true);
    expect(isClusterMature(young)).toBe(false);
  });
});

describe("findMergePair", () => {
  it("returns two mature clusters when available", () => {
    const clusters = [
      baseCluster({
        id: "a",
        code: "b1",
        name: "Bairro 1",
        player_count: 6,
        status: "active",
      }),
      baseCluster({
        id: "b",
        code: "b2",
        name: "Bairro 2",
        player_count: 5,
        status: "active",
      }),
      baseCluster({
        id: "c",
        code: "b3",
        name: "Bairro 3",
        player_count: 2,
      }),
    ];

    const pair = findMergePair(clusters);
    expect(pair?.clusterA.id).toBe("a");
    expect(pair?.clusterB.id).toBe("b");
  });
});

describe("resolveCityLevel", () => {
  it("unlocks level 2 at 12 players", () => {
    expect(resolveCityLevel(11)).toBe(1);
    expect(resolveCityLevel(12)).toBe(2);
    expect(resolveCityLevel(30)).toBe(3);
  });
});

describe("evaluateGovernanceTriggers", () => {
  it("flags junta merge at city level 2", () => {
    const clusters = [
      baseCluster({
        id: "a",
        code: "b1",
        name: "Bairro 1",
        player_count: 6,
        status: "active",
      }),
      baseCluster({
        id: "b",
        code: "b2",
        name: "Bairro 2",
        player_count: 6,
        status: "active",
      }),
    ];

    const result = evaluateGovernanceTriggers(12, clusters, []);
    expect(result.cityLevel).toBe(2);
    expect(result.shouldMerge).toBe(true);
    expect(result.triggers).toContain("T03_city_level_2");
    expect(result.triggers).toContain("T04_junta_formed");
  });

  it("does not repeat unlock triggers", () => {
    const result = evaluateGovernanceTriggers(12, [], [
      "T03_city_level_2",
      "T04_junta_formed",
    ]);

    expect(result.triggers).not.toContain("T03_city_level_2");
    expect(result.triggers).not.toContain("T04_junta_formed");
  });
});

describe("junta naming", () => {
  it("builds readable junta labels", () => {
    const a = baseCluster({ id: "a", code: "b1", name: "Bairro 1" });
    const b = baseCluster({ id: "b", code: "b2", name: "Bairro 2" });

    expect(buildJuntaName(a, b)).toBe("Junta Bairro 1 + Bairro 2");
    expect(buildJuntaCode(a, b)).toBe("junta_b1_b2");
  });
});
