import { clamp } from "@/lib/game/math";

/** Ronda completa: 3 semanas (21 dias), incluindo countdown nos últimos 3 dias. */
export const DEFAULT_SEASON_DURATION_DAYS = 21;
export const DEFAULT_EPOCH_LENGTH_DAYS = 3;
export const DEFAULT_COUNTDOWN_DAYS = 3;
export const DEFAULT_PLAY_PHASE_DAYS =
  DEFAULT_SEASON_DURATION_DAYS - DEFAULT_COUNTDOWN_DAYS;

export type SeasonRow = {
  id: string;
  code: string;
  name: string;
  tagline: string;
  duration_days: number;
  epoch_length_days: number;
  countdown_days: number;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
};

export type EpochRow = {
  id: string;
  season_id: string;
  ordinal: number;
  code: string;
  name: string;
  theme_title: string;
  theme_subtitle: string;
  narrator_intro: string;
  teaches: string;
  dilemma_teaser: string;
  day_offset: number;
  duration_days: number;
};

export type SeasonPhase = "active" | "countdown" | "ended" | "upcoming";

export type SeasonTimeline = {
  phase: SeasonPhase;
  seasonDay: number;
  daysUntilCountdown: number;
  daysUntilEnd: number;
  countdownDay: number | null;
  progressPercent: number;
};

export type ResolvedSeasonState = {
  season: SeasonRow;
  epochs: EpochRow[];
  timeline: SeasonTimeline;
  currentEpoch: EpochRow | null;
};

const MS_PER_DAY = 86_400_000;

const startOfUtcDay = (date: Date) =>
  Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

export const resolveSeasonTimeline = (
  season: Pick<
    SeasonRow,
    "starts_at" | "ends_at" | "duration_days" | "countdown_days"
  >,
  now = new Date(),
): SeasonTimeline => {
  const startMs = startOfUtcDay(new Date(season.starts_at));
  const endMs = startOfUtcDay(new Date(season.ends_at));
  const nowMs = startOfUtcDay(now);

  const playDays = season.duration_days - season.countdown_days;

  if (nowMs < startMs) {
    const daysUntilStart = Math.ceil((startMs - nowMs) / MS_PER_DAY);
    return {
      phase: "upcoming",
      seasonDay: 0,
      daysUntilCountdown: daysUntilStart + playDays,
      daysUntilEnd: daysUntilStart + season.duration_days,
      countdownDay: null,
      progressPercent: 0,
    };
  }

  if (nowMs >= endMs) {
    return {
      phase: "ended",
      seasonDay: season.duration_days,
      daysUntilCountdown: 0,
      daysUntilEnd: 0,
      countdownDay: null,
      progressPercent: 100,
    };
  }

  const seasonDay = Math.floor((nowMs - startMs) / MS_PER_DAY) + 1;
  const daysUntilEnd = Math.max(
    1,
    Math.ceil((endMs - nowMs) / MS_PER_DAY),
  );

  if (seasonDay > playDays) {
    const countdownDay = seasonDay - playDays;
    return {
      phase: "countdown",
      seasonDay,
      daysUntilCountdown: 0,
      daysUntilEnd,
      countdownDay,
      progressPercent: clamp(
        Math.round((seasonDay / season.duration_days) * 100),
        0,
        100,
      ),
    };
  }

  const daysUntilCountdown = playDays - seasonDay + 1;

  return {
    phase: "active",
    seasonDay,
    daysUntilCountdown,
    daysUntilEnd,
    countdownDay: null,
    progressPercent: clamp(
      Math.round((seasonDay / season.duration_days) * 100),
      0,
      100,
    ),
  };
};

export const resolveCurrentEpoch = (
  epochs: EpochRow[],
  seasonDay: number,
  phase: SeasonPhase,
): EpochRow | null => {
  if (phase !== "active" || seasonDay <= 0) {
    return null;
  }

  const dayIndex = seasonDay - 1;

  return (
    epochs.find(
      (epoch) =>
        dayIndex >= epoch.day_offset &&
        dayIndex < epoch.day_offset + epoch.duration_days,
    ) ?? epochs[epochs.length - 1] ?? null
  );
};

export const buildSeasonState = (
  season: SeasonRow,
  epochs: EpochRow[],
  now = new Date(),
): ResolvedSeasonState => {
  const sortedEpochs = [...epochs].sort((a, b) => a.ordinal - b.ordinal);
  const timeline = resolveSeasonTimeline(season, now);
  const currentEpoch = resolveCurrentEpoch(
    sortedEpochs,
    timeline.seasonDay,
    timeline.phase,
  );

  return {
    season,
    epochs: sortedEpochs,
    timeline,
    currentEpoch,
  };
};

export const formatSeasonPhaseLabel = (timeline: SeasonTimeline) => {
  if (timeline.phase === "upcoming") {
    return "A ronda ainda não começou";
  }

  if (timeline.phase === "ended") {
    return "Ronda terminada";
  }

  if (timeline.phase === "countdown") {
    return `Countdown · dia ${timeline.countdownDay} de ${DEFAULT_COUNTDOWN_DAYS}`;
  }

  return `Dia ${timeline.seasonDay} da ronda`;
};
