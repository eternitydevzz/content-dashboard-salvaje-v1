"use client";
// D · Calendario: las publicaciones de tus cuentas en su día, por mes o por semana. Un color por cuenta (la leyenda es el
// propio selector) y, al pulsar una, su ficha. Una programada se mueve desde la ficha o arrastrándola, siempre confirmando. En móvil los días van uno debajo de otro.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, ExternalLink, Plus, X } from "lucide-react";
import type { ClaveTexto } from "@/i18n/textos";
import { aEntrada, clave, colorDeCuenta, diasDeLaSemana, enlaceCrear, porDia, semanasDelMes, type EntradaCalendario } from "@/lib/calendario";
import { llamar, type Resultado } from "@/lib/llamar";
import type { PublicacionLista } from "@/lib/publicaciones";
import { avisosIdioma, estadoVisible, valorFechaLocal } from "@/lib/publicar-ui";
import { AvisoFallo, Cargando, Vacio } from "./Estados";
import { useIdioma } from "./Idioma";
import { leerCarga, useCarga, type Carga } from "./useCarga";
import { enfocarAlMontar, useVentanaModal } from "./useVentanaModal";

interface Cuenta { id: string; usuario: string }
type Pagina = { publicaciones: PublicacionLista[]; siguiente: string | null };

/** GET /api/publicaciones va por páginas: las lee todas (las fechas de la ruta ya acotan cuántas son). */
async function leerTodas<T>(ruta: string): Promise<Resultado<T>> {
  const publicaciones: PublicacionLista[] = [];
  for (let antes = ""; ; ) {
    const r = await llamar<Pagina>(`${ruta}${antes && `&antes=${encodeURIComponent(antes)}`}`);
    if (r.error) return r;
    publicaciones.push(...r.datos.publicaciones);
    if (!r.datos.siguiente) return { datos: { publicaciones, siguiente: null } as T, estado: r.estado };
    antes = r.datos.siguiente;
  }
}

function useEntradas(desde: string, hasta: string) {
  const [carga, setCarga] = useState<Carga<Pagina>>({ cargando: true });
  const turnos = useRef({ actual: 0 });
  const recargar = useCallback(
    () => leerCarga<Pagina>(`/api/publicaciones?limite=1000&desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`, turnos.current, setCarga, leerTodas),
    [desde, hasta],
  );
  useEffect(() => {
    const t = turnos.current;
    void recargar();
    return () => {
      t.actual++;
    };
  }, [recargar]);
  return { carga, recargar };
}

/** Cuántas se ven de un día antes de «+N más». */
const VISIBLES = { mes: 3, semana: 8 };
const TIPOS: Record<string, ClaveTexto> = { carrusel: "c7.pub_tipo_carrusel", trial: "c.pub_tipo_trial_corto" };

