"use client";
// Mejoras 19-dic (decisiones 3 y 4 del dueño): las ediciones de un clip, cada una con su estilo, para elegir la favorita
// («Elegir esta» crea sus 5 versiones) o guardarla como estilo nuevo (POST /api/ediciones/:id/guardar-estilo).
import { createElement, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Palette, RotateCcw, Save } from "lucide-react";
import { llamar } from "@/lib/llamar";
import type { EdicionVista } from "@/lib/galeria-vista";
import { errorDeResultado } from "@/lib/pantallas-b";
import { useIdioma } from "./Idioma";

function GuardarEstilo({ e }: { e: EdicionVista }) {
  const { t } = useIdioma();
  const [abierto, setAbierto] = useState(false);
  const porDefecto = t("v2.copia_de_edicion", { estilo: e.estilo?.nombre ?? t("v2.historial_sin_pedido") });
  const [nombre, setNombre] = useState(porDefecto);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  async function guardar(ev: React.FormEvent) {
    ev.preventDefault();
    setEnviando(true);
    setAviso(null);
    const r = await llamar<{ estilo: { nombre: string } }>(`/api/ediciones/${encodeURIComponent(e.id)}/guardar-estilo`, { metodo: "POST", cuerpo: { nombre: nombre.trim() || porDefecto } });
    setEnviando(false);
    if (r.error) return setAviso({ ok: false, texto: r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje });
    setAbierto(false);
    setAviso({ ok: true, texto: t("v2.guardar_estilo_ok", { nombre: r.datos.estilo.nombre }) });
  }

  return (
    <>
      {!abierto && (
        <button type="button" className="btn btn-borde btn-peq" onClick={() => { setAviso(null); setAbierto(true); }}>
          <Save className="i14" aria-hidden="true" />
          {t("v2.guardar_estilo")}
        </button>
      )}
      {abierto && (
        <form onSubmit={guardar} className="flex w-full flex-col gap-2">
          <label className="et !mt-0" htmlFor={`gest-${e.id}`}>{t("v2.guardar_estilo_nombre")}</label>
          <input id={`gest-${e.id}`} value={nombre} onChange={(x) => setNombre(x.target.value)} maxLength={60} autoComplete="off" disabled={enviando} />
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primario btn-peq" disabled={enviando}>{t("v2.guardar_estilo_si")}</button>
            <button type="button" className="btn btn-borde btn-peq" disabled={enviando} onClick={() => setAbierto(false)}>{t("b.vid.cancelar")}</button>
          </div>
        </form>
      )}
      {aviso && (
        <p role={aviso.ok ? "status" : "alert"} className={`aviso-caja w-full ${aviso.ok ? "info" : ""}`}>
          {aviso.texto} {aviso.ok && <Link className="font-semibold underline underline-offset-2" href="/estilos">{t("e.edi_ir_estilos")}</Link>}
        </p>
      )}
    </>
  );
}

/**
 * F2-23: una edición fallida dice por qué (el motivo guardado en su trabajo, no solo «falló») y deja reintentar con el
 * mismo estilo. Antes de repetir se dice que puede volver a llamar a Claude. `alReintentar` devuelve el motivo si no arranca.
 */
