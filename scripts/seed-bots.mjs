import { createAdmin, LISBOA_CITY_ID } from "./sim/env.mjs";
import {
  cleanupSimBots,
  listSimBots,
  matureClustersForSimulation,
  seedBots,
} from "./sim/bot-factory.mjs";

const args = process.argv.slice(2);
const count = Number(args.find((arg) => arg.startsWith("--count="))?.split("=")[1] ?? 15);
const reset = args.includes("--reset");
const noMature = args.includes("--no-mature");

const admin = createAdmin();

if (reset) {
  const removed = await cleanupSimBots(admin);
  console.log(`Removed ${removed.players} bots and ${removed.users} auth users`);
}

const { bots, matured } = await seedBots(admin, {
  count,
  cityId: LISBOA_CITY_ID,
  mature: !noMature,
});

if (!noMature && matured === 0) {
  const forced = await matureClustersForSimulation(admin, LISBOA_CITY_ID, 4);
  console.log(`Force-matured ${forced} clusters`);
}

const allBots = await listSimBots(admin);

console.log(
  JSON.stringify(
    {
      seeded: bots.length,
      maturedClusters: matured,
      totalBotsInCity: allBots.length,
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
