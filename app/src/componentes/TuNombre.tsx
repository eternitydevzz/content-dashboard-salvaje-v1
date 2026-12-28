"use client";
// «Tu nombre» en Ajustes → La app (28-dic, Cristian): cómo te llama Maestro. Solo en modo local: en equipo el nombre es el del perfil.
import { useEffect, useState } from "react";
import { useIdioma } from "./Idioma";
import { llamar } from "@/lib/llamar";
import { guardarMiNombre, leerMiNombre, MAX_NOMBRE } from "@/lib/mi-nombre";

export function TuNombre() {
  const { t } = useIdioma();
  const [local, setLocal] = useState(false);
  const [nombre, setNombre] = useState("");
  const [guardado, setGuardado] = useState(false);
  useEffect(() => {
    let vivo = true;
    void llamar<{ modo?: unknown }>("/api/sesion").then((r) => {
      if (!vivo || r.error || r.datos.modo === "central") return;
      setNombre(leerMiNombre(window.localStorage) ?? "");
      setLocal(true);
    });
    return () => {
      vivo = false;
    };
  }, []);
  if (!local) return null;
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
