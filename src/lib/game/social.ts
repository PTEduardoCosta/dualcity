export type ReputationLean = "law" | "underworld" | "dual" | "neutral";

export type OfficeHolderRow = {
  id: string;
  office_type_code: string;
  office_name: string;
  office_description: string;
  scope_type: string;
  scope_id: string;
  player_id: string;
  player_name: string;
  term_starts_at: string;
  term_ends_at: string;
  status: "active" | "expired";
  is_self: boolean;
};

export type JuntaMemberRow = {
  id: string;
  display_name: string;
  archetype: string;
  legal_reputation: number;
  criminal_reputation: number;
  is_self: boolean;
};

export type PlayerSocialState = {
  legalReputation: number;
  criminalReputation: number;
  reputationProfile: {
    label: string;
    lean: ReputationLean;
  };
  influenceBalance: number | null;
  influenceCap: number;
  heldOffices: OfficeHolderRow[];
  juntaOffices: OfficeHolderRow[];
  juntaMembers: JuntaMemberRow[];
  juntaName: string | null;
  cityMorality: number;
};

export const MAX_REPUTATION = 10000;
export const REPUTATION_PROFILE_THRESHOLD = 50;

export const resolveReputationProfile = (
  legal: number,
  criminal: number,
): { label: string; lean: ReputationLean } => {
  const total = legal + criminal;

  if (total < REPUTATION_PROFILE_THRESHOLD) {
    return { label: "Perfil em formação", lean: "neutral" };
  }

  if (legal >= criminal * 1.5) {
    return { label: "Operador Legal", lean: "law" };
  }

  if (criminal >= legal * 1.5) {
    return { label: "Operador Submundo", lean: "underworld" };
  }

  return { label: "Perfil Dual", lean: "dual" };
};

export const reputationBarPercent = (value: number) =>
  Math.min(100, Math.round((value / MAX_REPUTATION) * 100));

export const formatTermRemaining = (endsAt: string, now = new Date()) => {
  const ms = new Date(endsAt).getTime() - now.getTime();
  if (ms <= 0) return "Mandato expirado";

  const days = Math.ceil(ms / 86_400_000);
  if (days === 1) return "1 dia restante";
  return `${days} dias restantes`;
};

export const officePerkSummary = (code: string) => {
  const perks: Record<string, string> = {
    presidente_junta: "Liderança local · ações colectivas",
    vice_junta: "Substituição · mensagens oficiais",
    tesoureiro_bairro: "Taxas locais · despesas da junta",
    secretario_junta: "Mensagens · favores com prazo",
    guarda_bairro: "Segurança · patrulhas reforçadas",
  };

  return perks[code] ?? "Cargo activo na junta";
};

export const leanColorClass = (lean: ReputationLean) => {
  if (lean === "law") return "text-emerald-700 bg-emerald-50 border-emerald-200";
  if (lean === "underworld") return "text-rose-700 bg-rose-50 border-rose-200";
  if (lean === "dual") return "text-violet-700 bg-violet-50 border-violet-200";
  return "text-zinc-600 bg-zinc-50 border-zinc-200";
};
