"use client";
// Inicio (D.7, sección «inicio» de docs/maqueta-nueva.html) contesta «¿qué hago ahora?»: el cartel con un solo botón, el camino de
// los vídeos en 5 pasos, los objetivos de hoy, las vistas de 7 días y lo que está en marcha (refresco cada 5 s). Lo demás, plegado:
// «Todo lo pendiente» y «Más datos» (Rendimiento y Metas del mes). Solo datos reales de GET que ya existen: si un dato no llega,
// no se enseña. El saludo lo pinta el marco. Sin sesión, manda a la entrada (/bienvenida).
// H11 (regla 22, FR-045): si la API no responde, no se dice «Todo al día»: aviso con Reintentar. Solo se va a la entrada cuando
// la API responde que no hay sesión, nunca porque falle.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AtSign, ChartLine, Check, ChevronDown, CircleAlert, Clapperboard, ListChecks, Loader, Send, Sparkles, TriangleAlert, Upload, type LucideIcon } from "lucide-react";
import { llamar } from "@/lib/llamar";
import type { ErrorApi } from "@/lib/errores-ui";
import { errorDeResultado } from "@/lib/pantallas-b";
import type { ClaveTexto } from "@/i18n/textos";
import type { LecturaGrafico } from "@/lib/metricas-graficos";
import type { ReelLista } from "@/lib/reels-calculos";
import { resumenPeriodo, type PubPeriodo } from "@/lib/rendimiento";
import { diaLocal, sumarDias } from "@/lib/crecimiento";
import { diaCorto, localDe, numero } from "@/lib/formato-graficos";
import { programadaPara } from "@/lib/publicar-ui";
import { nombreBruto } from "@/lib/galeria-vista";
import {
  avisosContenido,
  destinoTrabajo,
  objetivosDeHoy,
  tocaPublicar,
  type AvisoContenido,
  type BrutoNombre,
  type CuentaConMetas,
  type FilaTocaPublicar,
  type ObjetivoCuenta,
  type TipoPub,
  type TocaPublicar,
} from "@/lib/inicio-hoy";
import { Rendimiento, textoCambio } from "./InicioRendimiento";
import { MetasDelMes } from "./InicioMetas";
import { actualMes, type ActualMes, type Metas } from "@/lib/metas-calculos";
import { useIdioma } from "./Idioma";
import { resumenDelDia, type ResumenDia } from "@/lib/resumen-dia";
import { ResumenDelDia } from "./ResumenDia";
import { BotonReintentar, useFalloRed } from "./Conexion";

/** Las rutas que lee Inicio (todas GET, ninguna anota actividad). */
export const FUENTES_INICIO = [
  "/api/brutos",
  "/api/clips",
  "/api/publicaciones",
  "/api/metricas",
  "/api/trabajos",
  "/api/competencia",
  "/api/conexiones",
  "/api/reels",
  "/api/metas",
  "/api/cuentas",
  "/api/galeria",
] as const;

type Clip = { id: string; estado: "sin_versiones" | "con_versiones" | "publicado"; bruto_id?: string };
type Bruto = { id: string; nombre?: string | null; creado_en?: string };
type Publicacion = { id: string; estado: string; publicada_en: string | null; version_id?: string | null; tipo?: string; cuenta_social_id?: string; carrusel_id?: string | null; reintentable?: boolean; error?: string | null };
/** Lo que da GET /api/metricas; Rendimiento y Metas lo usan si llega. */
type Metrica = { publicacion_id: string; leida_en: string; vistas: number | null } & Partial<Omit<LecturaGrafico, "publicacion_id" | "leida_en" | "vistas">>;
/** `dominio`: los ids del objeto del trabajo (clip_id, bruto_id, estilo_id, validar_estilo_id…), si la API los da. */
type Trabajo = { id: string; tipo: string; estado: string; progreso: number; actualizado_en?: string; resultado?: unknown; dominio?: Record<string, unknown> | null; estilo_nombre?: string | null };
/** Lo que Inicio usa de GET /api/galeria (los vídeos con sus clips originales). */
type BrutoGaleria = { id: string; nombre: string | null; creado_en: string; clips: ClipInicio[] };
type ClipInicio = { id: string; estado: string; ediciones: number; primera_frase?: string | null; poster?: string | null };

const activo = (t: Trabajo) => t.estado === "en_cola" || t.estado === "en_curso";

/** H38: «tipo + objeto» de un trabajo, para saber si un fallido se repitió después y salió bien; null si no se sabe el objeto. */
function mismoTrabajo(t: Trabajo): string | null {
  const d = t.dominio;
  if (!d || typeof d !== "object") return null;
  const claves = Object.keys(d).filter((k) => typeof d[k] === "string").sort();
  return claves.length ? `${t.tipo}|${claves.map((k) => `${k}=${d[k] as string}`).join("|")}` : null;
}

/** H38: el fallido no se enseña si el mismo trabajo acabó bien después. */
function arregladoDespues(f: Trabajo, todos: Trabajo[]): boolean {
  const clave = mismoTrabajo(f);
  const cuando = f.actualizado_en ? Date.parse(f.actualizado_en) : NaN;
  if (!clave || !Number.isFinite(cuando)) return false;
  return todos.some((o) => o.estado === "hecho" && mismoTrabajo(o) === clave && !!o.actualizado_en && Date.parse(o.actualizado_en) > cuando);
}

/** Lo leído de cada fuente; null = esa petición falló (y lo que depende de ella no se enseña). */
export interface DatosInicio {
  brutos: Bruto[] | null;
  clips: Clip[] | null;
  publicaciones: Publicacion[] | null;
  /** metricas, competencia y conexiones: ausentes en el Inicio del modo central (allí no se leen). */
  metricas?: Metrica[] | null;
  trabajos: Trabajo[] | null;
  competencia?: { id: string; usuario: string }[] | null;
  conexiones?: { servicio: string; configurada: boolean }[] | null;
  /** Para «Lo mejor del periodo» (miniatura y gancho); opcional: sin él, Rendimiento sale sin miniaturas. */
  reels?: ReelLista[] | null;
  /** Metas del mes (diseño 2026-12-14-metas); null o ausente = no se pudo leer y la tarjeta no sale. */
  metas?: Metas | null;
  /** Cuentas con sus metas diarias (0037) y las versiones listas de cada una (GET /api/cuentas en local). */
  cuentas?: CuentaConMetas[] | null;
  versiones_listas?: Record<string, number> | null;
  /** Los vídeos con sus clips (GET /api/galeria), para los avisos de contenido. */
  galeria?: BrutoGaleria[] | null;
  /** Modo central (GET /api/central/objetivos): si quien mira puede poner metas y si lo publicado hoy es lo último leído (sin red). */
  puede_editar_metas?: boolean;
  objetivos_sin_conexion?: boolean;
  /** El primer error de las lecturas que fallaron (H11); sin él, todo lo que es null es que no llegó el dato. */
  error?: ErrorApi | null;
}

