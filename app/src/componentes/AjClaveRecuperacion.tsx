"use client";
// Ajustes → «Clave de recuperación» (F1-9): saca una nueva con la contraseña. Solo en local (en central no existe).
import { useEffect, useState } from "react";
import { ChevronDown, LifeBuoy } from "lucide-react";
import { llamar } from "@/lib/llamar";
import { CampoContrasena } from "./CampoContrasena";
import { ClaveRecuperacion } from "./Onboarding";
import { useIdioma } from "./Idioma";

export function AjClaveRecuperacion() {
  const { t } = useIdioma();
  const [local, setLocal] = useState(false);
  const [contrasena, setContrasena] = useState("");
  const [clave, setClave] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    void llamar<{ modo?: string }>("/api/sesion").then((s) => vivo && setLocal(!s.error && s.datos.modo !== "central"));
    return () => {
      vivo = false;
    };
  }, []);
  if (!local) return null;

  async function sacar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setFallo(null);
    const r = await llamar<{ clave_recuperacion: string }>("/api/sesion/clave-recuperacion", { metodo: "POST", cuerpo: { contrasena } });
    setOcupado(false);
    setContrasena("");
    if (r.error) return setFallo(r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
    setClave(r.datos.clave_recuperacion);
  }

  return (
    <details className="mas">
      <summary>
        <LifeBuoy aria-hidden="true" />
        <span>{t("rec6.titulo")}</span>
        <ChevronDown aria-hidden="true" />
      </summary>
      <div className="flex flex-col gap-3">
      {clave ? (
        <>
          <p className="sub">{t("onb.rec_nueva_clave")}</p>
          <ClaveRecuperacion clave={clave} />
          <button type="button" className="btn btn-borde self-start" onClick={() => setClave(null)}>{t("onb.clave_guardada")}</button>
        </>
      ) : (
        <form className="flex flex-col gap-3" onSubmit={(e) => void sacar(e)}>
          <p className="sub">{t("rec6.sub")}</p>
          <label className="flex flex-col gap-1.5">
            <span className="et !mb-0">{t("onb.contrasena")}</span>
            <CampoContrasena value={contrasena} onChange={(e) => setContrasena(e.target.value)} autoComplete="current-password" />
          </label>
          <button className="btn btn-borde self-start" disabled={!contrasena || ocupado}>{t("rec6.sacar")}</button>
        </form>
      )}
      {fallo && <p role="alert" className="aviso-caja">{fallo}</p>}
      </div>
    </details>
  );
}
