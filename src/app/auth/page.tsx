import Link from "next/link";
import { redirect } from "next/navigation";

import { resolveAuthErrorMessage } from "@/lib/auth/messages";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata = {
  title: "Autenticação · Duality",
};

type AuthPageProps = {
  searchParams: Promise<{
    error?: string;
    message?: string;
  }>;
};

export default async function AuthPage({ searchParams }: AuthPageProps) {
  const params = await searchParams;
  const supabase = createSupabaseServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (session) {
    redirect("/");
  }

  const initialError = resolveAuthErrorMessage(
    params.error ?? null,
    params.message ? decodeURIComponent(params.message) : null,
  );

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col gap-6 px-6 py-16">
      <Link
        href="/"
        className="text-sm font-semibold text-emerald-600 transition hover:text-emerald-500"
      >
        ← Voltar ao painel
      </Link>

      <header className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-[0.3em] text-emerald-500">
          Duality
        </span>
        <h1 className="text-3xl font-semibold text-zinc-900">Autenticação</h1>
        <p className="text-sm text-zinc-600">
          Entra com Google ou e-mail/password. Se o e-mail do Google for igual
          ao da tua conta existente, o perfil de jogador mantém-se ligado à
          mesma conta.
        </p>
      </header>

      <AuthForm initialError={initialError} />
    </main>
  );
}

