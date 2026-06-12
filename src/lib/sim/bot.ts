export type BotAlignment = "law" | "underworld" | "neutral";

export type BotPlayer = {
  intelligence: number;
  strength: number;
  charisma: number;
};

export const alignmentFromStats = (player: BotPlayer): BotAlignment => {
  if (player.strength >= 6) return "underworld";
  if (player.intelligence >= 6) return "law";
  return "neutral";
};

export const computeBotSuccessChance = (
  riskLevel: number,
  alignment: BotAlignment,
  player: BotPlayer,
) => {
  const base = 0.62 - riskLevel * 0.08;
  const bonus =
    alignment === "law"
      ? player.intelligence * 0.025
      : alignment === "underworld"
        ? player.strength * 0.025
        : player.charisma * 0.02;

  return Math.min(0.92, Math.max(0.12, base + bonus));
};

export type WaveResult = { action: string };

export const summarizeWave = (results: WaveResult[]) => {
  const counts: Record<string, number> = {};
  for (const result of results) {
    counts[result.action] = (counts[result.action] ?? 0) + 1;
  }
  return counts;
};

export const SIM_WAVES = [
  "missions",
  "missions",
  "business_buy",
  "business_collect",
  "vote",
  "missions",
] as const;

export const cityLevelFromPlayers = (count: number) => {
  if (count >= 500) return 6;
  if (count >= 200) return 5;
  if (count >= 80) return 4;
  if (count >= 30) return 3;
  if (count >= 12) return 2;
  return 1;
};
