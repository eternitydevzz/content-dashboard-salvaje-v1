"use client";
// F4-2: una dirección que no existe, en el idioma de la app y con salida (la de Next sale en inglés y sin botón).
import Link from "next/link";
import { useIdioma } from "@/componentes/Idioma";

export default function NoEncontrada() {
  const { t } = useIdioma();
  return (
    <section className="vidrio tarjeta flex flex-col items-start gap-3">
      <h1 className="text-lg font-semibold">{t("app.no_existe")}</h1>
      <p className="sub">{t("app.no_existe_sub")}</p>
      <Link className="btn btn-primario" href="/">{t("app.volver_inicio")}</Link>
    </section>
  );
}