async function leer<T>(ruta: string, campo: string, errores: ErrorApi[]): Promise<T | null> {
  const r = await llamar<Record<string, unknown>>(ruta);
  if (r.error) {
    errores.push(r.error);
    return null;
  }
  const v = campo ? r.datos[campo] : r.datos;
  return v === undefined ? null : (v as T);
}

export async function cargarInicio(): Promise<DatosInicio> {
  const errores: ErrorApi[] = [];
  const leerUna = <T,>(ruta: string, campo: string) => leer<T>(ruta, campo, errores);
  const [brutos, clips, publicaciones, metricas, trabajos, competencia, conexiones, reels, metas, cuentas, galeria] = await Promise.all([
    leerUna<DatosInicio["brutos"]>("/api/brutos", "brutos"),
    leerUna<DatosInicio["clips"]>("/api/clips", "clips"),
    leerUna<DatosInicio["publicaciones"]>("/api/publicaciones", "publicaciones"),
    leerUna<DatosInicio["metricas"]>("/api/metricas", "metricas"),
    leerUna<DatosInicio["trabajos"]>("/api/trabajos", "trabajos"),
    leerUna<DatosInicio["competencia"]>("/api/competencia", "competencia"),
    leerUna<DatosInicio["conexiones"]>("/api/conexiones", "conexiones"),
    leerUna<ReelLista[]>("/api/reels", "reels"),
    leerUna<Metas>("/api/metas", "metas"),
    leerUna<{ cuentas?: CuentaConMetas[]; versiones_listas?: Record<string, number> }>("/api/cuentas", ""),
    leerUna<BrutoGaleria[]>("/api/galeria", "brutos"),
  ]);
  return {
    brutos,
    clips,
    publicaciones,
    metricas,
    trabajos,
    competencia,
    conexiones,
    reels,
    metas,
    cuentas: cuentas?.cuentas ?? null,
    versiones_listas: cuentas?.versiones_listas ?? null,
    galeria,
    error: errores[0] ?? null,
  };
}

/**
 * Modo central (19-dic, opción A): lo mismo que «Lo que toca hoy», «Toca publicar» y «Objetivos de hoy» del local, con las
 * cuentas, sus metas y lo publicado hoy por el equipo de GET /api/central/objetivos (en la zona del navegador).
 */
export async function cargarInicioCentral(): Promise<DatosInicio> {
  const errores: ErrorApi[] = [];
  const leerUna = <T,>(ruta: string, campo: string) => leer<T>(ruta, campo, errores);
  const zona = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  type Objetivos = { cuentas: CuentaConMetas[]; publicaciones: Publicacion[] | null; versiones_listas: Record<string, number>; puede_editar_metas: boolean; sin_conexion: boolean };
  const [brutos, clips, trabajos, galeria, obj] = await Promise.all([
    leerUna<DatosInicio["brutos"]>("/api/brutos", "brutos"),
    leerUna<DatosInicio["clips"]>("/api/clips", "clips"),
    leerUna<DatosInicio["trabajos"]>("/api/trabajos", "trabajos"),
    leerUna<BrutoGaleria[]>("/api/galeria", "brutos"),
    leerUna<Objetivos>(`/api/central/objetivos?zona=${encodeURIComponent(zona)}`, ""),
  ]);
  return {
    brutos,
    clips,
    trabajos,
    galeria,
    // Sin red y sin nada leído antes, las metas salen con 0 hechas y el aviso de que no se pudo leer.
    publicaciones: obj ? (obj.publicaciones ?? []) : null,
    cuentas: obj?.cuentas ?? null,
    versiones_listas: obj?.versiones_listas ?? null,
    puede_editar_metas: obj?.puede_editar_metas,
    objetivos_sin_conexion: obj?.sin_conexion,
    error: errores[0] ?? null,
  };
}

export type PasoInicio = { clave: ClaveTexto; href: string; n?: number };
/** Un trabajo de «Lo que toca hoy» con el vídeo del que es y a dónde lleva (diseño 2026-12-19). */
export type TrabajoInicio = Trabajo & { bruto: BrutoNombre | null; href: string | null };

/** El cartel de arriba: lo único que toca ahora, con a dónde lleva su botón y las fotos que enseña. */
export interface CartelInicio {
  tipo: "subir" | "publicar" | "editar" | "editado" | "cortar" | "nada" | "al_dia";
  href: string;
  /** El clip del que habla: su primera frase y su vídeo (o, en «cortar», solo el vídeo). */
  frase: string | null;
  bruto: BrutoNombre | null;
  /** «publicar» con metas: la cuenta a la que le falta y cuántas. */
  toca: FilaTocaPublicar | null;
  fotos: string[];
}
/** Los 5 pasos del camino; null = no se pudo leer. */
export type CaminoInicio = Record<"cortar" | "editar" | "publicar" | "programados" | "publicados", number | null>;

export interface ResumenInicio {
  /** null: falta algún dato para saber qué toca (nunca se inventa). */
  cartel: CartelInicio | null;
  camino: CaminoInicio;
  /** Primer día (sin vídeos): qué queda por conectar; null el resto de los días. */
  primerDia: { clave: "claude" | "cuenta" | "competencia"; hecho: boolean }[] | null;
  trabajos: TrabajoInicio[];
  avisos: AvisoContenido[];
  pasos: PasoInicio[];
  /** Objetivos de hoy por cuenta; null si /api/cuentas o /api/publicaciones fallaron. */
  objetivos: ObjetivoCuenta[] | null;
  toca: TocaPublicar | null;
  /** Modo central: false = sin metas no se ofrece ponerlas (lo hace el admin); true = lo publicado hoy es lo último leído. */
  puedeEditarMetas: boolean;
  objetivosSinConexion: boolean;
  /** H11: el error de lectura, y si «Lo que toca hoy» quedó sin datos por él (allí no se dice «vacío»). */
  error: ErrorApi | null;
  incompleto: { hoy: boolean };
  /** Inicio · Rendimiento (diseño 2026-12-14-inicio-rendimiento): null sin lecturas o si /api/metricas falló. */
  rendimiento: { lecturas: LecturaGrafico[]; publicaciones: PubPeriodo[] | null; reels: ReelLista[] | null; hoy: string } | null;
  /** Metas del mes (diseño 2026-12-14-metas): sale aunque no haya lecturas (para ponerlas); null si /api/metas falló. */
  metas: { metas: Metas; actual: ActualMes; hoy: string } | null;
  /** Lo que cuenta Maestro al entrar: lo programado para hoy, las vistas desde ayer y lo que falló. */
  dia: ResumenDia;
}

