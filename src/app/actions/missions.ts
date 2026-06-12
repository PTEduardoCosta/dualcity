"use server";

import { revalidatePath } from "next/cache";

import { startMission } from "@/lib/game/actions-db";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type MissionActionState =
  | { status: "success"; message: string }
  | { status: "error"; message: string }
  | { status: null; message: null };

export async function submitStartMission(
  prevState: MissionActionState,
  formData: FormData,
): Promise<MissionActionState> {
  void prevState;

  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Sessão inválida." };
  }

  const actionTypeId = String(formData.get("actionTypeId") ?? "");
  if (!actionTypeId) {
    return { status: "error", message: "Seleciona uma missão." };
  }

  const { data: player } = await supabase
    .from("players")
    .select("id, city_id")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (!player?.id || !player.city_id) {
    return { status: "error", message: "Perfil ou cidade em falta." };
  }

  const result = await startMission({
    playerId: player.id,
    cityId: player.city_id,
    actionTypeId,
  });

  if (result.error) {
    return { status: "error", message: result.error };
  }

  revalidatePath("/");
  return {
    status: "success",
    message: result.message ?? "Missão registada.",
  };
}
