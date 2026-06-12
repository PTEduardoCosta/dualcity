import Link from "next/link";

type NavItem = {
  label: string;
  description: string;
  href: string;
  status?: "active" | "disabled";
};

const NAV_ITEMS: NavItem[] = [
  {
    label: "Simulação",
    description: "Dashboard live dos bots e da cidade.",
    href: "/sim",
    status: "active",
  },
  {
    label: "Perfil",
    description: "Resumo da personagem, energia e reputação.",
    href: "#perfil",
    status: "active",
  },
  {
    label: "Ações",
    description: "Missões disponíveis e ciclo diário.",
    href: "#acoes",
    status: "active",
  },
  {
    label: "Economia",
    description: "Negócios, investimentos e fluxo de créditos.",
    href: "#economia",
    status: "active",
  },
  {
    label: "Rede Social",
    description: "Alianças, comunicações e cargos.",
    href: "#rede",
    status: "active",
  },
];

export function DashboardSidebar() {
  return (
    <aside className="flex h-full flex-col gap-8 rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-emerald-500">
          Duality
        </p>
        <h1 className="text-2xl font-semibold text-zinc-900">
          Painel da Cidade
        </h1>
        <p className="text-sm text-zinc-500">
          Usa esta coluna para navegar entre os subsistemas do MVP. Perfil,
          ações, economia e rede social estão activos.
        </p>
      </header>

      <nav className="grid gap-3">
        {NAV_ITEMS.map((item) => {
          const isDisabled = item.status === "disabled";
          return (
            <Link
              key={item.href}
              href={isDisabled ? "#" : item.href}
              className={`group grid gap-2 rounded-2xl border border-zinc-200 p-4 transition hover:border-emerald-200 ${
                isDisabled ? "opacity-60" : ""
              }`}
              aria-disabled={isDisabled}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-zinc-900">
                  {item.label}
                </span>
                <span
                  className={`h-2 w-2 rounded-full transition ${
                    item.status === "active"
                      ? "bg-emerald-500"
                      : "bg-zinc-300 group-hover:bg-emerald-400"
                  }`}
                />
              </div>
              <p className="text-xs text-zinc-500">{item.description}</p>
            </Link>
          );
        })}
      </nav>

      <footer className="mt-auto rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-700">
        Roadmap: Sidebar pronta para receber módulos futuros (ações,
        economia, rede social). Esta versão é focada em prototipar o ciclo de
        energia/pressão e a presença de cidades.
      </footer>
    </aside>
  );
}

