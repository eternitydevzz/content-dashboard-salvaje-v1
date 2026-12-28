"use client";
// 5B.5: la carga de la marca a pantalla entera; el logo y el anillo los pinta la clase `carga` (marca.css).
import { useIdioma } from "@/componentes/Idioma";

export default function CargaEntera() {
  const { t } = useIdioma();
  return <p className="carga entera" role="status">{t("app.cargando")}</p>;
}
