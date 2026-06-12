"use server";

import { revalidatePath } from "next/cache";

import { castElectionSupport } from "@/lib/game/elections-db";
import { clampInfluenceSpend, clampInvestment } from "@/lib/game/elections";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ElectionActionState =
  | { status: "success"; message: string }
  | { status: "error"; message: string }
  | { status: null; message: null };

export async function submitElectionSupport(
  prevState: ElectionActionState,
  formData: FormData,
): Promise<ElectionActionState> {
  void prevState;

  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Sessão inválida." };
  }

  const electionId = String(formData.get("electionId") ?? "");
  const candidateId = String(formData.get("candidateId") ?? "");
  const influenceSpend = Number(formData.get("influenceSpend") ?? 0);
  const investmentAmount = Number(formData.get("investmentAmount") ?? 0);

  if (!electionId || !candidateId) {
    return { status: "error", message: "Seleciona um candidato." };
  }

  const { data: player } = await supabase
    .from("players")
    .select("id, wealth")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (!player) {
    return { status: "error", message: "Perfil não encontrado." };
  }

  const { data: influence } = await supabase
    .from("player_influence")
    .select("balance")
    .eq("player_id", player.id)
    .maybeSingle();

  const spend = clampInfluenceSpend(influence?.balance ?? 0, influenceSpend);
  const invest = clampInvestment(Number(player.wealth), investmentAmount);

  const result = await castElectionSupport({
    electionId,
    playerId: player.id,
    candidateId,
    influenceSpend: spend,
    investmentAmount: invest,
  });

  if (result.error) {
    return { status: "error", message: result.error };
  }

  revalidatePath("/");
  return { status: "success", message: "Apoio registado." };
}
