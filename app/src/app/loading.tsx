"use client";
// 5B.5: la carga de la marca a pantalla entera; el logo y el anillo los pinta la clase `carga` (marca.css).
import { useIdioma } from "@/componentes/Idioma";
import { FIRMA } from "@/lib/marca-app";

export default function CargaEntera() {
  const { t, marca } = useIdioma();
  return (
    <p className="carga entera" role="status">
      <span className="carga-nombre" data-de-marca>{marca.nombre}</span>
      {t("app.cargando")}
      <span className="firma">{FIRMA}</span>
    </p>
  );
}