/** H12: un trabajo que falló sigue en «Lo que toca hoy» durante un día, con su mensaje. */
const DIA_MS = 24 * 60 * 60 * 1000;

/** Qué toca ahora, en el orden del camino visto desde el final: publicar lo listo, editar lo cortado, cortar lo subido. */
function cartelDe(d: DatosInicio, toca: TocaPublicar | null, sinCortar: Bruto[] | null, hayMas: boolean): CartelInicio | null {
  if (!d.brutos || !d.galeria || !sinCortar) return null;
  const clips = d.galeria.flatMap((b) => b.clips.map((c) => ({ ...c, bruto: { nombre: b.nombre, creado_en: b.creado_en } })));
  const foto = (c: ClipInicio) => c.poster ?? `/api/clips/${encodeURIComponent(c.id)}/poster`;
  // La foto del clip que toca va en medio (la segunda es la que queda delante).
  const fotos = (c?: ClipInicio) => {
    const otras = clips.filter((x) => x.id !== c?.id).slice(0, c ? 2 : 3).map(foto);
    return c ? [...otras.slice(0, 1), foto(c), ...otras.slice(1)] : otras;
  };
  const nada = { frase: null, bruto: null, toca: null, fotos: fotos() };
  const con = (tipo: CartelInicio["tipo"], c: (typeof clips)[number], href: string, fila: FilaTocaPublicar | null = null): CartelInicio => ({ tipo, href, frase: c.primera_frase || null, bruto: c.bruto, toca: fila, fotos: fotos(c) });
  const fila = toca?.filas[0] ?? null;
  if (!d.brutos.length && !clips.length && !fila) return { ...nada, tipo: "subir", href: "/videos" };
  const listo = clips.find((c) => c.estado === "versiones");
  if (listo && toca?.estado !== "cumplidas") {
    const clip = `clip=${encodeURIComponent(listo.id)}`;
    return con("publicar", listo, fila ? `${fila.href}&${clip}` : `/publicar?${clip}`, fila);
  }
  if (fila) return { ...nada, tipo: "publicar", href: fila.href, toca: fila };
  const cortado = clips.find((c) => c.estado === "sin_editar") ?? clips.find((c) => c.estado === "editado");
  if (cortado) return con(cortado.estado === "editado" ? "editado" : "editar", cortado, `/versiones?clip=${encodeURIComponent(cortado.id)}`);
  if (sinCortar.length) {
    const b = sinCortar[0];
    return { ...nada, tipo: "cortar", href: `/videos?bruto=${encodeURIComponent(b.id)}`, bruto: { nombre: b.nombre ?? null, creado_en: b.creado_en ?? "" } };
  }
  return { ...nada, tipo: hayMas ? "nada" : "al_dia", href: "/videos" };
}

