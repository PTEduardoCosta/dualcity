export const MAX_INFLUENCE_PER_ELECTION = 5;
export const MAX_INFLUENCE_BALANCE = 10;
export const DEFAULT_INFLUENCE_GRANT = 3;
export const MAX_INVESTMENT_POINTS = 15;
export const INVESTMENT_POINTS_DIVISOR = 50;
export const OUTSIDER_BONUS = 3;
export const INCUMBENT_BONUS = 3;
export const LATE_PHASE_MULTIPLIER = 2;
export const MIN_INVESTMENT = 50;
export const MAX_INVESTMENT = 500;
export const PARTICIPATION_REWARD = 25;

export type ElectionRow = {
  id: string;
  office_type_code: string;
  scope_type: "junta" | "city" | "metro";
  scope_id: string;
  city_id: string;
  status: "open" | "closed";
  opens_at: string;
  locks_at: string;
  closes_at: string;
  winner_player_id: string | null;
  office_name?: string;
};

export type ElectionCandidateRow = {
  id: string;
  election_id: string;
  player_id: string;
  display_name: string;
  is_outsider: boolean;
  vote_points: number;
  influence_points: number;
  investment_points: number;
  investment_pool: number;
};

export type PlayerInfluenceRow = {
  player_id: string;
  balance: number;
  cap: number;
};

export type CandidateScoreInput = {
  votePoints: number;
  influencePoints: number;
  investmentPool: number;
  isOutsider: boolean;
  incumbentBonus?: number;
};

export const isLateElectionPhase = (
  closesAt: string,
  locksAt: string,
  now = new Date(),
) => {
  const nowMs = now.getTime();
  return nowMs >= new Date(locksAt).getTime() && nowMs < new Date(closesAt).getTime();
};

export const computeCandidateScore = (input: CandidateScoreInput) => {
  const investmentBonus = Math.min(
    MAX_INVESTMENT_POINTS,
    Math.floor(input.investmentPool / INVESTMENT_POINTS_DIVISOR),
  );

  const outsiderBonus = input.isOutsider ? OUTSIDER_BONUS : 0;
  const incumbentBonus = input.incumbentBonus ?? 0;

  return (
    input.votePoints +
    input.influencePoints +
    investmentBonus +
    outsiderBonus +
    incumbentBonus
  );
};

export const resolveElectionWinner = (
  candidates: ElectionCandidateRow[],
): ElectionCandidateRow | null => {
  if (candidates.length === 0) {
    return null;
  }

  const ranked = [...candidates].sort((a, b) => {
    const scoreA = computeCandidateScore({
      votePoints: a.vote_points,
      influencePoints: a.influence_points,
      investmentPool: Number(a.investment_pool),
      isOutsider: a.is_outsider,
    });
    const scoreB = computeCandidateScore({
      votePoints: b.vote_points,
      influencePoints: b.influence_points,
      investmentPool: Number(b.investment_pool),
      isOutsider: b.is_outsider,
    });

    if (scoreB !== scoreA) {
      return scoreB - scoreA;
    }

    return a.display_name.localeCompare(b.display_name);
  });

  return ranked[0] ?? null;
};

export const computeVoteWeight = (
  closesAt: string,
  locksAt: string,
  now = new Date(),
) => (isLateElectionPhase(closesAt, locksAt, now) ? LATE_PHASE_MULTIPLIER : 1);

export const computeInvestmentMultiplier = (isOutsider: boolean) =>
  isOutsider ? 3 : 2;

export const clampInfluenceSpend = (balance: number, requested: number) =>
  Math.max(0, Math.min(requested, balance, MAX_INFLUENCE_PER_ELECTION));

export const clampInvestment = (wealth: number, requested: number) => {
  const amount = Math.max(0, Math.min(requested, wealth, MAX_INVESTMENT));
  return amount >= MIN_INVESTMENT ? amount : 0;
};
