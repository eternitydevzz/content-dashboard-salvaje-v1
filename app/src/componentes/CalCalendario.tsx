"use client";
// D · Calendario: las publicaciones de tus cuentas en su día, por mes o por semana. Un color por cuenta (la leyenda es el
// propio selector), el icono dice el estado y, al pulsar una, su ficha. Una programada se mueve desde la ficha o arrastrándola, siempre confirmando. En móvil los días van uno debajo de otro.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, CircleCheckBig, Clock, ExternalLink, EyeOff, Loader, Plus, TriangleAlert, X, type LucideIcon } from "lucide-react";
import type { ClaveTexto } from "@/i18n/textos";
import { aEntrada, clave, colorDeCuenta, diasDeLaSemana, enlaceCrear, porDia, semanasDelMes, type EntradaCalendario } from "@/lib/calendario";
import { llamar, type Resultado } from "@/lib/llamar";
import type { PublicacionLista } from "@/lib/publicaciones";
import { avisosIdioma, estadoVisible, valorFechaLocal } from "@/lib/publicar-ui";
import { AvisoFallo, Cargando, Vacio } from "./Estados";
import { useIdioma } from "./Idioma";
import { Pantalla } from "./Pantalla";
import { leerCarga, useCarga, type Carga } from "./useCarga";
import { enfocarAlMontar, useVentanaModal } from "./useVentanaModal";

interface Cuenta { id: string; usuario: string; red: string }
const SIGLA: Record<string, string> = { instagram: "IG", tiktok: "TT", youtube: "YT", facebook: "FB" };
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
const ICONOS: Record<string, LucideIcon> = { programada: Clock, publicada: CircleCheckBig, pendiente: Loader, fallida: TriangleAlert, retirada: EyeOff };
/** El color de una cuenta, para las piezas que lo leen de --c (gris si la cuenta ya no está). */
const conColor = (indice: number | undefined) => ({ "--c": indice === undefined ? "var(--texto-3)" : colorDeCuenta(indice) }) as CSSProperties;

