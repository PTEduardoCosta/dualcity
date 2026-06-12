import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  computeInvestmentMultiplier,
  computeVoteWeight,
  DEFAULT_INFLUENCE_GRANT,
  MAX_INFLUENCE_BALANCE,
  PARTICIPATION_REWARD,
  resolveElectionWinner,
  type ElectionCandidateRow,
  type ElectionRow,
  type PlayerInfluenceRow,
} from "@/lib/game/elections";

const isMissingRelation = (message?: string) =>
  message?.toLowerCase().includes("does not exist") ?? false;

export type ActiveElectionState = {
  election: ElectionRow;
  candidates: ElectionCandidateRow[];
  playerInfluence: PlayerInfluenceRow | null;
  playerBallotCandidateId: string | null;
  playerInvestment: number | null;
};

export async function ensurePlayerInfluence(playerId: string) {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("player_influence")
    .select("player_id, balance, cap")
    .eq("player_id", playerId)
    .maybeSingle();

  if (data) {
    return data as PlayerInfluenceRow;
  }

  const { data: created } = await admin
    .from("player_influence")
    .insert({
      player_id: playerId,
      balance: DEFAULT_INFLUENCE_GRANT,
      cap: MAX_INFLUENCE_BALANCE,
    })
    .select("player_id, balance, cap")
    .single();

  return (created as PlayerInfluenceRow | null) ?? null;
}

export async function openJuntaElection(
  cityId: string,
  juntaId: string,
  officeTypeCode = "presidente_junta",
): Promise<ElectionRow | null> {
  const admin = createSupabaseAdminClient();

  const { data: existing } = await admin
    .from("elections")
    .select("id")
    .eq("scope_type", "junta")
    .eq("scope_id", juntaId)
    .eq("office_type_code", officeTypeCode)
    .eq("status", "open")
    .maybeSingle();

  if (existing) {
    return null;
  }

  const { data: election, error } = await admin
    .from("elections")
    .insert({
      office_type_code: officeTypeCode,
      scope_type: "junta",
      scope_id: juntaId,
      city_id: cityId,
    })
    .select(
      "id, office_type_code, scope_type, scope_id, city_id, status, opens_at, locks_at, closes_at, winner_player_id",
    )
    .single();

  if (error || !election) {
    return null;
  }

  const { data: members } = await admin
    .from("players")
    .select("id, display_name")
    .eq("junta_id", juntaId)
    .eq("is_initialized", true);

  if (members && members.length > 0) {
    await admin.from("election_candidates").insert(
      members.map((member) => ({
        election_id: election.id,
        player_id: member.id,
        display_name: member.display_name,
        is_outsider: true,
      })),
    );
  }

  return election as ElectionRow;
}

const refreshCandidateTotals = async (electionId: string) => {
  const admin = createSupabaseAdminClient();
  const { data: candidates } = await admin
    .from("election_candidates")
    .select("id")
    .eq("election_id", electionId);

  if (!candidates) {
    return;
  }

  for (const candidate of candidates) {
    const { data: ballots } = await admin
      .from("election_ballots")
      .select("vote_weight, influence_spent")
      .eq("candidate_id", candidate.id);

    const { data: investments } = await admin
      .from("election_investments")
      .select("amount")
      .eq("candidate_id", candidate.id);

    const votePoints =
      ballots?.reduce((sum, ballot) => sum + ballot.vote_weight, 0) ?? 0;
    const influencePoints =
      ballots?.reduce((sum, ballot) => sum + ballot.influence_spent, 0) ?? 0;
    const investmentPool =
      investments?.reduce((sum, row) => sum + Number(row.amount), 0) ?? 0;

    await admin
      .from("election_candidates")
      .update({
        vote_points: votePoints,
        influence_points: influencePoints,
        investment_pool: investmentPool,
      })
      .eq("id", candidate.id);
  }
};

export async function resolveDueElections(cityId: string) {
  const admin = createSupabaseAdminClient();
  const nowIso = new Date().toISOString();

  const { data: elections } = await admin
    .from("elections")
    .select(
      "id, office_type_code, scope_type, scope_id, city_id, status, opens_at, locks_at, closes_at, winner_player_id",
    )
    .eq("city_id", cityId)
    .eq("status", "open")
    .lte("closes_at", nowIso);

  for (const election of elections ?? []) {
    await refreshCandidateTotals(election.id);

    const { data: candidates } = await admin
      .from("election_candidates")
      .select(
        "id, election_id, player_id, display_name, is_outsider, vote_points, influence_points, investment_points, investment_pool",
      )
      .eq("election_id", election.id);

    const winner = resolveElectionWinner((candidates ?? []) as ElectionCandidateRow[]);
    if (!winner) {
      continue;
    }

    await admin
      .from("elections")
      .update({
        status: "closed",
        winner_player_id: winner.player_id,
      })
      .eq("id", election.id);

    await admin.from("office_holders").insert({
      office_type_code: election.office_type_code,
      scope_type: election.scope_type,
      scope_id: election.scope_id,
      player_id: winner.player_id,
      election_id: election.id,
    });

    const { data: investments } = await admin
      .from("election_investments")
      .select("id, player_id, amount, payout_multiplier, candidate_id")
      .eq("election_id", election.id)
      .eq("paid_out", false);

    for (const investment of investments ?? []) {
      const won = investment.candidate_id === winner.id;
      if (!won) {
        await admin
          .from("election_investments")
          .update({ paid_out: true })
          .eq("id", investment.id);
        continue;
      }

      const payout = Number(investment.amount) * Number(investment.payout_multiplier);
      const { data: player } = await admin
        .from("players")
        .select("wealth")
        .eq("id", investment.player_id)
        .maybeSingle();

      if (player) {
        await admin
          .from("players")
          .update({ wealth: Number(player.wealth) + payout })
          .eq("id", investment.player_id);
      }

      await admin
        .from("election_investments")
        .update({ paid_out: true })
        .eq("id", investment.id);
    }

    const { data: ballots } = await admin
      .from("election_ballots")
      .select("player_id, candidate_id")
      .eq("election_id", election.id);

    for (const ballot of ballots ?? []) {
      const { data: player } = await admin
        .from("players")
        .select("wealth")
        .eq("id", ballot.player_id)
        .maybeSingle();

      if (!player) {
        continue;
      }

      const reward =
        ballot.candidate_id === winner.id
          ? PARTICIPATION_REWARD + 25
          : PARTICIPATION_REWARD;

      await admin
        .from("players")
        .update({ wealth: Number(player.wealth) + reward })
        .eq("id", ballot.player_id);
    }
  }
}

