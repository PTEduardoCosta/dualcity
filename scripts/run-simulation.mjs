import { createAdmin, LISBOA_CITY_ID } from "./sim/env.mjs";
import { listSimBots } from "./sim/bot-factory.mjs";
import {
  completeDueMissions,
  evaluateCityGovernance,
  fastForwardBusinessIncome,
  fastForwardMissions,
  loadMissionCatalog,
  rechargeCityBots,
  runBotWave,
  sweepMissionCatalog,
} from "./sim/bot-actions.mjs";
import { captureCitySnapshot, printSnapshot } from "./sim/snapshot.mjs";
import { initLiveReporter, liveReporter } from "./sim/live-reporter.mjs";

const admin = createAdmin();
const cityId = LISBOA_CITY_ID;
const args = process.argv.slice(2);
const extraRounds = Number(
  args.find((arg) => arg.startsWith("--rounds="))?.split("=")[1] ??
    (process.env.SIM_ROUNDS ?? 3),
);

const analyzeCatalogBalance = (catalog) => {
  const group = (alignment) => catalog.filter((m) => m.alignment === alignment);
  const avg = (values) =>
    values.length === 0
      ? 0
      : values.reduce((sum, value) => sum + value, 0) / values.length;

  const law = group("law");
  const crime = group("underworld");
  const neutral = group("neutral");

  return {
    law: {
      count: law.length,
      avgLegalDelta: Math.round(avg(law.map((m) => m.legal_rep_delta))),
      avgCrimeDelta: Math.round(avg(law.map((m) => m.criminal_rep_delta))),
    },
    underworld: {
      count: crime.length,
      avgLegalDelta: Math.round(avg(crime.map((m) => m.legal_rep_delta))),
      avgCrimeDelta: Math.round(avg(crime.map((m) => m.criminal_rep_delta))),
    },
    neutral: {
      count: neutral.length,
      avgLegalDelta: Math.round(avg(neutral.map((m) => m.legal_rep_delta))),
      avgCrimeDelta: Math.round(avg(neutral.map((m) => m.criminal_rep_delta))),
    },
    designBias:
      avg(crime.map((m) => Math.abs(m.criminal_rep_delta))) /
      Math.max(1, avg(law.map((m) => Math.abs(m.legal_rep_delta)))),
  };
};

const bots = await listSimBots(admin);
if (bots.length === 0) {
  console.error("No bots found. Run: npm run sim:seed");
  process.exit(1);
}

const catalog = await loadMissionCatalog(admin);
const catalogBalance = analyzeCatalogBalance(catalog);
const botMeta = bots.map((bot) => ({
  id: bot.id,
  name: bot.display_name,
  alignment:
    bot.strength >= 6 ? "underworld" : bot.intelligence >= 6 ? "law" : "neutral",
}));

const botAlignmentCounts = botMeta.reduce(
  (acc, bot) => {
    acc[bot.alignment] += 1;
    return acc;
  },
  { law: 0, underworld: 0, neutral: 0 },
);

const byAlignment = {
  law: catalog.filter((m) => m.alignment === "law").length,
  underworld: catalog.filter((m) => m.alignment === "underworld").length,
  neutral: catalog.filter((m) => m.alignment === "neutral").length,
};

console.log(`\n🤖 Simulação completa · ${bots.length} bots · ${catalog.length} missões`);
console.log(
  `   Catálogo: lei ${byAlignment.law} · submundo ${byAlignment.underworld} · neutro ${byAlignment.neutral}`,
);
console.log(
  `   Bots: lei ${botAlignmentCounts.law} · submundo ${botAlignmentCounts.underworld} · neutro ${botAlignmentCounts.neutral} · rondas extra ${extraRounds}\n`,
);

const waves = [];
const snapshots = [];

const snap = async (label) => {
  const snapshot = await captureCitySnapshot(admin, cityId, catalog.length);
  snapshots.push({ label, ...snapshot });
  liveReporter.snapshot(snapshot);
  liveReporter.phase(
    label.includes("T0")
      ? "init"
      : label.includes("T1")
        ? "catalog"
        : label.includes("T2")
          ? "rounds"
          : label.includes("T3")
            ? "economy"
            : label.includes("T4")
              ? "done"
              : "running",
    label,
  );
  printSnapshot(label, snapshot);
  return snapshot;
};

initLiveReporter({
  phase: "init",
  message: `Simulação: ${bots.length} bots · ${catalog.length} missões`,
  progress: 0,
  total: 4 + extraRounds,
  metrics: { bots: bots.length, ...botAlignmentCounts },
});

await snap("T0 · Início");

liveReporter.phase("catalog", "A varrer catálogo de missões…", 1, 4 + extraRounds);
const sweep = await sweepMissionCatalog(admin, botMeta, cityId, catalog, {
  onProgress: (current, total) => {
    liveReporter.progress(current, total, `Missão ${current}/${total} do catálogo`);
  },
});
waves.push({
  phase: "catalog_sweep",
  missions: catalog.length,
  instant: sweep.results.filter((r) => r.action === "mission_instant").length,
  started: sweep.results.filter((r) => r.action === "mission_started").length,
  skipped: sweep.results.filter((r) => r.action === "mission_skip").length,
  completed: sweep.completed,
});
await evaluateCityGovernance(admin, cityId);
await snap(`T1 · Catálogo completo (${sweep.completed} operações fechadas)`);