export function resumenInicio(d: DatosInicio, ahora: Date): ResumenInicio {
  // Lecturas y publicaciones para Rendimiento y Metas (mismo cálculo).
  const lecturas: LecturaGrafico[] = (d.metricas ?? []).map((m, i) => ({
    id: m.id ?? String(i),
    publicacion_id: m.publicacion_id,
    leida_en: m.leida_en,
    vistas: m.vistas,
    likes: m.likes ?? null,
    comentarios: m.comentarios ?? null,
    compartidos: m.compartidos ?? null,
    guardados: m.guardados ?? null,
  }));
  // null si /api/publicaciones falló: «publicadas» sale «—», nunca 0.
  const pubs: PubPeriodo[] | null = d.publicaciones ? d.publicaciones.map((p) => ({ id: p.id, estado: p.estado, version_id: p.version_id ?? null, publicada_en: p.publicada_en })) : null;
  const hoy = diaLocal(ahora.toISOString());

  const objetivos = d.cuentas && d.publicaciones ? objetivosDeHoy(d.cuentas, d.publicaciones.map((p) => ({ ...p, tipo: p.tipo ?? "" })), hoy) : null;
  const toca = objetivos && d.versiones_listas ? tocaPublicar(objetivos, d.versiones_listas) : null;

  const pasos: PasoInicio[] = [];
  const claude = d.conexiones?.find((c) => c.servicio === "claude");
  if (claude && !claude.configurada) pasos.push({ clave: "f6.paso_claude", href: "/ajustes" });
  if (d.brutos && d.brutos.length === 0) pasos.push({ clave: "f6.paso_subir", href: "/videos" });
  // Prueba real 20-dic: se cuentan los clips de la galería (los recortados), no las salidas de ediciones, que también son
  // clips; uno con versiones en cualquiera de sus ediciones ya está hecho.
  const tarjetas = d.galeria?.flatMap((b) => b.clips) ?? null;
  const sinVersiones = tarjetas?.filter((c) => c.estado === "sin_editar" || c.estado === "editado").length ?? 0;
  if (sinVersiones) pasos.push({ clave: sinVersiones === 1 ? "f6.paso_versiones_1" : "f6.paso_versiones", href: "/versiones", n: sinVersiones });
  // Con metas diarias, lo dice «Toca publicar» (decisión 2 del dueño); sin ellas, el paso de siempre.
  const porPublicar = tarjetas?.filter((c) => c.estado === "versiones").length ?? 0;
  if (porPublicar && !objetivos?.length) pasos.push({ clave: porPublicar === 1 ? "f6.paso_publicar_1" : "f6.paso_publicar", href: "/publicar", n: porPublicar });
  if (d.competencia && d.competencia.length === 0) pasos.push({ clave: "f6.paso_competencia", href: "/competencia" });

  // Vídeos subidos sin ningún clip; los que ya se están preparando no esperan a nadie.
  const conClips = new Set(d.galeria?.filter((b) => b.clips.length).map((b) => b.id));
  const preparandose = new Set((d.trabajos ?? []).filter(activo).map((t) => t.dominio?.bruto_id));
  const sinCortar = d.brutos && d.galeria ? d.brutos.filter((b) => !conClips.has(b.id) && !preparandose.has(b.id)) : null;
  // shortcut: GET /api/publicaciones da las 500 últimas; con más de 500 en un mes, «Publicados» se quedaría corto.
  const cuantas = (vale: (p: Publicacion) => boolean) => d.publicaciones?.filter(vale).length ?? null;
  const camino: CaminoInicio = {
    cortar: sinCortar?.length ?? null,
    editar: tarjetas ? sinVersiones : null,
    publicar: tarjetas ? porPublicar : null,
    programados: cuantas((p) => {
      const cuando = programadaPara({ ...p, reintentable: !!p.reintentable });
      return !!cuando && Date.parse(cuando) > ahora.getTime() && diaLocal(cuando) <= sumarDias(hoy, 7);
    }),
    publicados: cuantas((p) => p.estado === "publicada" && !!p.publicada_en && diaLocal(p.publicada_en).slice(0, 7) === hoy.slice(0, 7)),
  };
  const primerDia: ResumenInicio["primerDia"] =
    d.brutos?.length === 0 && !tarjetas?.length
      ? [
          ...(claude ? [{ clave: "claude" as const, hecho: claude.configurada }] : []),
          ...(d.cuentas ? [{ clave: "cuenta" as const, hecho: d.cuentas.length > 0 }] : []),
          ...(d.competencia ? [{ clave: "competencia" as const, hecho: d.competencia.length > 0 }] : []),
        ]
      : null;

  const brutos = (d.brutos ?? []).map((b) => ({ id: b.id, nombre: b.nombre ?? null, creado_en: b.creado_en ?? "" }));
  const avisos = avisosContenido(d.galeria ?? []);
  const trabajos = (d.trabajos ?? [])
    .filter(
      (t, _i, todos) =>
        activo(t) || (t.estado === "fallido" && !!t.actualizado_en && Date.parse(t.actualizado_en) >= ahora.getTime() - DIA_MS && !arregladoDespues(t, todos)),
    )
    // El que está en marcha, primero; los demás, en el orden de la API (sort es estable).
    .sort((a, b) => Number(b.estado === "en_curso") - Number(a.estado === "en_curso"))
    .map((t) => {
      const { bruto, href } = destinoTrabajo(t, brutos, d.clips ?? []);
      return { ...t, bruto: bruto ? { nombre: bruto.nombre, creado_en: bruto.creado_en } : null, href };
    });
  return {
    cartel: cartelDe(d, toca, sinCortar, trabajos.length + avisos.length + pasos.length > 0),
    camino,
    primerDia,
    trabajos,
    avisos,
    pasos,
    // El primer día, sin cuentas todavía, pedir metas sobra.
    objetivos: primerDia && !d.cuentas?.length ? null : objetivos,
    toca,
    puedeEditarMetas: d.puede_editar_metas ?? true,
    objetivosSinConexion: !!d.objetivos_sin_conexion,
    error: d.error ?? null,
    incompleto: { hoy: !!d.error && [d.trabajos, d.conexiones, d.brutos, d.clips, d.competencia, d.cuentas, d.publicaciones].some((x) => x === null) },
    rendimiento: lecturas.length ? { lecturas, publicaciones: pubs, reels: d.reels ?? null, hoy } : null,
    dia: resumenDelDia({
      publicaciones: d.publicaciones,
      cuentas: d.cuentas ?? null,
      vistas: lecturas.length ? resumenPeriodo({ lecturas, publicaciones: pubs, hoy, dias: 2 }).actual.vistas : null,
      trabajosFallidos: trabajos.filter((t) => t.estado === "fallido").length,
      hoy,
    }),
    metas: d.metas ? { metas: d.metas, actual: actualMes({ lecturas, publicaciones: pubs, hoy }), hoy } : null,
  };
}

const TIPO_TRABAJO: Record<string, ClaveTexto> = {
  descargar: "f6.trabajo_descargar",
  transcribir: "f6.trabajo_transcribir",
  recortar: "f6.trabajo_recortar",
  versiones: "f6.trabajo_versiones",
  reelkit: "f6.trabajo_reelkit",
  paginas: "pag.trabajo",
};

/** H38: el nombre del trabajo según lo que hace; validar un estilo y transcribir su muestra no son «Editando»/«Transcribiendo» un vídeo. */
export function rotuloTrabajo(tr: Pick<Trabajo, "tipo" | "dominio">): ClaveTexto {
  const d = tr.dominio ?? {};
  if (tr.tipo === "reelkit" && typeof d.validar_estilo_id === "string") return "a5.act.estilo_validar";
  if (tr.tipo === "transcribir" && typeof d.estilo_id === "string") return "a5.act.estilo_transcribir";
  return TIPO_TRABAJO[tr.tipo] ?? "f6.trabajo_otro";
}

/** H11: no se pudo leer (la app no responde o no hay red). Con Reintentar, que vuelve a leer una sola vez al pulsarlo. */
function AvisoLectura({ error, reintentar }: { error: ErrorApi | null; reintentar?: () => void }) {
  const { t } = useIdioma();
  const falloRed = useFalloRed();
  const { texto } = falloRed(error, t("app.error_red"));
  return (
    <div role="alert" className="aviso-caja mt-3 flex flex-wrap items-center gap-3">
      <span className="flex-1">{texto}</span>
      {reintentar && <BotonReintentar alPulsar={reintentar} />}
    </div>
  );
}

const ENLACE = "hover:text-[var(--enfasis)] hover:underline";

/** «2 Trial Reels», «1 Reel normal». */
function useCuantos() {
  const { t } = useIdioma();
  return (n: number, tipo: TipoPub) => `${n} ${t(n === 1 ? (`ini.hoy_${tipo}_1` as const) : (`ini.hoy_${tipo}` as const))}`;
}

/** Una foto 9:16 (con lo que vaya encima); si falla, se queda el fondo de la pieza. */
export function Foto({ src, children, alRomper }: { src: string | null; children?: React.ReactNode; alRomper?: (src: string) => void }) {
  const [rota, setRota] = useState<string | null>(null);
  return (
    <span className="clip">
      {src && rota !== src && (
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={() => { setRota(src); alRomper?.(src); }}
          // Una imagen de relleno (un clip aún sin fotograma: llega de 1 a 16 px, lisa) tampoco es una foto que enseñar.
          onLoad={(e) => { if (e.currentTarget.naturalWidth < 32) { setRota(src); alRomper?.(src); } }}
        />
      )}
      {children}
    </span>
  );
}

