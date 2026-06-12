"use server";

import { revalidatePath } from "next/cache";

import {
  collectBusinessIncome,
  purchaseBusiness,
} from "@/lib/game/economy-db";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type EconomyActionState =
  | { status: "success"; message: string }
  | { status: "error"; message: string }
  | { status: null; message: null };

export async function submitPurchaseBusiness(
  prevState: EconomyActionState,
  formData: FormData,
): Promise<EconomyActionState> {
  void prevState;

  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Sessão inválida." };
  }

  const businessTypeId = String(formData.get("businessTypeId") ?? "");
  if (!businessTypeId) {
    return { status: "error", message: "Seleciona um negócio." };
  }

  const { data: player } = await supabase
    .from("players")
    .select("id, city_id")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (!player?.id || !player.city_id) {
    return { status: "error", message: "Perfil ou cidade em falta." };
  }

  const result = await purchaseBusiness({
    playerId: player.id,
    cityId: player.city_id,
    businessTypeId,
  });

  if (result.error) {
    return { status: "error", message: result.error };
  }

  revalidatePath("/");
  return { status: "success", message: result.message ?? "Negócio adquirido." };
}

export async function submitCollectIncome(
  prevState: EconomyActionState,
  formData: FormData,
): Promise<EconomyActionState> {
  void prevState;
  void formData;

  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Sessão inválida." };
  }

  const { data: player } = await supabase
    .from("players")
    .select("id, city_id")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (!player?.id || !player.city_id) {
    return { status: "error", message: "Perfil ou cidade em falta." };
  }

  const result = await collectBusinessIncome({
    playerId: player.id,
    cityId: player.city_id,
  });

  if (result.error) {
    return { status: "error", message: result.error };
  }

  revalidatePath("/");
  return { status: "success", message: result.message ?? "Rendimento recolhido." };
}
