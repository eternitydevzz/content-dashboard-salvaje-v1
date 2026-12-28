"use client";
// El resumen del día (28-dic, Cristian): al entrar o recargar, Maestro saluda y cuenta lo que toca, lo que sale hoy, las vistas
// desde ayer y lo que falló. Una vez por carga de la página; a quien entra por primera vez le sale antes el recorrido.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { X } from "lucide-react";
import { useIdioma } from "./Idioma";
import { useVentanaModal } from "./useVentanaModal";
import { claveSaludo } from "./Cabecera";
import { botonDelCartel, type ResumenInicio } from "./Inicio";
import { localDe, numero } from "@/lib/formato-graficos";
import { debeSalirResumen } from "@/lib/resumen-dia";
import { EVENTO_MAESTRO } from "@/lib/maestro";

// Por carga de la página: al navegar dentro de la app no vuelve a salir; al recargar, sí.
let yaSalio = false;

export function ResumenDelDia({ resumen }: { resumen: ResumenInicio }) {
  const [abierto, setAbierto] = useState(() => typeof window !== "undefined" && debeSalirResumen(yaSalio, window.localStorage));
  useEffect(() => {
    yaSalio = true;
  }, []);
  return abierto ? <VentanaDelDia resumen={resumen} alCerrar={() => setAbierto(false)} /> : null;
}

export function VentanaDelDia({ resumen, alCerrar }: { resumen: ResumenInicio; alCerrar: () => void }) {
  const { t, idioma } = useIdioma();
  const modal = useVentanaModal<HTMLDivElement>(alCerrar);
  const entendido = useRef<HTMLButtonElement>(null);
  useEffect(() => entendido.current?.focus(), []);
  const { cartel: c, dia } = resumen;
  const hora = (iso: string) => new Date(iso).toLocaleTimeString(localDe(idioma), { hour: "2-digit", minute: "2-digit" });
  const n = (clave: "vistas" | "fallidas" | "trabajos", cuantos: number) => t(`d7.dia.${clave}${cuantos === 1 ? "_1" : ""}`, { n: numero(cuantos, idioma) });
  const fallos = (dia.fallidas ?? 0) + dia.trabajosFallidos;
  return createPortal(
    <div className="capa" onClick={(e) => e.target === e.currentTarget && alCerrar()}>
      <div ref={modal} className="ventana resumen-dia" role="dialog" aria-modal="true" aria-labelledby="dia-titulo">
        <h2 id="dia-titulo">
          <span className="orbe" aria-hidden="true" />
          <span className="flex-1">
            {t(claveSaludo(new Date()))}
            <small>{t("d7.dia.soy")}</small>
          </span>
          <button type="button" className="redondo cerrar" aria-label={t("v2.f2.cerrar")} onClick={alCerrar}>
            <X aria-hidden="true" />
          </button>
        </h2>
        <dl>
          {c && (
            <div>
              <dt>{t("d7.dia.toca")}</dt>
              <dd>
                <Link href={c.href} className="font-semibold text-[var(--enfasis)] underline underline-offset-4" onClick={alCerrar}>{t(botonDelCartel(c))}</Link>
              </dd>
            </div>
          )}
          {dia.programadas && (
            <div>
              <dt>{t("d7.dia.hoy_sale")}</dt>
              {dia.programadas.length ? (
                dia.programadas.map((p) => (
                  <dd key={p.id}>
                    <b>{hora(p.hora)}</b>
                    {p.usuario ? ` · @${p.usuario}` : ""}
                  </dd>
                ))
              ) : (
                <dd>{t("d7.dia.nada_programado")}</dd>
              )}
            </div>
          )}
          <div>
            <dt>{t("d7.dia.desde_ayer")}</dt>
            <dd>{dia.vistas === null ? t("d7.dia.sin_lecturas") : n("vistas", dia.vistas)}</dd>
          </div>
          <div>
            <dt>{t("d7.dia.fallos")}</dt>
            {fallos === 0 && <dd>{t("d7.dia.sin_fallos")}</dd>}
            {!!dia.fallidas && (
              <dd>
                <Link href="/publicar" className="text-[var(--mal)] underline underline-offset-4" onClick={alCerrar}>{n("fallidas", dia.fallidas)}</Link>
              </dd>
            )}
            {dia.trabajosFallidos > 0 && <dd className="text-[var(--mal)]">{n("trabajos", dia.trabajosFallidos)}</dd>}
          </div>
        </dl>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn btn-borde" onClick={() => { alCerrar(); window.dispatchEvent(new Event(EVENTO_MAESTRO)); }}>
            {t("d7.dia.preguntar")}
          </button>
          <button ref={entendido} type="button" className="btn btn-primario" onClick={alCerrar}>{t("d7.dia.entendido")}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
