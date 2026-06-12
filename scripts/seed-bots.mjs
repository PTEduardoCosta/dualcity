import { createAdmin, LISBOA_CITY_ID } from "./sim/env.mjs";
import {
  cleanupSimBots,
  listSimBots,
  matureClustersForSimulation,
  resetSimulationGovernance,
  seedBots,
} from "./sim/bot-factory.mjs";
import { evaluateCityGovernance, syncJuntaMembership } from "./sim/bot-actions.mjs";
import { initLiveReporter } from "./sim/live-reporter.mjs";

const args = process.argv.slice(2);
const count = Number(args.find((arg) => arg.startsWith("--count="))?.split("=")[1] ?? 20);
const reset = args.includes("--reset");
const noMature = args.includes("--no-mature");

const admin = createAdmin();

const reporter = initLiveReporter({
  phase: "seed",
  message: reset ? "A preparar reset de bots…" : "A criar bots…",
  progress: 0,
  total: count,
  metrics: { bots: count },
});

if (reset) {
  const removed = await cleanupSimBots(admin, LISBOA_CITY_ID);
  const cleared = await resetSimulationGovernance(admin, LISBOA_CITY_ID);
  console.log(
    `Removed ${removed.players} bots and ${removed.users} auth users · governance reset (${cleared.juntasCleared} juntas)`,
  );
}

const { bots, matured } = await seedBots(admin, {
  count,
  cityId: LISBOA_CITY_ID,
  mature: !noMature,
  onProgress: (current, total) => {
    reporter.progress(
      current,
      total,
      `A criar bots ${current}/${total}`,
    );
  },
});

if (!noMature && matured === 0) {
  const forced = await matureClustersForSimulation(admin, LISBOA_CITY_ID, 4);
  console.log(`Force-matured ${forced} clusters`);
}

const allBots = await listSimBots(admin);

await evaluateCityGovernance(admin, LISBOA_CITY_ID);
const synced = await syncJuntaMembership(admin, LISBOA_CITY_ID);

reporter.phase("seed", `Seed concluído: ${bots.length} bots`, bots.length, count);
reporter.metrics({ bots: bots.length, juntaMembersSynced: synced });

console.log(
  JSON.stringify(
    {
      seeded: bots.length,
      maturedClusters: matured,
      totalBotsInCity: allBots.length,
      juntaMembersSynced: synced,
      sample: bots.slice(0, 3).map((bot) => ({
        name: bot.name,
        email: bot.email,
        alignment: bot.alignment,
      })),
      loginHint: `Password for all bots: SimBot2026!`,
    },
    null,
    2,
  ),
);
