import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const lawMissions = [
  ["patrol_block", "Patrulha de Bairro", "Presença legal visível reduz tensão local.", 1, 2, 4, -2, 18, 0, 5],
  ["file_complaint", "Registo de Queixas", "Canaliza conflitos para instâncias formais.", 1, 1, 3, -1, 12, 0, 0],
  ["community_fair", "Feira Comunitária", "Evento legal que atrai comércio honesto.", 1, 2, 5, -2, 22, 0, 10],
  ["youth_mentor", "Mentoria Juvenil", "Programa educativo financiado pela junta.", 1, 2, 6, 0, 25, 0, 15],
  ["noise_inspection", "Inspecção de Ruído", "Fiscalização leve em bares e obras.", 1, 2, 5, 3, 20, -2, 12],
  ["municipal_audit", "Auditoria Municipal", "Revisão de contas de serviços locais.", 2, 3, 7, 5, 40, -8, 25],
  ["grant_application", "Candidatura a Subsídio", "Proposta legal para fundos públicos.", 2, 3, 8, 4, 45, -5, 30],
  ["transit_plan", "Plano de Mobilidade", "Estudo legal para melhorar transportes.", 2, 2, 7, 2, 35, 0, 20],
  ["ethics_workshop", "Oficina de Ética", "Formação institucional para novos cidadãos.", 2, 2, 6, -3, 30, 0, 15],
  ["court_observer", "Observador Judicial", "Presença legal em audiências simbólicas.", 2, 3, 8, 6, 42, -6, 35],
  ["city_contract", "Contrato Urbano", "Grande licitação legal com impacto regional.", 3, 4, 9, 8, 60, -12, 40],
  ["anti_fraud_unit", "Unidade Anti-Fraude", "Operação legal contra corrupção local.", 3, 4, 10, 10, 70, -15, 45],
  ["public_hearing", "Audiência Pública", "Debate legal com voz aos cidadãos.", 3, 3, 8, 5, 50, -5, 30],
  ["heritage_guard", "Guarda do Património", "Protege monumentos e espaços históricos.", 3, 3, 9, 4, 55, 0, 35],
  ["metro_liaison", "Ligação Metropolitana", "Coordenação legal entre cidades vizinhas.", 3, 4, 10, 7, 65, -8, 40],
];

const underworldMissions = [
  ["shakedown", "Extorsão Leve", "Pressão ilegal em comerciantes vulneráveis.", 1, 2, 5, 5, -8, 28, 8],
  ["graffiti_mark", "Marca de Território", "Sinaliza controlo do submundo no bairro.", 1, 1, 4, 3, -5, 18, 0],
  ["stolen_goods", "Revenda de Contrabando", "Escoa mercadoria sem rasto fiscal.", 1, 2, 6, 6, -12, 32, 12],
  ["blackmail_note", "Nota de Chantagem", "Colecta informação para pressionar alvos.", 1, 3, 7, 8, -15, 38, 18],
  ["night_shift", "Turno da Noite", "Operação discreta em horário de pouca vigilância.", 1, 2, 6, 7, -10, 30, 15],
  ["dock_skim", "Desvio Portuário", "Pequeno desvio de cargas no cais.", 2, 3, 8, 9, -18, 45, 25],
  ["fake_permits", "Licenças Falsas", "Venda de documentos ilegais a negócios.", 2, 3, 8, 10, -20, 48, 30],
  ["loan_shark", "Agiotagem Local", "Crédito ilegal com juros abusivos.", 2, 4, 9, 12, -22, 55, 35],
  ["warehouse_raid", "Invasão de Armazém", "Roubo coordenado de stock parado.", 2, 4, 9, 14, -25, 58, 40],
  ["bribe_chain", "Cadeia de Subornos", "Rede ilegal de favores institucionais.", 2, 3, 8, 11, -18, 46, 28],
  ["cartel_summit", "Cimeira do Cartel", "Reunião ilegal de células criminosas.", 3, 4, 10, 15, -30, 70, 45],
  ["data_broker", "Broker de Dados", "Venda ilegal de perfis e contactos.", 3, 4, 9, 13, -28, 65, 40],
  ["armored_hit", "Assalto Blindado", "Operação de alto risco contra transportes.", 3, 5, 11, 18, -35, 80, 50],
  ["ghost_import", "Importação Fantasma", "Grande esquema de contrabando internacional.", 3, 5, 10, 16, -32, 75, 45],
  ["city_burn", "Incêndio Estratégico", "Sabotagem ilegal para forçar renegociações.", 3, 5, 11, 20, -40, 85, 55],
];

