import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const OUT_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../public/sim-live.json",
);

const IDLE_STATE = {
  status: "idle",
  phase: "aguardar",
  progress: 0,
  total: 100,
  message: "Nenhuma simulação activa. Corre npm run sim:scale noutro terminal.",
  startedAt: null,
  updatedAt: null,
  metrics: {},
  timeline: [],
  snapshot: null,
};

let state = { ...IDLE_STATE };
let ttyEnabled = process.stdout.isTTY === true;
let terminalLines = 0;

const flush = () => {
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, `${JSON.stringify(state, null, 2)}\n`, "utf8");
};

const pushTimeline = (message) => {
  const at = new Date().toISOString();
  state.timeline = [{ at, message }, ...state.timeline].slice(0, 40);
  state.updatedAt = at;
};

export function initLiveReporter(meta = {}) {
  state = {
    ...IDLE_STATE,
    status: "running",
    phase: meta.phase ?? "init",
    message: meta.message ?? "Simulação iniciada",
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    metrics: meta.metrics ?? {},
    timeline: [],
    snapshot: null,
    ...meta,
  };
  flush();
  renderTerminal();
  return liveReporter;
}

export const liveReporter = {
  phase(phase, message, progress = null, total = null) {
    state.phase = phase;
    if (message) pushTimeline(message);
    else state.updatedAt = new Date().toISOString();
    if (progress != null) state.progress = progress;
    if (total != null) state.total = total;
    if (message) state.message = message;
    state.status = "running";
    flush();
    renderTerminal();
  },

  progress(current, total, message) {
    state.progress = current;
    state.total = total;
    if (message) {
      state.message = message;
      pushTimeline(message);
    } else {
      state.updatedAt = new Date().toISOString();
    }
    state.status = "running";
    flush();
    renderTerminal();
  },

  metrics(partial) {
    state.metrics = { ...state.metrics, ...partial };
    state.updatedAt = new Date().toISOString();
    flush();
    renderTerminal();
  },

  snapshot(snapshot) {
    state.snapshot = snapshot;
    state.metrics = {
      ...state.metrics,
      players: snapshot.players,
      cityLevel: snapshot.city?.level,
      morality: Number(snapshot.city?.morality ?? 0),
      economyIndex: Number(snapshot.city?.economy_index ?? 0),
      avgWealth: snapshot.avgWealth,
      avgLegalRep: snapshot.avgLegalRep,
      avgCriminalRep: snapshot.avgCriminalRep,
      repRatio: snapshot.repRatio,
      clusters: snapshot.clusters?.length ?? 0,
      juntas: snapshot.juntas?.length ?? 0,
      missionsTotal: snapshot.missions?.total ?? 0,
      missionsSuccess: snapshot.missions?.success ?? 0,
      missionsByAlignment: snapshot.missionsByAlignment,
      activeBusinesses: snapshot.activeBusinesses,
      openElections: snapshot.elections?.filter((e) => e.status === "open").length ?? 0,
    };
    state.updatedAt = new Date().toISOString();
    flush();
    renderTerminal();
  },

  finish(message = "Simulação concluída") {
    state.status = "complete";
    state.message = message;
    state.progress = state.total;
    pushTimeline(message);
    flush();
    renderTerminal();
  },

  error(message) {
    state.status = "error";
    state.message = message;
    pushTimeline(`ERRO: ${message}`);
    flush();
    renderTerminal();
  },
};

function renderTerminal() {
  if (!ttyEnabled) return;

  const pct =
    state.total > 0 ? Math.min(100, Math.round((state.progress / state.total) * 100)) : 0;
  const barLen = 28;
  const filled = Math.round((pct / 100) * barLen);
  const bar = `${"█".repeat(filled)}${"░".repeat(barLen - filled)}`;
  const m = state.metrics ?? {};
  const law = m.avgLegalRep ?? 0;
  const crime = m.avgCriminalRep ?? 0;
  const maxRep = Math.max(law, crime, 1);
  const lawBar = Math.round((law / maxRep) * 16);
  const crimeBar = Math.round((crime / maxRep) * 16);

  const lines = [
    "",
    "┌─ DUALITY SIM LIVE ─────────────────────────────────────┐",
    `│ ${state.phase.padEnd(54)} │`,
    `│ [${bar}] ${String(pct).padStart(3)}%`.padEnd(57) + "│",
    `│ ${(state.message ?? "").slice(0, 54).padEnd(54)} │`,
    "├────────────────────────────────────────────────────────┤",
    `│ Jogadores ${String(m.players ?? "—").padEnd(6)} Nível ${String(m.cityLevel ?? "—").padEnd(3)} Moral ${String(m.morality ?? "—").padEnd(5)} │`,
    `│ Lei  ${"▓".repeat(lawBar)}${"░".repeat(16 - lawBar)} ${String(law).padStart(4)}`.padEnd(57) + "│",
    `│ Crime${"▓".repeat(crimeBar)}${"░".repeat(16 - crimeBar)} ${String(crime).padStart(4)}`.padEnd(57) + "│",
    `│ Missões ${String(m.missionsTotal ?? 0).padEnd(6)} Juntas ${String(m.juntas ?? 0).padEnd(4)} Negócios ${String(m.activeBusinesses ?? 0).padEnd(4)} │`,
    "└────────────────────────────────────────────────────────┘",
  ];

  process.stdout.write(
    `${terminalLines > 0 ? `\x1b[${terminalLines}A\x1b[0J` : ""}${lines.join("\n")}\n`,
  );
  terminalLines = lines.length;
}

export function resetLiveReporter() {
  state = { ...IDLE_STATE, updatedAt: new Date().toISOString() };
  flush();
}