/** El cartel de Inicio: título, una frase, UN botón y hasta tres fotos. */
export function Cartel({ titulo, texto, boton, href, icono: Icono, fotos }: { titulo: string; texto: React.ReactNode; boton: string; href: string; icono: LucideIcon; fotos: (string | null)[] }) {
  const { t } = useIdioma();
  // Solo las fotos que existen y cargan: un clip sin imagen dejaba una caja gris vacía sobre el cartel.
  const [rotas, setRotas] = useState<string[]>([]);
  const buenas = fotos.filter((f): f is string => !!f && !rotas.includes(f));
  return (
    <section className="cartel" aria-labelledby="inicio-hoy">
      <div>
        <span id="inicio-hoy" className="chip mb-3">{t("f6.hoy")}</span>
        <h2 className="line-clamp-4 [overflow-wrap:anywhere]">{titulo}</h2>
        <p>{texto}</p>
        <Link className="btn btn-primario" href={href}>
          <Icono aria-hidden="true" />
          {boton}
        </Link>
      </div>
      {buenas.length > 0 && (
        <div className="abanico" aria-hidden="true">
          {buenas.map((f) => (
            <Foto key={f} src={f} alRomper={(s) => setRotas((r) => [...r, s])} />
          ))}
        </div>
      )}
    </section>
  );
}

/** El nombre de un vídeo sin la extensión de su archivo («version.mp4» → «version»): en un título, la extensión solo estorba. */
export const sinExtension = (nombre: string): string => nombre.replace(/\.(mp4|mov|m4v|webm|mkv|avi|mp3|wav|m4a)$/i, "");

/** El texto del botón del cartel: lo que toca ahora, en dos o tres palabras. */
export const botonDelCartel = (c: CartelInicio): ClaveTexto =>
  c.tipo === "publicar" ? (c.bruto ? "d7.inicio.publicar_boton" : "d7.inicio.publicar_boton_sin") : c.tipo === "nada" || c.tipo === "al_dia" ? "d7.inicio.nada_boton" : `d7.inicio.${c.tipo}_boton`;

export function CartelVista({ cartel: c }: { cartel: CartelInicio }) {
  const { t, idioma } = useIdioma();
  const cuantos = useCuantos();
  const video = c.bruto ? sinExtension(nombreBruto(c.bruto, idioma, t("v2.bruto_sin_nombre"))) : "";
  // Con frase, el clip se llama por ella. Sin frase, el título no lleva el nombre del archivo: el vídeo se dice debajo.
  const clip = c.frase ? `«${c.frase}»` : null;
  const con = (texto: string) => (clip || !video ? texto : `${t("d7.inicio.de_video", { video })} ${texto}`);
  const meta = c.toca ? t(c.toca.faltan === 1 ? "d7.inicio.publicar_meta_1" : "d7.inicio.publicar_meta", { usuario: c.toca.usuario, cuantas: cuantos(c.toca.faltan, c.toca.tipo) }) : null;
  const comun = { href: c.href, fotos: c.fotos };
  switch (c.tipo) {
    case "subir":
      return <Cartel {...comun} fotos={[null, null, null]} icono={Upload} titulo={t("d7.inicio.subir_titulo")} texto={t("d7.inicio.subir_texto")} boton={t("d7.inicio.subir_boton")} />;
    case "publicar":
      return c.bruto ? (
        <Cartel {...comun} icono={Send} titulo={clip ? t("d7.inicio.publicar_titulo", { clip }) : t("d7.inicio.publicar_titulo_listo")} texto={con(meta ?? t("d7.inicio.publicar_texto"))} boton={t("d7.inicio.publicar_boton")} />
      ) : (
        <Cartel {...comun} icono={Send} titulo={t("d7.inicio.publicar_titulo_sin", { usuario: c.toca!.usuario })} texto={meta} boton={t("d7.inicio.publicar_boton_sin")} />
      );
    case "editar":
    case "editado":
      return <Cartel {...comun} icono={Clapperboard} titulo={clip ? t(`d7.inicio.${c.tipo}_titulo`, { clip }) : t(`d7.inicio.${c.tipo}_titulo_sin`)} texto={con(t(`d7.inicio.${c.tipo}_texto`))} boton={t(`d7.inicio.${c.tipo}_boton`)} />;
    case "cortar":
      return <Cartel {...comun} icono={Clapperboard} titulo={t("d7.inicio.cortar_titulo", { video: `«${video}»` })} texto={t("d7.inicio.cortar_texto")} boton={t("d7.inicio.cortar_boton")} />;
    default:
      return <Cartel {...comun} icono={Upload} titulo={t(`d7.inicio.${c.tipo}_titulo`)} texto={t(c.tipo === "al_dia" ? "f6.al_dia" : "d7.inicio.nada_texto")} boton={t("d7.inicio.nada_boton")} />;
  }
}

const PASOS_CAMINO: { id: keyof CaminoInicio; href: string }[] = [
  { id: "cortar", href: "/videos" },
  { id: "editar", href: "/versiones" },
  { id: "publicar", href: "/publicar" },
  { id: "programados", href: "/calendario" },
  { id: "publicados", href: "/metricas" },
];
/** Qué paso del camino es el del cartel. */
const PASO_DE: Partial<Record<CartelInicio["tipo"], keyof CaminoInicio>> = { cortar: "cortar", editar: "editar", editado: "editar", publicar: "publicar" };

function Camino({ camino, toca }: { camino: CaminoInicio; toca?: keyof CaminoInicio }) {
  const { t } = useIdioma();
  return (
    <section className="caja" aria-labelledby="inicio-camino">
      <h2 id="inicio-camino">{t("d7.inicio.camino")}</h2>
      <p className="xs">{t("d7.inicio.camino_sub")}</p>
      <nav className="camino mt" aria-label={t("d7.inicio.camino_aria")}>
        {PASOS_CAMINO.map((p) => (
          <Link key={p.id} href={p.href} className={p.id === toca ? "toca" : undefined}>
            <span className="pto">{camino[p.id] ?? "—"}</span>
            <b>{t(`d7.inicio.paso_${p.id}`)}</b>
            <span className="xs">{t(`d7.inicio.paso_${p.id}_sub`)}</span>
          </Link>
        ))}
      </nav>
    </section>
  );
}

const LISTO = {
  claude: { href: "/ajustes", icono: Sparkles, boton: "d7.inicio.conectar" },
  cuenta: { href: "/cuentas", icono: AtSign, boton: "d7.inicio.conectar" },
  competencia: { href: "/competencia", icono: ChartLine, boton: "d7.inicio.anadir" },
} as const;

