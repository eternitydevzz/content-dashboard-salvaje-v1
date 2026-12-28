"use client";
import Link from "next/link";
import { Upload } from "lucide-react";
import { useIdioma } from "@/componentes/Idioma";
import { Pantalla } from "@/componentes/Pantalla";
import { ContenidoPublicado } from "./ContenidoPublicado";

// F5a: Contenido publicado (solo en el menú del usuario, modo central). Solo lectura.
export default function PaginaPublicado() {
  const { t } = useIdioma();
  return (
    <Pantalla titulo="v2.nav.publicado" texto={t("d7.publicar.pubd_sub")} acciones={<Link className="btn btn-primario" href="/brutos"><Upload aria-hidden="true" />{t("d7.publicar.pubd_compartir")}</Link>}>
      <ContenidoPublicado />
    </Pantalla>
  );
}