const neutralMissions = [
  ["scout_route", "Mapear Rotas", "Inteligência neutra sobre fluxos da cidade.", 1, 1, 3, -1, 5, 5, 0],
  ["broker_deal", "Negócio Híbrido", "Intermediação entre contactos legais e ilegais.", 2, 3, 7, 4, 12, 18, 20],
  ["smoke_signal", "Sinal de Fumo", "Comunicação discreta entre facções.", 2, 2, 6, 2, 8, 12, 10],
  ["fence_auction", "Leilão do Vácuo", "Transacção ambígua com ambos os lados.", 3, 3, 8, 6, 15, 25, 30],
];

const uuidFor = (prefix, index) => {
  const n = String(index).padStart(12, "0");
  return `${prefix}-0000-4000-8000-${n}`;
};

const rows = [];

for (const [i, m] of lawMissions.entries()) {
  const [code, name, desc, lvl, risk, energy, pressure, legal, criminal, duration] = m;
  rows.push({
    id: uuidFor("a1000001", i + 1),
    code: `law_${code}_lvl${lvl}`,
    name,
    description: desc,
    alignment: "law",
    risk_level: risk,
    energy_cost: energy,
    pressure_delta: pressure,
    legal_rep_delta: legal,
    criminal_rep_delta: criminal,
    duration_minutes: duration,
  });
}

for (const [i, m] of underworldMissions.entries()) {
  const [code, name, desc, lvl, risk, energy, pressure, legal, criminal, duration] = m;
  rows.push({
    id: uuidFor("b2000001", i + 1),
    code: `crime_${code}_lvl${lvl}`,
    name,
    description: desc,
    alignment: "underworld",
    risk_level: risk,
    energy_cost: energy,
    pressure_delta: pressure,
    legal_rep_delta: legal,
    criminal_rep_delta: criminal,
    duration_minutes: duration,
  });
}

for (const [i, m] of neutralMissions.entries()) {
  const [code, name, desc, lvl, risk, energy, pressure, legal, criminal, duration] = m;
  rows.push({
    id: uuidFor("c3000001", i + 1),
    code: `dual_${code}_lvl${lvl}`,
    name,
    description: desc,
    alignment: "neutral",
    risk_level: risk,
    energy_cost: energy,
    pressure_delta: pressure,
    legal_rep_delta: legal,
    criminal_rep_delta: criminal,
    duration_minutes: duration,
  });
}

// Keep original 6 missions - they'll upsert on code conflict if we use different codes
// Original codes are civic_outreach etc - no conflict

const valueLines = rows.map(
  (r) =>
    `  ('${r.id}', '${r.code}', '${r.name.replace(/'/g, "''")}', '${r.description.replace(/'/g, "''")}', '${r.alignment}', ${r.risk_level}, ${r.energy_cost}, ${r.pressure_delta}, ${r.legal_rep_delta}, ${r.criminal_rep_delta}, ${r.duration_minutes})`,
);

const sql = `-- Missions catalog: ${rows.length} generated missions (law/underworld/neutral)
-- Run: npm run db:missions

insert into public.action_types
  (id, code, name, description, alignment, risk_level, energy_cost, pressure_delta, legal_rep_delta, criminal_rep_delta, duration_minutes)
values
${valueLines.join(",\n")}
on conflict (code) do update
set
  name = excluded.name,
  description = excluded.description,
  alignment = excluded.alignment,
  risk_level = excluded.risk_level,
  energy_cost = excluded.energy_cost,
  pressure_delta = excluded.pressure_delta,
  legal_rep_delta = excluded.legal_rep_delta,
  criminal_rep_delta = excluded.criminal_rep_delta,
  duration_minutes = excluded.duration_minutes;
`;

const outPath = resolve(root, "supabase", "missions-seeds.sql");
writeFileSync(outPath, sql, "utf8");
console.log(`Wrote ${rows.length} missions to ${outPath}`);