export async function loadActiveElectionForPlayer(
  playerId: string,
  juntaId: string | null,
  cityId: string,
): Promise<ActiveElectionState | null> {
  if (!juntaId) {
    return null;
  }

  try {
    const admin = createSupabaseAdminClient();
    await resolveDueElections(cityId);

    const { data: election, error } = await admin
      .from("election_overview")
      .select(
        "id, office_type_code, scope_type, scope_id, city_id, status, opens_at, locks_at, closes_at, winner_player_id, office_name",
      )
      .eq("scope_type", "junta")
      .eq("scope_id", juntaId)
      .eq("status", "open")
      .order("opens_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !election) {
      if (isMissingRelation(error?.message)) {
        return null;
      }
      return null;
    }

    const { data: candidates } = await admin
      .from("election_candidates")
      .select(
        "id, election_id, player_id, display_name, is_outsider, vote_points, influence_points, investment_points, investment_pool",
      )
      .eq("election_id", election.id)
      .order("display_name", { ascending: true });

    const influence = await ensurePlayerInfluence(playerId);

    const { data: ballot } = await admin
      .from("election_ballots")
      .select("candidate_id")
      .eq("election_id", election.id)
      .eq("player_id", playerId)
      .maybeSingle();

    const { data: investment } = await admin
      .from("election_investments")
      .select("amount")
      .eq("election_id", election.id)
      .eq("player_id", playerId)
      .maybeSingle();

    return {
      election: election as ElectionRow,
      candidates: (candidates ?? []) as ElectionCandidateRow[],
      playerInfluence: influence,
      playerBallotCandidateId: ballot?.candidate_id ?? null,
      playerInvestment: investment ? Number(investment.amount) : null,
    };
  } catch {
    return null;
  }
}

export type CastElectionInput = {
  electionId: string;
  playerId: string;
  candidateId: string;
  influenceSpend?: number;
  investmentAmount?: number;
};

export async function castElectionSupport(input: CastElectionInput) {
  const admin = createSupabaseAdminClient();

  const { data: election } = await admin
    .from("elections")
    .select("id, status, closes_at, locks_at")
    .eq("id", input.electionId)
    .maybeSingle();

  if (!election || election.status !== "open") {
    return { error: "Eleição indisponível." };
  }

  if (new Date(election.closes_at).getTime() <= Date.now()) {
    return { error: "Eleição encerrada." };
  }

  const { data: candidate } = await admin
    .from("election_candidates")
    .select("id, is_outsider")
    .eq("id", input.candidateId)
    .eq("election_id", input.electionId)
    .maybeSingle();

  if (!candidate) {
    return { error: "Candidato inválido." };
  }

  const influence = await ensurePlayerInfluence(input.playerId);
  const influenceSpend = Math.min(
    input.influenceSpend ?? 0,
    influence?.balance ?? 0,
    5,
  );

  const voteWeight = computeVoteWeight(election.closes_at, election.locks_at);
  const isLate =
    voteWeight > 1 &&
    new Date().getTime() >= new Date(election.locks_at).getTime();

  const { error: ballotError } = await admin.from("election_ballots").upsert(
    {
      election_id: input.electionId,
      player_id: input.playerId,
      candidate_id: input.candidateId,
      vote_weight: voteWeight,
      influence_spent: influenceSpend,
      is_late_swing: isLate,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "election_id,player_id" },
  );

  if (ballotError) {
    return { error: ballotError.message };
  }

  if (influenceSpend > 0 && influence) {
    await admin
      .from("player_influence")
      .update({
        balance: Math.max(0, influence.balance - influenceSpend),
        updated_at: new Date().toISOString(),
      })
      .eq("player_id", input.playerId);
  }

  const investmentAmount = input.investmentAmount ?? 0;
  if (investmentAmount > 0) {
    if (new Date().getTime() >= new Date(election.locks_at).getTime()) {
      return { error: "Investimentos bloqueados nas últimas 2 horas." };
    }

    const { data: player } = await admin
      .from("players")
      .select("wealth")
      .eq("id", input.playerId)
      .maybeSingle();

    if (!player || Number(player.wealth) < investmentAmount) {
      return { error: "Créditos insuficientes." };
    }

    await admin
      .from("players")
      .update({ wealth: Number(player.wealth) - investmentAmount })
      .eq("id", input.playerId);

    await admin.from("election_investments").upsert(
      {
        election_id: input.electionId,
        player_id: input.playerId,
        candidate_id: input.candidateId,
        amount: investmentAmount,
        payout_multiplier: computeInvestmentMultiplier(candidate.is_outsider),
      },
      { onConflict: "election_id,player_id" },
    );
  }

  await refreshCandidateTotals(input.electionId);
  return { success: true as const };
}
