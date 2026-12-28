import { Inicio } from "@/componentes/Inicio";

export const dynamic = "force-dynamic";

// F6: con sesión, Inicio; sin sesión, Inicio manda a la entrada (/bienvenida).
export default function PaginaInicio() {
  return <Inicio />;
}
