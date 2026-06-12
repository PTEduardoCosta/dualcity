import Link from "next/link";

export const metadata = {
  title: "Setup · Duality Control Center",
};

export default function SetupDocsPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col gap-10 px-6 py-16">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-semibold uppercase tracking-[0.25em] text-emerald-500">
          Documentação Técnica
        </p>
        <h1 className="text-3xl font-semibold text-zinc-900">
          Setup e Convenções do Projeto
        </h1>
        <p className="max-w-2xl text-sm text-zinc-600">
          Este guia cobre as etapas iniciais para executar o projeto localmente,
          bem como padrões decididos para facilitar a futura migração para app
          móvel.
        </p>
      </header>

      <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-zinc-900">Pré-requisitos</h2>
        <ul className="list-disc space-y-2 pl-6 text-sm text-zinc-600">
          <li>Node.js 20 LTS (versão recomendada) + npm 10 ou superior.</li>
          <li>
            Conta Supabase com um projeto ativo (não pausado). Cria um novo em{" "}
            <a
              href="https://supabase.com/dashboard"
              className="font-semibold text-emerald-600 hover:text-emerald-500"
            >
              supabase.com/dashboard
            </a>
            .
          </li>
          <li>Git configurado para sincronizar com o repositório principal.</li>
        </ul>
      </section>

      <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-zinc-900">
          Variáveis de ambiente
        </h2>
        <ol className="list-decimal space-y-3 pl-6 text-sm text-zinc-600">
          <li>
            Copia o ficheiro <code className="font-mono text-xs">.env.local</code> de
            exemplo ou pede acesso seguro às chaves.
          </li>
          <li>
            Garante que <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
            <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> e{" "}
            <code className="font-mono text-xs">SUPABASE_SERVICE_ROLE_KEY</code> estão definidos.
          </li>
          <li>
            Nunca expor a <code className="font-mono text-xs">SUPABASE_SERVICE_ROLE_KEY</code> em
            código cliente ou commits.
          </li>
        </ol>
      </section>

      <section className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50 p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-amber-900">
          Projeto Supabase pausado?
        </h2>
        <p className="text-sm text-amber-800">
          Projetos pausados há mais de 90 dias deixam de ser restauráveis pelo
          painel. O backend deixa de responder e o login falha. Tens duas opções:
        </p>
        <ol className="list-decimal space-y-3 pl-6 text-sm text-amber-800">
          <li>
            <strong>Começar de novo (recomendado para o MVP):</strong> cria um
            projeto Supabase novo, atualiza o{" "}
            <code className="font-mono text-xs">.env.local</code> com as novas
            chaves e executa os scripts SQL abaixo. Perdes contas antigas, mas o
            código e o schema estão no repositório.
          </li>
          <li>
            <strong>Recuperar dados antigos:</strong> no projeto pausado, descarrega
            o backup e restaura-o num projeto novo (Supabase Dashboard → Restore
            backup) ou localmente com a CLI.
          </li>
        </ol>
        <p className="text-sm text-amber-800">
          Depois de criar o projeto novo:{" "}
          <strong>Authentication → Providers → Email</strong> deve estar ativo.
          Reinicia <code className="font-mono text-xs">npm run dev</code> após
          alterar o <code className="font-mono text-xs">.env.local</code>.
        </p>
      </section>

      <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-zinc-900">
          Login com Google (OAuth)
        </h2>
        <ol className="list-decimal space-y-3 pl-6 text-sm text-zinc-600">
          <li>
            No Supabase: <strong>Authentication → Providers → Google</strong> →
            ativa o provider.
          </li>
          <li>
            Cria credenciais OAuth em{" "}
            <a
              href="https://console.cloud.google.com/apis/credentials"
              className="font-semibold text-emerald-600 hover:text-emerald-500"
            >
              Google Cloud Console
            </a>
            . Tipo: <strong>Web application</strong>.
          </li>
          <li>
            Authorized redirect URI (copia do Supabase):{" "}
            <code className="font-mono text-xs">
              https://&lt;project-ref&gt;.supabase.co/auth/v1/callback
            </code>
          </li>
          <li>
            Cola Client ID e Client Secret no provider Google do Supabase.
          </li>
          <li>
            Em <strong>Authentication → URL Configuration</strong>, adiciona{" "}
            <code className="font-mono text-xs">http://localhost:3000/auth/callback</code>{" "}
            em Redirect URLs (e o domínio de produção quando existir).
          </li>
          <li>
            O Supabase faz <strong>automatic linking</strong> quando o e-mail do
            Google coincide com uma conta existente já confirmada — o jogador
            mantém o mesmo registo em <code className="font-mono text-xs">players</code>.
          </li>
        </ol>
      </section>

      <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-zinc-900">
          Preparar base de dados
        </h2>
        <ol className="list-decimal space-y-3 pl-6 text-sm text-zinc-600">
          <li>
            Abre o painel do Supabase → <strong>SQL Editor</strong>.
          </li>
          <li>
            Copia o conteúdo de{" "}
            <code className="font-mono text-xs">supabase/schema.sql</code> e
            executa no projeto. O script cria as tabelas iniciales:{" "}
            <code className="font-mono text-xs">cities</code>,{" "}
            <code className="font-mono text-xs">players</code>,{" "}
            <code className="font-mono text-xs">action_types</code>,{" "}
            <code className="font-mono text-xs">action_logs</code>,{" "}
            <code className="font-mono text-xs">events</code> e vistas de apoio.
          </li>
          <li>
            Em seguida, executa <code className="font-mono text-xs">supabase/onboarding.sql</code> para ativar a trigger
            que cria entradas em <code className="font-mono text-xs">players</code> quando um novo utilizador é registado.
          </li>
          <li>
            Garante que existe pelo menos uma entrada em <code className="font-mono text-xs">public.cities</code> (ex.: Lisboa). O onboarding obriga a escolher uma cidade.
          </li>
          <li>
            (Opcional) Executa <code className="font-mono text-xs">supabase/seeds.sql</code> para popular cidades adicionais, ações e eventos de teste.
          </li>
          <li>
            Reexecuta <code className="font-mono text-xs">supabase/schema.sql</code> após atualizações para aplicar políticas RLS (as tabelas `players`, `cities` e `action_types` já ficam protegidas).
          </li>
          <li>
            Confirma em <strong>Table Editor</strong> se as estruturas foram
            criadas e, se necessário, adiciona dados de teste mínimos (ex. 1
            cidade).
          </li>
        </ol>
      </section>

      <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-zinc-900">
          Comandos disponíveis
        </h2>
        <ul className="space-y-3 text-sm text-zinc-600">
          <li>
            <code className="rounded bg-zinc-100 px-2 py-1 font-mono text-xs text-zinc-700">
              npm run dev
            </code>{" "}
            — arranca o servidor de desenvolvimento Next.js.
          </li>
          <li>
            <code className="rounded bg-zinc-100 px-2 py-1 font-mono text-xs text-zinc-700">
              npm run lint
            </code>{" "}
            — executa o ESLint com as regras de projeto.
          </li>
          <li>
            <code className="rounded bg-zinc-100 px-2 py-1 font-mono text-xs text-zinc-700">
              npm run build
            </code>{" "}
            — gera a build de produção para validação.
          </li>
        </ul>
      </section>

      <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-zinc-900">
          Organização do código
        </h2>
        <ul className="list-disc space-y-2 pl-6 text-sm text-zinc-600">
          <li>
            <code className="font-mono text-xs">src/app</code> — rotas App Router e
            componentes server/client.
          </li>
          <li>
            <code className="font-mono text-xs">src/lib/supabase</code> — clientes Supabase
            (browser, server e admin).
          </li>
          <li>
            <code className="font-mono text-xs">src/components</code> — componentes partilháveis
            (a criar nas próximas iterações).
          </li>
        </ul>
      </section>

      <footer className="flex items-center justify-between border-t border-zinc-200 pt-6 text-sm text-zinc-500">
        <span>Última atualização: {new Date().toLocaleDateString("pt-PT")}</span>
        <Link
          href="/"
          className="font-semibold text-emerald-600 transition hover:text-emerald-500"
        >
          ← Voltar ao painel
        </Link>
      </footer>
    </main>
  );
}