function Fallida({ e, bloqueado, alReintentar }: { e: EdicionVista; bloqueado: boolean; alReintentar?: (estilo_id: string) => Promise<string | null> }) {
  const { t, idioma } = useIdioma();
  const [preguntando, setPreguntando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const estilo = e.estilo?.id;

  async function reintentar() {
    setPreguntando(false);
    setEnviando(true);
    setFallo(await alReintentar!(estilo!));
    setEnviando(false);
  }

  return (
    <>
      <p className="sub [overflow-wrap:anywhere]">{errorDeResultado(e.fallo, idioma) ?? t("v2.historial_fallida")}</p>
      {estilo && alReintentar && !preguntando && (
        <button type="button" className="btn btn-borde btn-peq self-start" disabled={bloqueado || enviando} onClick={() => { setFallo(null); setPreguntando(true); }}>
          <RotateCcw className="i14" aria-hidden="true" />
          {t("v2.reintentar")}
        </button>
      )}
      {preguntando && (
        <div className="flex flex-col gap-2">
          <p className="sub">{t("v2.reintentar_aviso")}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primario btn-peq" onClick={() => void reintentar()}>{t("v2.reintentar_si")}</button>
            <button type="button" className="btn btn-borde btn-peq" onClick={() => setPreguntando(false)}>{t("b.vid.cancelar")}</button>
          </div>
        </div>
      )}
      {fallo && <p role="alert" className="aviso-caja w-full [overflow-wrap:anywhere]">{fallo}</p>}
    </>
  );
}

/** El <hyperframes-player> del repo (motores/comun/vendor), una sola vez por página. */
function cargarPlayer(edicionId: string) {
  if (customElements.get("hyperframes-player") || document.querySelector("script[data-hf-player]")) return;
  const s = document.createElement("script");
  s.src = `/api/ediciones/${encodeURIComponent(edicionId)}/vista/hyperframes-player.global.js`;
  s.dataset.hfPlayer = "";
  document.head.appendChild(s);
}

/**
 * Fase 5.4 · Vista rápida: la edición montada sin renderizar, en el reproductor, con saltos al 10 %, 50 % y 90 %.
 * «Renderizar» sigue desde lo montado (sin Claude); «Descartar» la quita. `alCambiar` vuelve a leer la lista.
 */
function Montada({ e, bloqueado, alCambiar }: { e: EdicionVista; bloqueado: boolean; alCambiar?: () => void }) {
  const { t } = useIdioma();
  const [ocupado, setOcupado] = useState<"renderizar" | "descartar" | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  const id = encodeURIComponent(e.id);
  useEffect(() => cargarPlayer(e.id), [e.id]);

  function ir(fraccion: number) {
    const p = caja.current?.querySelector("hyperframes-player") as (HTMLElement & { duration?: number; seek?: (s: number) => void; pause?: () => void }) | null;
    if (!p || typeof p.seek !== "function" || !p.duration) return;
    p.pause?.();
    p.seek(p.duration * fraccion);
  }

  async function pedir(que: "renderizar" | "descartar") {
    setFallo(null);
    setOcupado(que);
    const r = await llamar(`/api/ediciones/${id}/${que}`, { metodo: "POST" });
    setOcupado(null);
    if (r.error) return setFallo(r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
    alCambiar?.();
  }

  return (
    <>
      <div ref={caja} data-vista-rapida={e.id}>
        {createElement("hyperframes-player", { src: `/api/ediciones/${id}/vista/index.html`, controls: true, className: "block aspect-[9/16] w-full overflow-hidden rounded-xl bg-black" })}
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("v2.vista_titulo")}>
        {[10, 50, 90].map((p) => (
          <button key={p} type="button" className="btn btn-borde btn-peq" onClick={() => ir(p / 100)}>{t("v2.vista_ir", { p })}</button>
        ))}
      </div>
      <p className="sub">{t("v2.vista_difiere")}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primario btn-peq" disabled={bloqueado || ocupado !== null} onClick={() => void pedir("renderizar")}>
          {ocupado === "renderizar" ? t("v2.vista_renderizando") : t("v2.vista_renderizar")}
        </button>
        <button type="button" className="btn btn-borde btn-peq" disabled={ocupado !== null} onClick={() => void pedir("descartar")}>{t("v2.vista_descartar")}</button>
      </div>
      <p className="sub">{t("v2.vista_renderizar_ayuda")}</p>
      {fallo && <p role="alert" className="aviso-caja w-full [overflow-wrap:anywhere]">{fallo}</p>}
    </>
  );
}

/** Las ediciones hechas (o en marcha) del clip. `alElegir` recibe el clip editado de la elegida. */
export function VEdiciones({ ediciones, bloqueado, alElegir, alReintentar, alCambiar }: { ediciones: EdicionVista[]; bloqueado: boolean; alElegir: (clip_id: string) => void; alReintentar?: (estilo_id: string) => Promise<string | null>; alCambiar?: () => void }) {
  const { t } = useIdioma();
  if (!ediciones.length) return null;
  return (
    <section className="vidrio tarjeta" aria-labelledby="v2-elegir-edicion">
      <h2 id="v2-elegir-edicion" className="titulo-seccion">{t("v2.ediciones_elegir")}</h2>
      <p className="sub mb-3 mt-1">{t("v2.ediciones_elegir_sub")}</p>
      <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(180px,1fr))]">
        {ediciones.map((e) => {
          const hecha = e.estado === "hecha" && e.clip_id;
          const id = e.clip_id ? encodeURIComponent(e.clip_id) : "";
          return (
            <li key={e.id} className="flex flex-col gap-2 rounded-2xl border border-[var(--borde)] bg-[var(--solido)] p-2.5">
              {hecha ? (
                <video src={`/api/clips/${id}/video`} poster={`/api/clips/${id}/poster`} controls playsInline preload="metadata" className="aspect-[9/16] w-full rounded-xl bg-black object-cover" aria-label={t("v2.historial_n", { n: e.numero })} />
              ) : e.compuesta ? null : (
                <div className="esqueleto aspect-[9/16] w-full !rounded-xl" aria-hidden="true" />
              )}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="chip gris">{t("v2.historial_n", { n: e.numero })}</span>
                {e.estilo && (
                  <span className="chip min-w-0 [overflow-wrap:anywhere]">
                    <Palette aria-hidden="true" className="!h-3.5 !w-3.5" />
                    {e.estilo.nombre}
                  </span>
                )}
              </div>
              {hecha ? (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-primario btn-peq" disabled={bloqueado} onClick={() => alElegir(e.clip_id!)}>
                    <Check className="i14" aria-hidden="true" />
                    {t("v2.elegir_esta")}
                  </button>
                  <GuardarEstilo e={e} />
                </div>
              ) : e.compuesta ? (
                <Montada e={e} bloqueado={bloqueado} alCambiar={alCambiar} />
              ) : e.estado === "fallida" ? (
                <Fallida e={e} bloqueado={bloqueado} alReintentar={alReintentar} />
              ) : (
                <p className="sub">{t("v2.historial_en_curso")}</p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