export function CalCalendario() {
  const { t, idioma } = useIdioma();
  const local = idioma === "en" ? "en-GB" : "es-ES";
  const [vista, setVista] = useState<"mes" | "semana">("mes");
  const [dia, setDia] = useState(() => new Date());
  const [cuentaId, setCuentaId] = useState("");
  const [abiertos, setAbiertos] = useState<string[]>([]);
  const [ficha, setFicha] = useState<{ e: EntradaCalendario; propuesta: Date | null } | null>(null);
  /** El día sobre el que se arrastra una programada. */
  const [encima, setEncima] = useState("");
  /** En el móvil, los días que ya pasaron van escondidos hasta pedirlos. */
  const [verPasados, setVerPasados] = useState(false);
  /** Lo que pasó al mover la última: se dice encima del calendario, que se recarga. */
  const [aviso, setAviso] = useState<{ texto: string; mal: boolean } | null>(null);

  const esMes = vista === "mes";
  const dias = esMes ? semanasDelMes(dia.getFullYear(), dia.getMonth()).flat() : diasDeLaSemana(dia);
  const ultimo = dias[dias.length - 1];
  const cuentas = useCarga<{ cuentas: Cuenta[] }>("/api/cuentas");
  const { carga, recargar } = useEntradas(dias[0].toISOString(), new Date(ultimo.getFullYear(), ultimo.getMonth(), ultimo.getDate() + 1).toISOString());

  const lista = cuentas.carga.cargando ? [] : (cuentas.carga.datos?.cuentas ?? []);
  const indices = new Map(lista.map((c, i) => [c.id, i]));
  const nombreDe = (e: EntradaCalendario) => {
    const i = indices.get(e.cuenta_social_id);
    return i === undefined ? t("cal.cuenta_quitada") : `@${lista[i].usuario}`;
  };
  const entradas = (carga.cargando ? [] : (carga.datos?.publicaciones ?? [])).map(aEntrada).filter((e) => !cuentaId || e.cuenta_social_id === cuentaId);
  const deCadaDia = porDia(entradas);
  const delMes = (d: Date) => !esMes || d.getMonth() === dia.getMonth();
  const vacio = !dias.some((d) => delMes(d) && deCadaDia.has(clave(d)));

  const hora = (e: EntradaCalendario) => new Date(e.cuando).toLocaleTimeString(local, { hour: "2-digit", minute: "2-digit" });
  const movible = (e: EntradaCalendario) => e.estado === "programada" && Date.parse(e.cuando) > Date.now() && indices.has(e.cuenta_social_id);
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

  const hoy = clave(new Date());
  const hayHoy = clave(dias[0]) <= hoy && hoy <= clave(ultimo);
  const rutaCrear = `/publicar${cuentaId && `?cuenta=${encodeURIComponent(cuentaId)}`}`;

  return (
    <Pantalla titulo="nav.calendario" texto={t("d7.piezas.cal_sub")} acciones={<Link href={rutaCrear} className="btn btn-primario"><Plus aria-hidden="true" />{t("d7.piezas.cal_programar")}</Link>}>
      {lista.length > 0 && (
        <div className="cal-cuentas" role="group" aria-label={t("cal.cuentas")}>
          <button type="button" aria-pressed={!cuentaId} onClick={() => setCuentaId("")}>{t("cal.todas")}</button>
          {lista.map((c, i) => (
            <button key={c.id} type="button" aria-pressed={cuentaId === c.id} title={c.red} style={conColor(i)} onClick={() => setCuentaId(c.id)}>
              <SiglaRed red={c.red} />
              <span>@{c.usuario}</span>
            </button>
          ))}
        </div>
      )}

      <div className="cal-cab">
        <h2 aria-live="polite">{titulo}</h2>
        <button type="button" className="redondo" aria-label={t(esMes ? "cal.mes_anterior" : "cal.semana_anterior")} onClick={() => mover(-1)}><ChevronLeft aria-hidden="true" /></button>
        <button type="button" className="redondo" aria-label={t(esMes ? "cal.mes_siguiente" : "cal.semana_siguiente")} onClick={() => mover(1)}><ChevronRight aria-hidden="true" /></button>
        <button type="button" className="btn btn-borde" onClick={() => setDia(new Date())}>{t("cal.hoy")}</button>
        <div className="tabs der-a" role="group" aria-label={t("cal.vista")}>
          {(["mes", "semana"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)}>{t(`cal.${v}`)}</button>
          ))}
        </div>
      </div>

      {aviso && <p key={aviso.texto} role={aviso.mal ? "alert" : "status"} tabIndex={-1} ref={enfocarAlMontar} className={`aviso-caja [overflow-wrap:anywhere] ${aviso.mal ? "" : "info"}`}>{aviso.texto}</p>}

      {cuentas.carga.cargando || carga.cargando ? (
        <Cargando />
      ) : cuentas.carga.fallo ? (
        <AvisoFallo tipo={cuentas.carga.fallo} reintentar={cuentas.recargar} />
      ) : carga.fallo ? (
        <AvisoFallo tipo={carga.fallo} reintentar={() => void recargar()} />
      ) : (
        <>
          {vacio && <Vacio className="caja" texto={t(esMes ? "cal.vacio_mes" : "cal.vacio_semana")} boton={t("cal.crear")} href={rutaCrear} />}
          <div className={`mes ${esMes ? "" : "semana"}`}>
            {dias.slice(0, 7).map((d) => <div key={d.getDay()} className="dow" aria-hidden="true">{d.toLocaleDateString(local, { weekday: "short" })}</div>)}
            {hayHoy && clave(dias[0]) < hoy && (
              <button type="button" className="antes btn btn-borde" aria-expanded={verPasados} onClick={() => setVerPasados(!verPasados)}>{t(verPasados ? "d7.piezas.cal_ocultar_antes" : "d7.piezas.cal_antes")}</button>
            )}
            <ol className="contents">
              {dias.map((d) => {
                const k = clave(d);
                const suyas = deCadaDia.get(k) ?? [];
                const crear = enlaceCrear(d, cuentaId);
                const vistas = abiertos.includes(k) ? suyas : suyas.slice(0, VISIBLES[vista]);
                const numero = <><b aria-hidden="true">{d.getDate()}</b><span aria-hidden="true" className="txt">{d.toLocaleDateString(local, { weekday: "long" })}{k === hoy && `, ${t("cal.hoy").toLowerCase()}`}</span></>;
                const clases = ["dia", !delMes(d) && "fuera", k === hoy && "hoy", hayHoy && k < hoy && "pasado", verPasados && "ver", !suyas.length && "vacio", encima === k && "encima"];
                return (
                  <li
                    key={k}
                    data-dia={k}
                    onDragOver={(ev) => {
                      if (k < hoy) return;
                      ev.preventDefault();
                      setEncima(k);
                    }}
                    onDragLeave={() => setEncima("")}
                    onDrop={(ev) => { ev.preventDefault(); setEncima(""); soltar(ev.dataTransfer.getData("text/plain"), d); }}
                    aria-current={k === hoy ? "date" : undefined}
                    className={clases.filter(Boolean).join(" ")}
                  >
                    {/* El enlace ocupa todo el hueco libre del día (after:inset-0): pulsar el hueco es pulsar el «+». */}
                    {crear ? (
                      <Link href={crear} draggable={false} aria-label={t("cal.crear_dia", { dia: d.toLocaleDateString(local, { day: "numeric", month: "long" }) })} className="dia-n after:absolute after:inset-0 after:content-['']">{numero}<Plus aria-hidden="true" /></Link>
                    ) : (
                      <span className="dia-n">{numero}<span className="sr-only">{d.toLocaleDateString(local, { weekday: "long", day: "numeric", month: "long" })}</span></span>
                    )}
                    {vistas.map((e) => {
                      const indice = indices.get(e.cuenta_social_id);
                      const Icono = ICONOS[e.estado] ?? Loader;
                      const tipo = t(TIPOS[e.tipo] ?? "c.pub_tipo_normal");
                      return (
                        <button
                          key={e.id}
                          type="button"
                          data-publicacion={e.id}
                          draggable={movible(e)}
                          onDragStart={(ev) => ev.dataTransfer.setData("text/plain", e.id)}
                          onDragEnd={() => setEncima("")}
                          onClick={() => { setAviso(null); setFicha({ e, propuesta: null }); }}
                          className={`pub relative ${e.estado}`}
                          style={conColor(indice)}
                        >
                          <Icono aria-hidden="true" />
                          <time dateTime={e.cuando}>{hora(e)}</time>
                          <span className="g [overflow-wrap:anywhere]">{e.gancho?.trim() || tipo}</span>
                          <span className={esMes ? "sr-only" : "q"}>{t(textoEstado(e))}, {tipo}</span>
                          {/* Con más de 4 cuentas los colores se repiten: el nombre, a la vista. */}
                          <span className={indice === undefined || lista.length > 4 ? "q" : "sr-only"}>{nombreDe(e)}</span>
                        </button>
                      );
                    })}
                    {suyas.length > vistas.length && (
                      <button type="button" className="btn btn-texto btn-peq relative" onClick={() => setAbiertos([...abiertos, k])}>{t("cal.mas", { n: suyas.length - vistas.length })}</button>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="leyenda">
            <span><Clock aria-hidden="true" className="i14 text-[var(--enfasis)]" />{t("cal.estado_programada")}</span>
            <span><CircleCheckBig aria-hidden="true" className="i14 text-[var(--ok)]" />{t("c.pub_estado_publicada")}</span>
            <span><Loader aria-hidden="true" className="i14 text-[var(--aviso)]" />{t("d7.piezas.cal_pendiente")}</span>
            <span><TriangleAlert aria-hidden="true" className="i14 text-[var(--mal)]" />{t("c.pub_estado_fallida")}</span>
            <span>{t("d7.piezas.cal_color")}</span>
          </div>
        </>
      )}
      {ficha && <Ficha key={ficha.e.id} e={ficha.e} inicial={ficha.propuesta} movible={movible(ficha.e)} cuenta={nombreDe(ficha.e)} red={lista[indices.get(ficha.e.cuenta_social_id) ?? -1]?.red} color={conColor(indices.get(ficha.e.cuenta_social_id))} local={local} alCerrar={() => setFicha(null)} alTerminar={terminar} />}
    </Pantalla>
  );
}

const SiglaRed = ({ red }: { red: string }) => <span className="redsoc" aria-hidden="true">{SIGLA[red] ?? "?"}</span>;

// aEntrada ya convirtió «programada» y «borrada en Instagram» en estados propios.
const textoEstado = (e: EntradaCalendario) =>
  e.estado === "programada" ? "cal.estado_programada" : (estadoVisible({ estado: e.estado, retirada_en: e.estado === "retirada" ? e.cuando : null }).clave as ClaveTexto);

function Estado({ e }: { e: EntradaCalendario }) {
  const { t } = useIdioma();
  const Icono = ICONOS[e.estado] ?? Loader;
  const chip = e.estado === "programada" ? "" : estadoVisible({ estado: e.estado, retirada_en: e.estado === "retirada" ? e.cuando : null }).chip;
  return <span className={`chip ${chip}`}><Icono aria-hidden="true" className="i14" />{t(textoEstado(e))}</span>;
}

interface PropsFicha { e: EntradaCalendario; inicial: Date | null; movible: boolean; cuenta: string; red?: string; color: CSSProperties; local: string; alCerrar: () => void; alTerminar: (texto: string, mal: boolean) => void }

function Ficha({ e, inicial, movible, cuenta, red, color, local, alCerrar, alTerminar }: PropsFicha) {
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
    <div className="capa lado" onClick={(ev) => ev.target === ev.currentTarget && alCerrar()}>
      <div ref={modal} className="ventana flex flex-col gap-4" role="dialog" aria-modal="true" aria-labelledby="cal-ficha-titulo">
        <div className="fila">
          <Estado e={e} />
          <button autoFocus type="button" className="redondo cerrar" aria-label={t("cal.cerrar")} onClick={alCerrar}><X aria-hidden="true" /></button>
        </div>
        <h2 id="cal-ficha-titulo"><span className="min-w-0 [overflow-wrap:anywhere]">{e.gancho?.trim() || t(TIPOS[e.tipo] ?? "c.pub_tipo_normal")}</span></h2>
        <p className="s first-letter:uppercase">{fecha(e.cuando)}</p>
        <p className="fila" style={color}>
          {red && <SiglaRed red={red} />}
          <span className="min-w-0 [overflow-wrap:anywhere]">{cuenta}</span>
          <span className="chip gris">{t(TIPOS[e.tipo] ?? "c.pub_tipo_normal")}</span>
        </p>
        {fallo && <p role="alert" className="aviso-caja [overflow-wrap:anywhere]">{fallo}</p>}
        {movible && !confirmando && (
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-0 flex-1">
              <span className="et">{t("cal.nueva_hora")}</span>
              <input type="datetime-local" className="campo" value={valor} onChange={(ev) => setValor(ev.target.value)} />
            </label>
            <button type="button" className="btn btn-borde" disabled={Number.isNaN(nueva.getTime()) || valor === valorFechaLocal(new Date(e.cuando))} onClick={() => setConfirmando(true)}>{t("cal.cambiar")}</button>
            <p className="ay !mt-0 w-full">{t("d7.piezas.cal_arrastrar")}</p>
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
          <a href={e.url} target="_blank" rel="noopener noreferrer" className="btn btn-borde self-start"><ExternalLink aria-hidden="true" />{t("c.pub_ver_post")}</a>
        )}
      </div>
    </div>,
    document.body,
  );
}
