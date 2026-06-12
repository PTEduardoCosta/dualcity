import { createAdmin, LISBOA_CITY_ID } from "./sim/env.mjs";
import { listSimBots } from "./sim/bot-factory.mjs";
import {
  botRunMission,
  completeDueMissions,
  evaluateCityGovernance,
  fastForwardBusinessIncome,
  fastForwardMissions,
  runBotWave,
} from "./sim/bot-actions.mjs";
import { captureCitySnapshot, printSnapshot } from "./sim/snapshot.mjs";

const admin = createAdmin();
const cityId = LISBOA_CITY_ID;

const bots = await listSimBots(admin);
if (bots.length === 0) {
  console.error("No bots found. Run: npm run sim:seed");
  process.exit(1);
}

const botMeta = bots.map((bot) => ({
  id: bot.id,
  name: bot.display_name,
  alignment:
    bot.strength >= 6 ? "underworld" : bot.intelligence >= 6 ? "law" : "neutral",
}));

const waves = [];
const snapshots = [];

const snap = async (label) => {
  const snapshot = await captureCitySnapshot(admin, cityId);
  snapshots.push({ label, ...snapshot });
  printSnapshot(label, snapshot);
  return snapshot;
};

console.log(`\n🤖 Simulação com ${bots.length} bots em Lisboa\n`);

await snap("T0 · Estado inicial");

// Wave 1: instant missions
const w1 = await runBotWave(admin, botMeta, cityId, "missions");
waves.push({ wave: 1, type: "missions_instant", results: w1 });
const gov1 = await evaluateCityGovernance(admin, cityId);
await snap(`T1 · Missões rápidas (triggers: ${gov1.applied.join(", ") || "—"})`);

// Wave 2: timed missions
const w2 = await runBotWave(admin, botMeta, cityId, "missions");
const fastMissions = await fastForwardMissions(admin, cityId, 45);
const completed = await completeDueMissions(admin, cityId);
waves.push({
  wave: 2,
  type: "missions_timed",
  started: w2.filter((r) => r.action === "mission_started").length,
  fastForwarded: fastMissions,
  completed,
});
const gov2 = await evaluateCityGovernance(admin, cityId);
await snap(`T2 · Operações longas (${completed} concluídas)`);

// Wave 3: buy businesses
const w3 = await runBotWave(admin, botMeta, cityId, "business_buy");
waves.push({
  wave: 3,
  type: "business_buy",
  bought: w3.filter((r) => r.action === "business_buy").length,
});
await snap("T3 · Compra de negócios");

// Wave 4: time passes + collect income
const fastBiz = await fastForwardBusinessIncome(admin, cityId, 3);
const w4 = await runBotWave(admin, botMeta, cityId, "business_collect");
waves.push({
  wave: 4,
  type: "business_collect",
  fastForwarded: fastBiz,
  collected: w4.filter((r) => r.action === "collect_ok").length,
  seized: w4.filter((r) => r.action === "collect_seized").length,
});
const gov4 = await evaluateCityGovernance(admin, cityId);
await snap(`T4 · Rendimento (${gov4.applied.join(", ") || "sem novos triggers"})`);

// Wave 5: elections
const w5 = await runBotWave(admin, botMeta, cityId, "vote");
waves.push({
  wave: 5,
  type: "vote",
  votes: w5.filter((r) => r.action === "vote_cast").length,
});
await snap("T5 · Eleições");

// Wave 6: second mission round + governance
const w6 = await runBotWave(admin, botMeta, cityId, "missions");
await completeDueMissions(admin, cityId);
const gov6 = await evaluateCityGovernance(admin, cityId);
waves.push({ wave: 6, type: "missions_round2", results: w6 });
const final = await snap(`T6 · Final (nível cidade ${gov6.cityLevel})`);

const evolution = {
  started: {
    players: snapshots[0]?.players,
    cityLevel: snapshots[0]?.city?.level,
    clusters: snapshots[0]?.clusters.length,
    juntas: snapshots[0]?.juntas.length,
    triggers: snapshots[0]?.unlockTriggers,
  },
  ended: {
    players: final.players,
    cityLevel: final.city?.level,
    clusters: final.clusters.length,
    juntas: final.juntas.length,
    triggers: final.unlockTriggers,
    avgWealth: final.avgWealth,
    missions: final.missions,
    activeBusinesses: final.activeBusinesses,
    openElections: final.elections.filter((e) => e.status === "open").length,
  },
  waves,
};

console.log("\n=== RESUMO DA EVOLUÇÃO ===");
console.log(JSON.stringify(evolution, null, 2));
