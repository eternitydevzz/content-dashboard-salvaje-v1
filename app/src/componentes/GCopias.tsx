"use client";
// Sistema → «Copia de seguridad» (F5-3): crear una copia de todo y volver a una anterior.
import { useState } from "react";
import { ChevronDown, Save } from "lucide-react";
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

  const [carpeta, setCarpeta] = useState<string | null>(null); // lo que se escribe; null = lo guardado

  async function pedir(metodo: "POST" | "PUT", nombre?: string, extra: Record<string, unknown> = {}) {
    setOcupado(true);
    setFallo(null);
    const r = await llamar<Copias>("/api/sistema/copias", { metodo, cuerpo: { ...(nombre ? { nombre } : {}), ...extra } });
    setOcupado(false);
    setConfirmar(null);
    if (r.error) return setFallo(r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
    setNuevo(r.datos);
    if ("destino" in extra) setCarpeta(null);
  }

  /** Una fila de copia con su «Restaurar» (las del Mac y las del otro disco se piden igual, con `externa`). */
  const fila = (n: string, externa: boolean) => {
    const clave = `${externa ? "x:" : ""}${n}`;
    return (
      <li key={clave} className="flex flex-wrap items-center gap-2 border-b border-[var(--borde)] py-2 last:border-b-0">
        <span className="min-w-0 flex-1">{titulo(n)}</span>
        {confirmar !== clave && <button type="button" className="btn btn-borde btn-peq" disabled={ocupado} onClick={() => setConfirmar(clave)}>{t("cop6.restaurar")}</button>}
        {confirmar === clave && (
          <div role="alertdialog" aria-label={t("cop6.restaurar")} className="aviso-caja flex w-full flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1 basis-[200px]">{t("cop6.seguro")}</span>
            <button type="button" className="btn btn-peligro btn-peq" disabled={ocupado} onClick={() => void pedir("PUT", n, externa ? { externa: true } : {})}>{t("cop6.si")}</button>
            <button type="button" className="btn btn-borde btn-peq" disabled={ocupado} onClick={() => setConfirmar(null)}>{t("cop6.no")}</button>
          </div>
        )}
      </li>
    );
  };

  const titulo = (n: string) => {
    const [, antes, dia, h, m] = /^(antes-de-restaurar-)?(\S+)_(\d\d)(\d\d)\d\d$/.exec(n) ?? [];
    return `${dia} ${h}:${m}${antes ? ` · ${t("cop6.antes")}` : ""}`;
  };

  return (
    <div className="caja flex flex-col gap-3">
      <div className="fila e">
        <div className="crece basis-60">
          <h2>{t("cop6.titulo")}</h2>
          <p className="xs">{t("cop6.sub")}</p>
        </div>
        <button type="button" className="btn btn-primario" disabled={ocupado} onClick={() => void pedir("POST")}><Save aria-hidden="true" />{t(ocupado ? "cop6.haciendo" : "cop6.crear")}</button>
      </div>
      {fallo && <p role="alert" className="aviso-caja">{fallo}</p>}
      {!d ? (
        c.carga.cargando ? <Esqueleto filas={2} /> : c.carga.fallo ? <AvisoFallo tipo={c.carga.fallo} reintentar={c.recargar} /> : null
      ) : (
        <>
          {d.pendiente && <p role="status" className="aviso-caja info">{t("cop6.pendiente", { fecha: titulo(d.pendiente) })}</p>}
          {d.fallo && !d.pendiente && <p role="alert" className="aviso-caja">{t("cop6.fallo", { fecha: titulo(d.fallo) })}</p>}
          <details className="mas">
            <summary><span>{t("d7.ajustes.copia_anterior")} <small>{d.copias.length}</small></span><ChevronDown aria-hidden="true" /></summary>
            <div>
              <ul className="flex flex-col">{d.copias.map((n) => fila(n, false))}</ul>
              <p className="ay [overflow-wrap:anywhere]">{t("cop6.donde")} <code className="clave">{d.carpeta}</code></p>
            </div>
          </details>

          {/* Fase 5.5: la misma copia, en otro disco. */}
          <details className="mas" open={(!!d.destino && !d.destino_disponible) || undefined}>
            <summary><span>{t("cop6.otro_titulo")}</span><ChevronDown aria-hidden="true" /></summary>
            <div className="flex flex-col gap-3">
          <p className="sub">{t("cop6.otro_sub")}</p>
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void pedir("PUT", undefined, { destino: (carpeta ?? d.destino ?? "").trim() || null }); }}>
            <div className="min-w-0 flex-1 basis-[240px]">
              <label className="et !mt-0" htmlFor="cop-destino">{t("cop6.otro_carpeta")}</label>
              <input id="cop-destino" value={carpeta ?? d.destino ?? ""} onChange={(e) => setCarpeta(e.target.value)} placeholder="/Volumes/MiDisco/copias" autoComplete="off" disabled={ocupado} />
            </div>
            <button className="btn btn-borde" disabled={ocupado || (carpeta ?? d.destino ?? "") === (d.destino ?? "")}>{t("cop6.otro_guardar")}</button>
          </form>
          {d.destino && !d.destino_disponible && <p role="alert" className="aviso-caja">{t("cop6.otro_desconectado")}</p>}
          {d.destino && d.destino_disponible && (
            <>
              <button type="button" className="btn btn-borde self-start" disabled={ocupado} onClick={() => void pedir("POST", undefined, { externa: true })}>{t(ocupado ? "cop6.haciendo" : "cop6.otro_crear")}</button>
              <ul className="flex flex-col">{d.externas.map((n) => fila(n, true))}</ul>
            </>
          )}
          <p className="sub">{t("cop6.otro_claves")}</p>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