for (let round = 1; round <= extraRounds; round += 1) {
  liveReporter.phase(
    "rounds",
    `Ronda extra ${round}/${extraRounds}`,
    1 + round,
    4 + extraRounds,
  );
  await rechargeCityBots(admin, cityId, botMeta.map((b) => b.id));
  const w = await runBotWave(admin, botMeta, cityId, "missions", {
    onProgress: (current, total) => {
      liveReporter.progress(current, total, `Ronda ${round}: bot ${current}/${total}`);
    },
  });
  await fastForwardMissions(admin, cityId, 60);
  const done = await completeDueMissions(admin, cityId);
  waves.push({ phase: `extra_round_${round}`, missions: w.length, completed: done });
  await evaluateCityGovernance(admin, cityId);
}

await snap(`T2 · Rondas extra de missões`);

liveReporter.phase("economy", "Fase de economia: comprar e recolher", 2 + extraRounds, 4 + extraRounds);
await rechargeCityBots(admin, cityId, botMeta.map((b) => b.id));
const wBuy = await runBotWave(admin, botMeta, cityId, "business_buy", {
  onProgress: (current, total) => {
    liveReporter.progress(current, total, `Compras: bot ${current}/${total}`);
  },
});
await fastForwardBusinessIncome(admin, cityId, 4);
const wCollect = await runBotWave(admin, botMeta, cityId, "business_collect", {
  onProgress: (current, total) => {
    liveReporter.progress(current, total, `Recolhas: bot ${current}/${total}`);
  },
});
waves.push({
  phase: "economy",
  bought: wBuy.filter((r) => r.action === "business_buy").length,
  collected: wCollect.filter((r) => r.action === "collect_ok").length,
});
await snap("T3 · Economia");

liveReporter.phase("elections", "Fase de eleições", 3 + extraRounds, 4 + extraRounds);
await evaluateCityGovernance(admin, cityId);
const wVote = await runBotWave(admin, botMeta, cityId, "vote", {
  onProgress: (current, total) => {
    liveReporter.progress(current, total, `Votos: bot ${current}/${total}`);
  },
});
waves.push({
  phase: "elections",
  votes: wVote.filter((r) => r.action === "vote_cast").length,
});
const govFinal = await evaluateCityGovernance(admin, cityId);
const final = await snap(`T4 · Final · +${govFinal.extraJuntas ?? 0} juntas extra`);

const start = snapshots[0];
const moralityDelta =
  Number(final.city?.morality ?? 0) - Number(start?.city?.morality ?? 0);

const evolution = {
  catalog: { total: catalog.length, ...byAlignment },
  catalogBalance,
  bots: { total: bots.length, ...botAlignmentCounts },
  started: {
    players: start?.players,
    cityLevel: start?.city?.level,
    morality: Number(start?.city?.morality ?? 0),
    economyIndex: Number(start?.city?.economy_index ?? 0),
    missions: start?.missions,
    avgLegalRep: start?.avgLegalRep,
    avgCriminalRep: start?.avgCriminalRep,
    repRatio: start?.repRatio,
  },
  ended: {
    players: final.players,
    cityLevel: final.city?.level,
    morality: Number(final.city?.morality ?? 0),
    moralityDelta: Math.round(moralityDelta * 10) / 10,
    economyIndex: Number(final.city?.economy_index ?? 0),
    clusters: final.clusters.length,
    juntas: final.juntas.length,
    missions: final.missions,
    missionsByAlignment: final.missionsByAlignment,
    uniqueMissionsRun: final.uniqueMissionsRun,
    avgWealth: final.avgWealth,
    avgLegalRep: final.avgLegalRep,
    avgCriminalRep: final.avgCriminalRep,
    repRatio: final.repRatio,
    avgPressure: final.avgPressure,
    activeBusinesses: final.activeBusinesses,
    openElections: final.elections.filter((e) => e.status === "open").length,
    triggers: final.unlockTriggers,
  },
  balance: {
    repRatioEnd: final.repRatio,
    crimeMissionShare:
      final.missions.total > 0
        ? Math.round(
            ((final.missionsByAlignment?.underworld ?? 0) / final.missions.total) *
              100,
          )
        : 0,
    lawMissionShare:
      final.missions.total > 0
        ? Math.round(
            ((final.missionsByAlignment?.law ?? 0) / final.missions.total) * 100,
          )
        : 0,
    designBias: Math.round(catalogBalance.designBias * 100) / 100,
    verdict:
      (final.repRatio ?? 0) > 1.5
        ? "crime_heavy"
        : (final.repRatio ?? 0) < 0.67
          ? "law_heavy"
          : "balanced",
  },
  waves,
};

console.log("\n=== EVOLUÇÃO DO JOGO ===");
console.log(JSON.stringify(evolution, null, 2));

console.log("\n=== DIAGNÓSTICO DE EQUILÍBRIO ===");
console.log(
  `Bias de design (delta crime / delta lei): ${evolution.balance.designBias}x`,
);
console.log(
  `Execução: ${evolution.balance.lawMissionShare}% lei · ${evolution.balance.crimeMissionShare}% crime`,
);
console.log(
  `Moralidade: ${evolution.started.morality} → ${evolution.ended.morality} (${moralityDelta >= 0 ? "+" : ""}${moralityDelta.toFixed(1)})`,
);
console.log(`Veredito: ${evolution.balance.verdict}`);

liveReporter.finish(
  `Concluído · ${final.players} jogadores · ratio ${final.repRatio ?? "?"}x · moralidade ${evolution.ended.morality}`,
);
