export const CLUSTER_MAX_SIZE = 8;
export const CLUSTER_ACTIVE_THRESHOLD = 3;
export const CLUSTER_MERGE_MIN_ACTIVE = 5;
export const CLUSTER_MIN_AGE_DAYS = 3;
export const CITY_LEVEL_2_THRESHOLD = 12;

export type ClusterStatus = "forming" | "active" | "merge_pending" | "merged";
export type JuntaStatus = "forming" | "active";

export type ClusterRow = {
  id: string;
  city_id: string;
  code: string;
  name: string;
  status: ClusterStatus;
  active_players: number;
  merged_into_junta_id: string | null;
  created_at: string;
  player_count?: number;
};

export type JuntaRow = {
  id: string;
  city_id: string;
  code: string;
  name: string;
  status: JuntaStatus;
  active_players: number;
  created_at: string;
  player_count?: number;
};

export type CityUnlockEventRow = {
  id: string;
  city_id: string;
  trigger_code: string;
  fired_at: string;
  metadata: Record<string, unknown>;
};

export type MergeCandidate = {
  clusterA: ClusterRow;
  clusterB: ClusterRow;
};

const MS_PER_DAY = 86_400_000;

export const countCityPlayers = (count: number) => count;

export const resolveClusterStatus = (
  playerCount: number,
  currentStatus: ClusterStatus,
): ClusterStatus => {
  if (currentStatus === "merged" || currentStatus === "merge_pending") {
    return currentStatus;
  }

  return playerCount >= CLUSTER_ACTIVE_THRESHOLD ? "active" : "forming";
};

export const isClusterMature = (
  cluster: Pick<ClusterRow, "player_count" | "active_players" | "created_at">,
  now = new Date(),
): boolean => {
  const players = cluster.player_count ?? cluster.active_players;
  if (players < CLUSTER_MERGE_MIN_ACTIVE) {
    return false;
  }

  const ageMs = now.getTime() - new Date(cluster.created_at).getTime();
  return ageMs >= CLUSTER_MIN_AGE_DAYS * MS_PER_DAY;
};

export const pickClusterForAssignment = (
  clusters: ClusterRow[],
): ClusterRow | null => {
  const openClusters = clusters.filter(
    (cluster) =>
      (cluster.status === "forming" || cluster.status === "active") &&
      (cluster.player_count ?? cluster.active_players) < CLUSTER_MAX_SIZE,
  );

  if (openClusters.length === 0) {
    return null;
  }

  return [...openClusters].sort((a, b) => {
    const aCount = a.player_count ?? a.active_players;
    const bCount = b.player_count ?? b.active_players;
    if (aCount !== bCount) {
      return aCount - bCount;
    }

    return (
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
  })[0];
};

export const findMergePair = (clusters: ClusterRow[], now = new Date()) => {
  const mature = clusters.filter(
    (cluster) =>
      (cluster.status === "forming" || cluster.status === "active") &&
      isClusterMature(cluster, now),
  );

  if (mature.length < 2) {
    return null;
  }

  const sorted = [...mature].sort((a, b) => {
    const aCount = a.player_count ?? a.active_players;
    const bCount = b.player_count ?? b.active_players;
    return bCount - aCount;
  });

  return {
    clusterA: sorted[0],
    clusterB: sorted[1],
  } satisfies MergeCandidate;
};

export const resolveCityLevel = (activePlayers: number): number => {
  if (activePlayers >= 500) return 6;
  if (activePlayers >= 200) return 5;
  if (activePlayers >= 80) return 4;
  if (activePlayers >= 30) return 3;
  if (activePlayers >= CITY_LEVEL_2_THRESHOLD) return 2;
  return 1;
};

export type GovernanceTriggerResult = {
  cityLevel: number;
  shouldMerge: boolean;
  mergePair: MergeCandidate | null;
  triggers: string[];
};

export const evaluateGovernanceTriggers = (
  cityPlayerCount: number,
  clusters: ClusterRow[],
  existingTriggers: string[],
  now = new Date(),
): GovernanceTriggerResult => {
  const cityLevel = resolveCityLevel(cityPlayerCount);
  const mergePair = findMergePair(clusters, now);
  const triggers: string[] = [];

  if (cityPlayerCount >= 1 && !existingTriggers.includes("T01_cluster_assign")) {
    triggers.push("T01_cluster_assign");
  }

  const matureClusters = clusters.filter((cluster) => isClusterMature(cluster, now));
  if (
    matureClusters.length >= 1 &&
    !existingTriggers.includes("T02_cluster_mature")
  ) {
    triggers.push("T02_cluster_mature");
  }

  if (cityLevel >= 2 && !existingTriggers.includes("T03_city_level_2")) {
    triggers.push("T03_city_level_2");
  }

  if (mergePair && !existingTriggers.includes("T04_junta_formed")) {
    triggers.push("T04_junta_formed");
  }

  return {
    cityLevel,
    shouldMerge: Boolean(mergePair) && cityLevel >= 2,
    mergePair,
    triggers,
  };
};

export const buildJuntaName = (clusterA: ClusterRow, clusterB: ClusterRow) =>
  `Junta ${clusterA.name} + ${clusterB.name}`;

export const buildJuntaCode = (clusterA: ClusterRow, clusterB: ClusterRow) =>
  `junta_${clusterA.code}_${clusterB.code}`.slice(0, 60);

export type PlayerGovernanceState = {
  cluster: ClusterRow | null;
  junta: JuntaRow | null;
  cityLevel: number;
  cityPlayerCount: number;
  unlockEvents: CityUnlockEventRow[];
  mergePending: boolean;
};

export const formatGovernancePhaseLabel = (state: PlayerGovernanceState) => {
  if (state.junta) {
    return `Junta ativa · ${state.junta.name}`;
  }

  if (state.cluster?.status === "merged") {
    return "Bairro fundido — junta em formação";
  }

  if (state.mergePending) {
    return "Fusão de bairros iminente";
  }

  if (state.cluster) {
    return `Bairro · ${state.cluster.name}`;
  }

  return "Sem bairro atribuído";
};
