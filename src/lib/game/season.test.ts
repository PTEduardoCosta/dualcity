import { describe, expect, it } from "vitest";

import {
  buildSeasonState,
  resolveSeasonTimeline,
  type SeasonRow,
} from "@/lib/game/season";

const baseSeason: SeasonRow = {
  id: "season-1",
  code: "arrival_s1",
  name: "Chegada à Cidade",
  tagline: "Test",
  duration_days: 21,
  epoch_length_days: 3,
  countdown_days: 3,
  starts_at: "2026-06-01T00:00:00.000Z",
  ends_at: "2026-06-22T00:00:00.000Z",
  is_active: true,
};

const epochs = [
  {
    id: "e1",
    season_id: "season-1",
    ordinal: 1,
    code: "neighborhood",
    name: "O Bairro",
    theme_title: "Quem és nesta rua?",
    theme_subtitle: "Intro",
    narrator_intro: "Chegaste.",
    teaches: "Energia",
    dilemma_teaser: "Barulho na travessa",
    day_offset: 0,
    duration_days: 3,
  },
  {
    id: "e2",
    season_id: "season-1",
    ordinal: 2,
    code: "survival",
    name: "Sobrevivência",
    theme_title: "A cidade custa caro",
    theme_subtitle: "Economia",
    narrator_intro: "Aluguer.",
    teaches: "Créditos",
    dilemma_teaser: "Trabalho na sombra",
    day_offset: 3,
    duration_days: 3,
  },
];

describe("resolveSeasonTimeline", () => {
  it("marks day 1 as active epoch window", () => {
    const timeline = resolveSeasonTimeline(
      baseSeason,
      new Date("2026-06-01T12:00:00.000Z"),
    );

    expect(timeline.phase).toBe("active");
    expect(timeline.seasonDay).toBe(1);
    expect(timeline.daysUntilCountdown).toBe(18);
  });

  it("enters countdown on day 19", () => {
    const timeline = resolveSeasonTimeline(
      baseSeason,
      new Date("2026-06-19T12:00:00.000Z"),
    );

    expect(timeline.phase).toBe("countdown");
    expect(timeline.countdownDay).toBe(1);
    expect(timeline.daysUntilEnd).toBe(3);
  });

  it("ends after 21 days", () => {
    const timeline = resolveSeasonTimeline(
      baseSeason,
      new Date("2026-06-22T00:00:00.000Z"),
    );

    expect(timeline.phase).toBe("ended");
  });
});

describe("buildSeasonState", () => {
  it("resolves epoch 2 on season day 4", () => {
    const state = buildSeasonState(
      baseSeason,
      epochs,
      new Date("2026-06-04T10:00:00.000Z"),
    );

    expect(state.timeline.seasonDay).toBe(4);
    expect(state.currentEpoch?.code).toBe("survival");
  });
});