export function CalCalendario() {
  const { t, idioma } = useIdioma();
  const local = idioma === "en" ? "en-GB" : "es-ES";
  const [vista, setVista] = useState<"mes" | "semana">("mes");
  const [dia, setDia] = useState(() => new Date());
  const [cuentaId, setCuentaId] = useState("");
  const [abiertos, setAbiertos] = useState<string[]>([]);
  const [ficha, setFicha] = useState<{ e: EntradaCalendario; propuesta: Date | null } | null>(null);
  /** Lo que pasó al mover la última: se dice encima del calendario, que se recarga. */
  const [aviso, setAviso] = useState<{ texto: string; mal: boolean } | null>(null);

  const esMes = vista === "mes";
  const dias = esMes ? semanasDelMes(dia.getFullYear(), dia.getMonth()).flat() : diasDeLaSemana(dia);
  const ultimo = dias[dias.length - 1];
  const cuentas = useCarga<{ cuentas: Cuenta[] }>("/api/cuentas");
  const { carga, recargar } = useEntradas(dias[0].toISOString(), new Date(ultimo.getFullYear(), ultimo.getMonth(), ultimo.getDate() + 1).toISOString());

  const lista = cuentas.carga.cargando ? [] : (cuentas.carga.datos?.cuentas ?? []);
  const indice = new Map(lista.map((c, i) => [c.id, i]));
  const nombreDe = (e: EntradaCalendario) => {
    const i = indice.get(e.cuenta_social_id);
    return i === undefined ? t("cal.cuenta_quitada") : `@${lista[i].usuario}`;
  };
  const entradas = (carga.cargando ? [] : (carga.datos?.publicaciones ?? [])).map(aEntrada).filter((e) => !cuentaId || e.cuenta_social_id === cuentaId);
  const deCadaDia = porDia(entradas);
  const delMes = (d: Date) => !esMes || d.getMonth() === dia.getMonth();
  const vacio = !dias.some((d) => delMes(d) && deCadaDia.has(clave(d)));

  const hora = (e: EntradaCalendario) => new Date(e.cuando).toLocaleTimeString(local, { hour: "2-digit", minute: "2-digit" });
  const movible = (e: EntradaCalendario) => e.estado === "programada" && Date.parse(e.cuando) > Date.now() && indice.has(e.cuenta_social_id);
  /** Soltar una programada en otro día: la misma hora, y la ficha pide confirmarlo. */
  function soltar(id: string, d: Date) {
    const e = entradas.find((x) => x.id === id);
    if (!e || !movible(e)) return;
    const h = new Date(e.cuando);
    if (clave(h) !== clave(d)) setFicha({ e, propuesta: new Date(d.getFullYear(), d.getMonth(), d.getDate(), h.getHours(), h.getMinutes()) });
  }
  function terminar(texto: string, mal: boolean) {
    setFicha(null);
    setAviso({ texto, mal });
    void recargar();
  }
  const titulo = esMes ? dia.toLocaleDateString(local, { month: "long", year: "numeric" }) : `${dias[0].toLocaleDateString(local, { day: "numeric", month: "short" })} – ${ultimo.toLocaleDateString(local, { day: "numeric", month: "short", year: "numeric" })}`;
  const mover = (n: 1 | -1) => setDia(esMes ? new Date(dia.getFullYear(), dia.getMonth() + n, 1) : new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + 7 * n));

  return (
    <section className="entra flex flex-col gap-4" aria-labelledby="titulo-pantalla">
      <div>
        <h1 id="titulo-pantalla" className="sr-only">{t("nav.calendario")}</h1>
        <p className="sub">{t("cal.sub")}</p>
      </div>

      <div className="vidrio tarjeta flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-borde btn-peq !min-h-10" aria-label={t(esMes ? "cal.mes_anterior" : "cal.semana_anterior")} onClick={() => mover(-1)}><ChevronLeft className="i14" /></button>
          <h2 className="min-w-[150px] text-center text-base font-bold first-letter:uppercase" aria-live="polite">{titulo}</h2>
          <button type="button" className="btn btn-borde btn-peq !min-h-10" aria-label={t(esMes ? "cal.mes_siguiente" : "cal.semana_siguiente")} onClick={() => mover(1)}><ChevronRight className="i14" /></button>
          <button type="button" className="btn btn-borde btn-peq !min-h-10" onClick={() => setDia(new Date())}>{t("cal.hoy")}</button>
        </div>
        <div className="periodos ml-auto" role="group" aria-label={t("cal.vista")}>
          {(["mes", "semana"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)}>{t(`cal.${v}`)}</button>
          ))}
        </div>
        {lista.length > 0 && (
          <div className="periodos w-full" role="group" aria-label={t("cal.cuentas")}>
            <button type="button" aria-pressed={!cuentaId} onClick={() => setCuentaId("")}>{t("cal.todas")}</button>
            {lista.map((c, i) => (
              <button key={c.id} type="button" aria-pressed={cuentaId === c.id} onClick={() => setCuentaId(c.id)}>
                <i aria-hidden="true" className="size-3 flex-none rounded-full border border-white" style={{ background: colorDeCuenta(i) }} />
                @{c.usuario}
              </button>
            ))}
          </div>
        )}
      </div>

      {aviso && <p key={aviso.texto} role={aviso.mal ? "alert" : "status"} tabIndex={-1} ref={enfocarAlMontar} className={`aviso-caja [overflow-wrap:anywhere] ${aviso.mal ? "" : "info"}`}>{aviso.texto}</p>}

      {cuentas.carga.cargando || carga.cargando ? (
        <Cargando />
      ) : cuentas.carga.fallo ? (
        <AvisoFallo tipo={cuentas.carga.fallo} reintentar={cuentas.recargar} />
      ) : carga.fallo ? (
        <AvisoFallo tipo={carga.fallo} reintentar={() => void recargar()} />
      ) : (
        <div className="vidrio tarjeta">
          {vacio && <Vacio texto={t(esMes ? "cal.vacio_mes" : "cal.vacio_semana")} boton={t("cal.crear")} href={`/publicar${cuentaId && `?cuenta=${encodeURIComponent(cuentaId)}`}`} />}
          <ol className="grid grid-cols-1 gap-1.5 md:grid-cols-7">
            {dias.map((d) => {
              const k = clave(d);
              const suyas = deCadaDia.get(k) ?? [];
              const crear = enlaceCrear(d, cuentaId);
              const vistas = abiertos.includes(k) ? suyas : suyas.slice(0, VISIBLES[vista]);
              return (
                <li
                  key={k}
                  data-dia={k}
                  onDragOver={(ev) => k >= clave(new Date()) && ev.preventDefault()}
                  onDrop={(ev) => { ev.preventDefault(); soltar(ev.dataTransfer.getData("text/plain"), d); }}
                  aria-current={k === clave(new Date()) ? "date" : undefined}
                  className={`min-w-0 flex-col gap-1.5 rounded-2xl border border-[var(--borde)] p-2 aria-[current=date]:border-2 aria-[current=date]:border-[var(--enfasis)] md:min-h-[118px] ${delMes(d) ? "flex bg-[var(--solido)]" : "hidden md:flex"}`}
                >
                  <span className="sub text-[12px]">{d.toLocaleDateString(local, { weekday: "short", day: "numeric", ...(delMes(d) ? {} : { month: "short" }) })}</span>
                  {vistas.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      data-publicacion={e.id}
                      draggable={movible(e)}
                      onDragStart={(ev) => ev.dataTransfer.setData("text/plain", e.id)}
                      onClick={() => { setAviso(null); setFicha({ e, propuesta: null }); }}
                      className="flex min-w-0 flex-col gap-1 rounded-xl border border-[var(--borde-fuerte)] bg-[var(--solido)] p-1.5 text-left hover:border-[var(--enfasis)]"
                    >
                      <span className="flex min-w-0 flex-wrap items-center gap-1">
                        <Hora e={e} indice={indice.get(e.cuenta_social_id)}>{hora(e)}</Hora>
                        <Estado e={e} />
                      </span>
                      <span className="line-clamp-2 text-[12px] leading-tight [overflow-wrap:anywhere]">{e.gancho?.trim() || t(TIPOS[e.tipo] ?? "c.pub_tipo_normal")}</span>
                      {indice.has(e.cuenta_social_id) ? <span className="sr-only">{nombreDe(e)}</span> : <span className="sub text-[12px]">{nombreDe(e)}</span>}
                    </button>
                  ))}
                  {suyas.length > vistas.length && (
                    <button type="button" className="btn btn-borde btn-peq" onClick={() => setAbiertos([...abiertos, k])}>{t("cal.mas", { n: suyas.length - vistas.length })}</button>
                  )}
                  {/* Ocupa todo el hueco libre del día: pulsar el hueco es pulsar el «+». */}
                  {crear && (
                    <Link href={crear} aria-label={t("cal.crear_dia", { dia: d.toLocaleDateString(local, { day: "numeric", month: "long" }) })} className="sub flex min-h-8 flex-1 items-end justify-end rounded-xl p-1 hover:text-[var(--enfasis)]"><Plus className="i14" /></Link>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {ficha && <Ficha key={ficha.e.id} e={ficha.e} inicial={ficha.propuesta} movible={movible(ficha.e)} cuenta={nombreDe(ficha.e)} local={local} alCerrar={() => setFicha(null)} alTerminar={terminar} />}
    </section>
  );
}

/** La hora sobre el color de su cuenta (gris si la cuenta ya no está). */
function Hora({ e, indice, children }: { e: EntradaCalendario; indice: number | undefined; children: React.ReactNode }) {
  return indice === undefined ? (
    <time dateTime={e.cuando} className="chip gris tabular-nums">{children}</time>
  ) : (
    <time dateTime={e.cuando} className="rounded-full px-2 py-0.5 text-[11.5px] font-semibold tabular-nums text-white" style={{ background: colorDeCuenta(indice) }}>{children}</time>
  );
}

function Estado({ e }: { e: EntradaCalendario }) {
  const { t } = useIdioma();
  if (e.estado === "programada") return <span className="chip">{t("cal.estado_programada")}</span>;
  // aEntrada ya convirtió «borrada en Instagram» en un estado propio.
  const { clave: texto, chip } = estadoVisible({ estado: e.estado, retirada_en: e.estado === "retirada" ? e.cuando : null });
  return <span className={`chip ${chip}`}>{t(texto as ClaveTexto)}</span>;
}

interface PropsFicha { e: EntradaCalendario; inicial: Date | null; movible: boolean; cuenta: string; local: string; alCerrar: () => void; alTerminar: (texto: string, mal: boolean) => void }

function Ficha({ e, inicial, movible, cuenta, local, alCerrar, alTerminar }: PropsFicha) {
  const { t, idioma } = useIdioma();
  const [valor, setValor] = useState(valorFechaLocal(inicial ?? new Date(e.cuando)));
  const [confirmando, setConfirmando] = useState(!!inicial);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const modal = useVentanaModal<HTMLDivElement>(alCerrar);
  const fecha = (iso: string) => new Date(iso).toLocaleString(local, { dateStyle: "full", timeStyle: "short" });
  const nueva = new Date(valor);

  async function mover() {
    setEnviando(true);
    setFallo(null);
    // `antes`: la hora que se veía; si otra pestaña o persona ya la cambió, el servidor no toca nada.
    const r = await llamar<{ avisos: string[]; avisos_en: string[] }>(`/api/publicaciones/${encodeURIComponent(e.id)}`, { metodo: "PATCH", cuerpo: { programada_para: nueva.toISOString(), antes: e.cuando } });
    if (!r.error) return alTerminar([t("cal.cambiada", { a: fecha(nueva.toISOString()) }), ...avisosIdioma(r.datos.avisos, r.datos.avisos_en, idioma)].join(" "), false);
    const motivo = r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje;
    if (r.error.codigo === "ya_movida" || r.error.codigo === "no_movible") return alTerminar(motivo, true);
    setEnviando(false);
    setConfirmando(false);
    setFallo(motivo);
  }

  // En un portal: el vidrio (backdrop-filter) encerraría la capa «fixed» dentro de la tarjeta.
  return createPortal(
    <div className="capa" onClick={(ev) => ev.target === ev.currentTarget && alCerrar()}>
      <div ref={modal} className="ventana flex flex-col gap-4" role="dialog" aria-modal="true" aria-labelledby="cal-ficha-titulo">
        <h2 id="cal-ficha-titulo">
          <span className="min-w-0 [overflow-wrap:anywhere]">{e.gancho?.trim() || t(TIPOS[e.tipo] ?? "c.pub_tipo_normal")}</span>
          <button autoFocus type="button" className="ml-auto grid size-10 flex-none place-items-center rounded-full border border-[var(--borde-fuerte)]" aria-label={t("cal.cerrar")} onClick={alCerrar}><X aria-hidden="true" className="i14" /></button>
        </h2>
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2">
          <dt className="sub">{t("cal.cuenta")}</dt>
          <dd className="[overflow-wrap:anywhere]">{cuenta}</dd>
          <dt className="sub">{t("cal.hora")}</dt>
          <dd>{fecha(e.cuando)}</dd>
          <dt className="sub">{t("cal.estado")}</dt>
          <dd><Estado e={e} /></dd>
        </dl>
        {fallo && <p role="alert" className="aviso-caja [overflow-wrap:anywhere]">{fallo}</p>}
        {movible && !confirmando && (
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="sub">{t("cal.nueva_hora")}</span>
              <input type="datetime-local" value={valor} onChange={(ev) => setValor(ev.target.value)} />
            </label>
            <button type="button" className="btn btn-borde" disabled={Number.isNaN(nueva.getTime()) || valor === valorFechaLocal(new Date(e.cuando))} onClick={() => setConfirmando(true)}>{t("cal.cambiar")}</button>
          </div>
        )}
        {movible && confirmando && (
          <div className="flex flex-col gap-3">
            <p tabIndex={-1} ref={enfocarAlMontar} className="font-semibold">{t("cal.pasar", { de: fecha(e.cuando), a: fecha(nueva.toISOString()) })}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primario" disabled={enviando} onClick={() => void mover()}>{t(enviando ? "cal.cambiando" : "cal.confirmar")}</button>
              <button type="button" className="btn btn-borde" disabled={enviando} onClick={() => setConfirmando(false)}>{t("cal.no_cambiar")}</button>
            </div>
          </div>
        )}
        {e.url && /^https?:\/\//.test(e.url) && (
          <a href={e.url} target="_blank" rel="noopener noreferrer" className="btn btn-borde self-start"><ExternalLink className="i14" />{t("c.pub_ver_post")}</a>
        )}
      </div>
    </div>,
    document.body,
  );
}
