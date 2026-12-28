"use client";
// «Tu nombre» en Ajustes → La app (28-dic, Cristian): cómo te llama Maestro.
import { useEffect, useState } from "react";
import { useIdioma } from "./Idioma";
import { guardarMiNombre, leerMiNombre, MAX_NOMBRE } from "@/lib/mi-nombre";

export function TuNombre() {
  const { t } = useIdioma();
  const [nombre, setNombre] = useState("");
  const [guardado, setGuardado] = useState(false);
  useEffect(() => setNombre(leerMiNombre(window.localStorage) ?? ""), []);
  return (
    <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); setNombre(guardarMiNombre(window.localStorage, nombre) ?? ""); setGuardado(true); }}>
      <label className="et !mb-0" htmlFor="tu-nombre">{t("d7.ajustes.tu_nombre")}</label>
      <div className="flex flex-wrap items-center gap-2">
        <input id="tu-nombre" className="min-w-0 flex-1" value={nombre} maxLength={MAX_NOMBRE} autoComplete="given-name" aria-describedby="ayuda-tu-nombre" onChange={(e) => { setNombre(e.target.value); setGuardado(false); }} />
        <button type="submit" className="btn btn-borde">{t("d7.ajustes.tu_nombre_guardar")}</button>
        {guardado && <span role="status" className="sub">{t("d7.ajustes.tu_nombre_guardado")}</span>}
      </div>
      <p id="ayuda-tu-nombre" className="sub">{t("d7.ajustes.tu_nombre_ayuda")}</p>
    </form>
  );
}
