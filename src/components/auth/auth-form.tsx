"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { getOAuthCallbackUrl } from "@/lib/auth/redirect";
import { supabase } from "@/lib/supabase/client";

type AuthMode = "login" | "signup";

type AuthFormProps = {
  initialError?: string | null;
};

export function AuthForm({ initialError = null }: AuthFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError);

  const toggleMode = () => {
    setMode((prev) => (prev === "login" ? "signup" : "login"));
    setMessage(null);
    setError(null);
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: getOAuthCallbackUrl(),
          queryParams: {
            access_type: "offline",
            prompt: "select_account",
          },
        },
      });

      if (oauthError) {
        throw oauthError;
      }
    } catch (authError) {
      setError(
        authError instanceof Error
          ? authError.message
          : "Não foi possível iniciar o login com Google.",
      );
      setLoading(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      if (mode === "signup") {
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
        });

        if (signUpError) {
          throw signUpError;
        }

        setMessage(
          "Conta criada! Verifica o teu e-mail para confirmar o registo.",
        );
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (signInError) {
          throw signInError;
        }

        router.replace("/");
        router.refresh();
      }
    } catch (authError) {
      setError(
        authError instanceof Error
          ? authError.message
          : "Ocorreu um erro inesperado.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-zinc-900">Entrar com Google</h2>
        <p className="text-sm text-zinc-600">
          Se já tens conta com o mesmo e-mail (password ou Google), o Supabase
          associa automaticamente a identidade — manténs o mesmo perfil de
          jogador.
        </p>
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="inline-flex h-11 items-center justify-center gap-3 rounded-xl border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-800 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <GoogleIcon />
          Continuar com Google
        </button>
      </div>

      <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-zinc-400">
        <span className="h-px flex-1 bg-zinc-200" />
        ou e-mail
        <span className="h-px flex-1 bg-zinc-200" />
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid gap-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm"
      >
        <h2 className="text-xl font-semibold text-zinc-900">
          {mode === "login" ? "Entrar" : "Criar conta"}
        </h2>

        <label className="grid gap-2 text-sm text-zinc-600">
          <span className="font-medium text-zinc-500">E-mail</span>
          <input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="h-11 rounded-xl border border-zinc-200 px-3 text-sm text-zinc-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
            placeholder="nome@exemplo.com"
          />
        </label>

        <label className="grid gap-2 text-sm text-zinc-600">
          <span className="font-medium text-zinc-500">Password</span>
          <input
            type="password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-11 rounded-xl border border-zinc-200 px-3 text-sm text-zinc-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
            placeholder="••••••••"
          />
        </label>

        {error && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </p>
        )}

        {message && (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="inline-flex h-11 items-center justify-center rounded-xl bg-emerald-500 px-5 text-sm font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading
            ? "A processar..."
            : mode === "login"
              ? "Entrar"
              : "Criar conta"}
        </button>

        <button
          type="button"
          onClick={toggleMode}
          className="text-sm font-medium text-emerald-600 transition hover:text-emerald-500"
        >
          {mode === "login"
            ? "Ainda não tens conta? Regista-te."
            : "Já tens conta? Faz login."}
        </button>
      </form>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5">
      <path
        fill="#EA4335"
        d="M12 10.2v3.6h5.1c-.2 1.2-1.6 3.6-5.1 3.6-3.1 0-5.6-2.5-5.6-5.6S8.9 6.2 12 6.2c1.8 0 3 .8 3.7 1.4l2.5-2.4C16.4 3.7 14.4 2.8 12 2.8 7.5 2.8 3.9 6.4 3.9 11s3.6 8.2 8.1 8.2c4.7 0 7.8-3.3 7.8-8 0-.5 0-.9-.1-1.2H12z"
      />
      <path
        fill="#34A853"
        d="M4.7 14.5 3.2 15.8C4.2 18.1 6.8 19.8 12 19.8c2.4 0 4.4-.8 5.9-2.1l-2.9-2.4c-.8.6-1.9 1-3 1-2.3 0-4.3-1.5-5-3.6z"
      />
      <path
        fill="#4A90E2"
        d="M3.2 8.2 4.7 9.5c.5-1.5 1.9-2.6 3.5-2.6 1 0 1.9.3 2.6.9l2.4-2.4C12.2 4.4 10.2 3.6 8.2 3.6 5.7 3.6 3.6 5.1 3.2 8.2z"
      />
      <path
        fill="#FBBC05"
        d="M12 22c2.2 0 4.1-.7 5.5-1.9l-2.6-2.1c-.7.4-1.7.7-2.9.7-2.3 0-4.2-1.5-4.9-3.6l-4.5 3.5C5.8 20.8 8.7 22 12 22z"
      />
    </svg>
  );
}