function ParaEmpezar({ cosas }: { cosas: NonNullable<ResumenInicio["primerDia"]> }) {
  const { t } = useIdioma();
  return (
    <section className="caja" aria-labelledby="inicio-listo">
      <h2 id="inicio-listo">{t("d7.inicio.listo_titulo")}</h2>
      <ul className="lista mt">
        {cosas.map(({ clave, hecho }) => {
          const { href, icono: Icono, boton } = LISTO[clave];
          return (
            <li key={clave}>
              <Icono aria-hidden="true" />
              <div className="crece">
                <b>{t(`d7.inicio.listo_${clave}`)}</b>
                <p className="xs">{t(`d7.inicio.listo_${clave}_sub`)}</p>
              </div>
              {hecho ? <span className="chip ok"><Check aria-hidden="true" className="i14" />{t("d7.inicio.hecho")}</span> : <Link className="btn btn-borde" href={href}>{t(boton)}</Link>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TocaPublicarVista({ toca }: { toca: TocaPublicar }) {
  const { t } = useIdioma();
  const cuantos = useCuantos();
  return (
    <section aria-labelledby="inicio-toca">
      <h3 id="inicio-toca">{t("ini.hoy_toca")}</h3>
      {toca.estado === "sin_versiones" ? (
        <div className="fila mt-2">
          <span className="s flex-1">{t("ini.hoy_sin_versiones")}</span>
          <Link href="/versiones" className="btn btn-borde btn-peq">{t("ini.hoy_crear_versiones")}</Link>
        </div>
      ) : (
        <ul className="lista">
          {toca.filas.map((f) => (
            <li key={`${f.cuenta_id}-${f.tipo}`}>
              <span className="crece [overflow-wrap:anywhere]">
                {t(f.faltan === 1 ? "ini.hoy_toca_fila_1" : "ini.hoy_toca_fila", {
                  usuario: f.usuario,
                  cuantas: cuantos(f.faltan, f.tipo),
                  versiones: f.versiones === 1 ? t("ini.hoy_versiones_listas_1") : t("ini.hoy_versiones_listas", { n: f.versiones }),
                })}
              </span>
              <Link href={f.href} className="btn btn-borde btn-peq" aria-label={t("ini.hoy_publicar_en", { tipo: t(`ini.hoy_${f.tipo}`), usuario: f.usuario })}>
                <Send aria-hidden="true" />
                {t("ini.hoy_publicar")}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ObjetivosVista({ objetivos, puedeEditar, sinConexion }: { objetivos: ObjetivoCuenta[]; puedeEditar: boolean; sinConexion: boolean }) {
  const { t, idioma } = useIdioma();
  const cuantos = useCuantos();
  const hora = (iso: string) => new Date(iso).toLocaleTimeString(localDe(idioma), { hour: "2-digit", minute: "2-digit" });
  return (
    <section className="caja" aria-labelledby="inicio-objetivos">
      <h2 id="inicio-objetivos">{t("ini.hoy_objetivos")}</h2>
      {sinConexion && objetivos.length > 0 && (
        <p role="status" className="aviso-caja mt-2">{t("ini.hoy_obj_sin_red")}</p>
      )}
      {objetivos.length > 0 && objetivos.every((o) => o.cumplida) && <p className="s mt-2">{t("ini.hoy_cumplidas")}</p>}
      {objetivos.length === 0 ? (
        puedeEditar ? (
          <div className="fila mt-2">
            <p className="s flex-1">{t("ini.hoy_obj_vacio")}</p>
            <Link href="/cuentas" className="btn btn-borde btn-peq">{t("ini.hoy_obj_poner")}</Link>
          </div>
        ) : (
          <p className="s mt-2">{t("ini.hoy_obj_sin_permiso")}</p>
        )
      ) : (
        <ul className="lista mt-2">
          {objetivos.map((o) => {
            const falta = o.metas.filter((m) => m.hechas < m.meta).map((m) => cuantos(m.meta - m.hechas, m.tipo));
            // Lo de más en un tipo no tapa lo que falta en el otro.
            const hechas = o.metas.reduce((s, m) => s + Math.min(m.hechas, m.meta), 0);
            const meta = o.metas.reduce((s, m) => s + m.meta, 0);
            return (
              <li key={o.cuenta_id} data-objetivo={o.cumplida ? "cumplido" : "pendiente"}>
                <span className="aro" aria-hidden="true" style={{ "--v": (hechas / meta) * 100, ...(o.cumplida ? { "--ca": "var(--ok)" } : {}) } as React.CSSProperties}>{hechas}/{meta}</span>
                <details className="crece">
                  <summary className="cursor-pointer">
                    <span className={o.cumplida ? "line-through" : "font-semibold"}>
                      @{o.usuario} · {o.metas.map((m) => t("ini.hoy_obj_meta", { hechas: m.hechas, meta: m.meta, tipo: t(`ini.hoy_${m.tipo}`) })).join(" · ")}
                    </span>
                    {o.cumplida && <span className="chip ok ml-2">{t("ini.hoy_obj_cumplida")}</span>}
                  </summary>
                  <div className="s mt-2 flex flex-col gap-1 text-[13px]">
                    <b>{t("ini.hoy_obj_publicado")}</b>
                    {o.publicadas.length === 0 ? (
                      <span>{t("ini.hoy_obj_nada")}</span>
                    ) : (
                      <ul>
                        {o.publicadas.map((p) => (
                          <li key={p.id}>{`${hora(p.publicada_en!)} · ${t(p.tipo === "trial" ? "ini.hoy_trial_1" : "ini.hoy_normal_1")}`}</li>
                        ))}
                      </ul>
                    )}
                    <span>{falta.length ? t("ini.hoy_obj_falta", { lista: falta.join(", ") }) : t("ini.hoy_obj_nada_falta")}</span>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** «Vistas nuevas»: las de 7 días, frente a los 7 anteriores, con una barra por día (sin lectura, sin barra). */
function VistasNuevas({ lecturas, publicaciones, hoy }: NonNullable<ResumenInicio["rendimiento"]>) {
  const { t, idioma } = useIdioma();
  const r = resumenPeriodo({ lecturas, publicaciones, hoy, dias: 7 });
  const max = Math.max(1, ...r.serie.map((p) => p.vistas ?? 0));
  const total = numero(r.actual.vistas, idioma);
  const dia = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(localDe(idioma), { weekday: "short", timeZone: "UTC" });
  return (
    <section className="caja" aria-labelledby="inicio-vistas">
      <div className="fila e">
        <h2 id="inicio-vistas">{t("d7.inicio.vistas")}</h2>
        <Link className="btn btn-texto btn-peq" href="/metricas">{t("d7.inicio.vistas_ver")}</Link>
      </div>
      <div className="fila mt-2 !items-end !gap-6">
        <div>
          <p className="cifra">{total}</p>
          <p className="xs mt-2">{t("d7.inicio.vistas_7")}</p>
          <p className="xs">{textoCambio(r.cambio.vistas, 7, t, idioma, { actual: r.actual.vistas, anterior: r.anterior.vistas })}</p>
        </div>
        <div className="crece basis-[190px]" role="img" aria-label={t("ini.graf_aria", { n: 7, total })}>
          <ol className="barras">
            {r.serie.map((p) => (
              <li key={p.dia} className={p.dia === hoy ? "hoy" : undefined} title={`${diaCorto(p.dia, idioma)}: ${numero(p.vistas, idioma)}`}>
                <i style={{ "--h": ((p.vistas ?? 0) / max) * 100 } as React.CSSProperties} />
                {dia(p.dia)}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

export function InicioVista({ resumen, reintentar }: { resumen: ResumenInicio; reintentar?: () => void }) {
  const { t } = useIdioma();
  return (
    <>
      <h1 className="sr-only">{t("nav.bienvenida")}</h1>
      <BloquesHoy resumen={resumen} reintentar={reintentar} conCamino />
      {(resumen.rendimiento || resumen.metas) && (
        <details className="mas mas-datos">
          <summary><ChartLine aria-hidden="true" />{t("ini.hoy_mas_datos")}<ChevronDown aria-hidden="true" /></summary>
          <div className="flex flex-col gap-4">
            {resumen.rendimiento && <Rendimiento {...resumen.rendimiento} />}
            {/* La key rehace el estado local si las metas guardadas cambian (otra pestaña, recarga). */}
            {resumen.metas && <MetasDelMes key={JSON.stringify(resumen.metas.metas)} {...resumen.metas} />}
          </div>
        </details>
      )}
    </>
  );
}

/** Lo que está en marcha (o falló hoy), una franja por trabajo. */
function EnMarcha({ trabajos }: { trabajos: TrabajoInicio[] }) {
  const { t, idioma } = useIdioma();
  const nombreTrabajo = (tr: TrabajoInicio) => {
    const base = tr.bruto ? t("ini.hoy_trabajo_de", { trabajo: t(rotuloTrabajo(tr)), video: nombreBruto(tr.bruto, idioma, t("v2.bruto_sin_nombre")) }) : t(rotuloTrabajo(tr));
    // Prueba real 20-dic: varias ediciones del mismo vídeo solo se distinguen por su estilo.
    return tr.tipo === "reelkit" && tr.estilo_nombre ? `${base} · ${tr.estilo_nombre}` : base;
  };
  return (
    <section aria-labelledby="inicio-marcha">
      <h2 id="inicio-marcha" className="sr-only">{t("d7.inicio.en_marcha")}</h2>
      <ul className="pila j">
        {trabajos.map((tr) => {
          // La API da el progreso entre 0 y 1 (lib/cola.ts); aquí se pinta en %.
          const pct = Math.round(Math.min(Math.max(Number.isFinite(tr.progreso) ? tr.progreso : 0, 0), 1) * 100);
          const nombre = nombreTrabajo(tr);
          const titulo = tr.href ? <Link href={tr.href} className={`font-semibold ${ENLACE}`}>{nombre}</Link> : <span className="font-semibold">{nombre}</span>;
          if (tr.estado === "fallido") {
            const mensaje = errorDeResultado(tr.resultado, idioma);
            return (
              <li key={tr.id} className="aviso-fila mal">
                <CircleAlert aria-hidden="true" />
                <div className="crece">
                  <div className="fila">
                    {titulo}
                    <span className="chip mal">{t("trabajo.fallido")}</span>
                  </div>
                  {mensaje && <p className="s mt-1 text-[13px]">{mensaje}</p>}
                </div>
              </li>
            );
          }
          return (
            <li key={tr.id} className="aviso-fila">
              <Loader aria-hidden="true" />
              <div className="crece">
                <div className="fila">
                  {titulo}
                  <span className={`chip ${tr.estado === "en_curso" ? "" : "gris"}`}>{t(tr.estado === "en_curso" ? "f6.en_curso" : "f6.en_cola")}</span>
                  <span className="sp" />
                  <span className="xs">{pct} %</span>
                </div>
                <div className="prog mt-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={nombre}>
                  <i style={{ width: `${pct}%` }} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * El cartel, el camino (solo en local: el central no lee todo lo publicado), los objetivos, las vistas, lo que está en marcha y lo
 * pendiente. En modo central va arriba en HoyClipper e InicioEquipo; `cartel` cambia el de siempre por el de ese rol.
 */
export function BloquesHoy({ resumen, reintentar, conCamino = false, cartel }: { resumen: ResumenInicio; reintentar?: () => void; conCamino?: boolean; cartel?: React.ReactNode }) {
  const { t, idioma } = useIdioma();
  const { trabajos, avisos, primerDia, error, incompleto } = resumen;
  const video = (b: BrutoNombre) => nombreBruto(b, idioma, t("v2.bruto_sin_nombre"));
  // El primer día, lo que falta ya está en «Para dejarlo todo listo». Sin Claude no se puede casi nada: ese paso va a la vista.
  const pasos = primerDia ? [] : resumen.pasos.filter((p) => p.clave !== "f6.paso_claude");
  const faltaClaude = !primerDia && resumen.pasos.some((p) => p.clave === "f6.paso_claude");
  const toca = resumen.toca && (resumen.toca.estado === "toca" || resumen.toca.estado === "sin_versiones") ? resumen.toca : null;
  const pendientes = avisos.length + pasos.length + (toca ? Math.max(1, toca.filas.length) : 0);
  const { objetivos, rendimiento } = resumen;
  const vistas = conCamino && !primerDia ? rendimiento : null;

  return (
    <>
      <ResumenDelDia resumen={resumen} />
      {cartel ?? (resumen.cartel && <CartelVista cartel={resumen.cartel} />)}
      {incompleto.hoy ? (
        <section className="caja" aria-labelledby={cartel || resumen.cartel ? undefined : "inicio-hoy"}>
          {!cartel && !resumen.cartel && <h2 id="inicio-hoy">{t("f6.hoy")}</h2>}
          <AvisoLectura error={error} reintentar={reintentar} />
        </section>
      ) : null}
      {faltaClaude && (
        <div className="aviso-fila av">
          <TriangleAlert aria-hidden="true" />
          <div className="crece">
            <b>{t("d7.inicio.claude_falta")}</b>
            <p className="s text-[13px]">{t("f6.paso_claude")}</p>
          </div>
          <Link href="/ajustes" className="btn btn-borde">{t("d7.inicio.conectar")}</Link>
        </div>
      )}
      {primerDia && primerDia.length > 0 && !cartel && <ParaEmpezar cosas={primerDia} />}
      {conCamino && !primerDia && <Camino camino={resumen.camino} toca={resumen.cartel ? PASO_DE[resumen.cartel.tipo] : undefined} />}
      {(objetivos || vistas) && (
        <div className={objetivos && vistas ? "dos" : "contents"}>
          {objetivos && <ObjetivosVista objetivos={objetivos} puedeEditar={resumen.puedeEditarMetas} sinConexion={resumen.objetivosSinConexion} />}
          {vistas && <VistasNuevas {...vistas} />}
        </div>
      )}
      {trabajos.length > 0 && <EnMarcha trabajos={trabajos} />}
      {pendientes > 0 && (
        <details className="mas">
          <summary><ListChecks aria-hidden="true" /><span>{t("d7.inicio.pendiente")} <small>{pendientes}</small></span><ChevronDown aria-hidden="true" /></summary>
          <div className="flex flex-col gap-4">
            {toca && <TocaPublicarVista toca={toca} />}
            {avisos.length + pasos.length > 0 && (
              <ul className="lista">
                {avisos.map((a) => {
                  const clave = a.tipo === "ediciones" ? (a.n === 1 ? "ini.hoy_aviso_ediciones_1" : "ini.hoy_aviso_ediciones") : a.n === 1 ? "ini.hoy_aviso_versiones_1" : "ini.hoy_aviso_versiones";
                  return <li key={`${a.tipo}-${a.href}`}><Link href={a.href} className={ENLACE}>{t(clave, { video: video(a.bruto), n: a.n })}</Link></li>;
                })}
                {pasos.map((p) => <li key={p.clave}><Link href={p.href} className={ENLACE}>{t(p.clave, { n: p.n ?? 0 })}</Link></li>)}
              </ul>
            )}
          </div>
        </details>
      )}
    </>
  );
}

/**
 * Comprueba la sesión y lee con `cargar` (si la API dice que no hay sesión, a la entrada); mientras haya trabajos activos,
 * relee la cola cada 5 s. Lo usan Inicio (local) e InicioHoyCentral.
 */
function useDatosInicio(cargar: () => Promise<DatosInicio>) {
  const router = useRouter();
  const [datos, setDatos] = useState<DatosInicio | null>(null);
  const [falloSesion, setFalloSesion] = useState<ErrorApi | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const reintentar = useCallback(() => {
    setFalloSesion(null);
    setDatos(null);
    setVuelta((n) => n + 1);
  }, []);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const s = await llamar<{ sesion_abierta: boolean }>("/api/sesion");
      if (!vivo) return;
      // H11: que la API no responda no es «no hay sesión»: se avisa y se puede reintentar.
      if (s.error) return setFalloSesion(s.error);
      if (!s.datos.sesion_abierta) return router.replace("/bienvenida");
      const d = await cargar();
      if (vivo) setDatos(d);
    })();
    return () => {
      vivo = false;
    };
  }, [router, vuelta, cargar]);

  // Diseño 2026-12-19: mientras haya trabajos activos, se relee la cola cada 5 s; al acabar el último, todo Inicio una vez
  // (las ediciones y versiones nuevas cambian los avisos y «Toca publicar»).
  const hayActivos = !!datos?.trabajos?.some(activo);
  useEffect(() => {
    if (!hayActivos) return;
    let vivo = true;
    const reloj = setInterval(() => {
      void (async () => {
        const r = await llamar<{ trabajos: Trabajo[] }>("/api/trabajos");
        if (!vivo || r.error) return;
        if (r.datos.trabajos.some(activo)) return setDatos((d) => (d ? { ...d, trabajos: r.datos.trabajos } : d));
        const todo = await cargar();
        if (vivo) setDatos(todo);
      })();
    }, 5000);
    return () => {
      vivo = false;
      clearInterval(reloj);
    };
  }, [hayActivos, cargar]);
  return { datos, falloSesion, reintentar };
}

export function Esqueleto() {
  const { t } = useIdioma();
  return (
    <div aria-busy="true" aria-label={t("app.cargando")} className="contents">
      <div className="esqueleto h-[340px]" />
      <div className="esqueleto h-[160px]" />
      <div className="esqueleto h-[200px]" />
    </div>
  );
}

/** Pantalla Inicio: comprueba la sesión, lee los datos y los pinta; si la API dice que no hay sesión, a la entrada. */
export function Inicio() {
  const { t } = useIdioma();
  const { datos, falloSesion, reintentar } = useDatosInicio(cargarInicio);

  if (falloSesion)
    return (
      <>
        <h1 className="sr-only">{t("nav.bienvenida")}</h1>
        <AvisoLectura error={falloSesion} reintentar={reintentar} />
      </>
    );
  if (!datos)
    return (
      <>
        <h1 className="sr-only">{t("nav.bienvenida")}</h1>
        <Esqueleto />
      </>
    );
  return <InicioVista resumen={resumenInicio(datos, new Date())} reintentar={reintentar} />;
}

/** Modo central: los bloques de hoy, arriba en HoyClipper e InicioEquipo (el clipper, solo sus cuentas asignadas). `cartel`: el del rol. */
export function InicioHoyCentral({ cartel }: { cartel?: React.ReactNode } = {}) {
  const { t } = useIdioma();
  const { datos, falloSesion, reintentar } = useDatosInicio(cargarInicioCentral);
  return (
    <>
      {/* QA: el <h1> de la pantalla, como en el Inicio local (el título se ve en la cabecera). */}
      <h1 className="sr-only">{t("nav.bienvenida")}</h1>
      {falloSesion ? (
        <AvisoLectura error={falloSesion} reintentar={reintentar} />
      ) : !datos ? (
        <Esqueleto />
      ) : (
        <BloquesHoy resumen={resumenInicio(datos, new Date())} reintentar={reintentar} cartel={cartel} />
      )}
    </>
  );
}
