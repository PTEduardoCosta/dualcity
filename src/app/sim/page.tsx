import { SimLiveDashboard } from "@/components/sim/sim-live-dashboard";

export const metadata = {
  title: "Simulação Live · Duality",
  description: "Dashboard em tempo real da simulação de bots",
};

export default function SimPage() {
  return <SimLiveDashboard />;
}
