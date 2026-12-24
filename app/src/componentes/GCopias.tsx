"use client";
// Sistema → «Copia de seguridad» (F5-3): crear una copia de todo y volver a una anterior.
import { useState } from "react";
import { Archive } from "lucide-react";
import { llamar } from "@/lib/llamar";
import type { Copias } from "@/lib/copias";
import { AvisoFallo } from "./Estados";
import { Esqueleto } from "./Logs";
import { useCarga } from "./useCarga";
import { useIdioma } from "./Idioma";

export function GCopias() {
  const { t } = useIdioma();
  const c = useCarga<Copias>("/api/sistema/copias");
  const [nuevo, setNuevo] = useState<Copias | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const d = nuevo ?? (c.carga.cargando ? null : c.carga.datos);

  async function pedir(metodo: "POST" | "PUT", nombre?: string) {
    setOcupado(true);
    setFallo(null);
    const r = await llamar<Copias>("/api/sistema/copias", { metodo, cuerpo: nombre ? { nombre } : {} });
    setOcupado(false);
    setConfirmar(null);
    if (r.error) return setFallo(r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
    setNuevo(r.datos);
  }

  const titulo = (n: string) => {
    const [, antes, dia, h, m] = /^(antes-de-restaurar-)?(\S+)_(\d\d)(\d\d)\d\d$/.exec(n) ?? [];
    return `${dia} ${h}:${m}${antes ? ` · ${t("cop6.antes")}` : ""}`;
  };

  return (
    <div className="vidrio tarjeta flex flex-col gap-3">
      <h2 className="flex items-center gap-2 text-base font-bold"><Archive />{t("cop6.titulo")}</h2>
      <p className="sub">{t("cop6.sub")}</p>
      <button type="button" className="btn btn-primario self-start" disabled={ocupado} onClick={() => void pedir("POST")}>{t(ocupado ? "cop6.haciendo" : "cop6.crear")}</button>
      {fallo && <p role="alert" className="aviso-caja">{fallo}</p>}
      {!d ? (
        c.carga.cargando ? <Esqueleto filas={2} /> : c.carga.fallo ? <AvisoFallo tipo={c.carga.fallo} reintentar={c.recargar} /> : null
      ) : (
        <>
          {d.pendiente && <p role="status" className="aviso-caja info">{t("cop6.pendiente", { fecha: titulo(d.pendiente) })}</p>}
          {d.fallo && !d.pendiente && <p role="alert" className="aviso-caja">{t("cop6.fallo", { fecha: titulo(d.fallo) })}</p>}
          <ul className="flex flex-col">
            {d.copias.map((n) => (
              <li key={n} className="flex flex-wrap items-center gap-2 border-b border-[var(--borde)] py-2 last:border-b-0">
                <span className="min-w-0 flex-1">{titulo(n)}</span>
                {confirmar !== n && <button type="button" className="btn btn-borde btn-peq" disabled={ocupado} onClick={() => setConfirmar(n)}>{t("cop6.restaurar")}</button>}
                {confirmar === n && (
                  <div role="alertdialog" aria-label={t("cop6.restaurar")} className="aviso-caja flex w-full flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 basis-[200px]">{t("cop6.seguro")}</span>
                    <button type="button" className="btn btn-peligro btn-peq" disabled={ocupado} onClick={() => void pedir("PUT", n)}>{t("cop6.si")}</button>
                    <button type="button" className="btn btn-borde btn-peq" disabled={ocupado} onClick={() => setConfirmar(null)}>{t("cop6.no")}</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="sub [overflow-wrap:anywhere]">{t("cop6.donde")} <code className="clave">{d.carpeta}</code></p>
        </>
      )}
    </div>
  );
}
