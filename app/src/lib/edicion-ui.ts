// Lógica pura del Editor (A2) y de la pantalla Estilos (A3). Sin navegador, para poder probarla en entorno node.

/** Un estilo tal como lo da GET /api/estilos. */
import type { Apariencia } from "./apariencia";
import type { OrigenEstilo } from "./estilo-enlace-ui";
import type { Resultado } from "./llamar";
import type { ErrorApi } from "./errores-ui";
import type { TrabajoVisto } from "./seguir-trabajo";

export type GrupoDeLista = "camara" | "mios" | "escena";
/** F2-21: «Hablando a cámara» primero, luego los propios y al final «Escena con frase». Los grupos vacíos no salen. */
export function agruparEstilos<T extends { grupo?: "camara" | "escena" | null }>(estilos: T[]): { grupo: GrupoDeLista; estilos: T[] }[] {
  const de = (g: GrupoDeLista) => estilos.filter((e) => (e.grupo ?? "mios") === g);
  return (["camara", "mios", "escena"] as const).map((grupo) => ({ grupo, estilos: de(grupo) })).filter((g) => g.estilos.length > 0);
}

export interface EstiloLista {
  id: string;
  nombre: string;
  /** F2-21: «camara» o «escena» en los estilos incluidos; null o nada en los propios. */
  grupo?: "camara" | "escena" | null;
  motor: string;
  estado: string;
  validado_en: string | null;
  creado_en: string;
  /** FR-043 (regla 46): huecos de captura del spec (los `img` de sus capas `window`). */
  huecos?: string[];
  /** Regla 50: lo que se ve del estilo, para dibujar su ficha. */
  apariencia?: Apariencia;
  /** Estilo desde un enlace (diseño 2026-12-13): de dónde se copió y qué se copió; null si no viene de un enlace. */
  origen?: OrigenEstilo | null;
  /** Mejoras 19-dic (música): «Canción — Artista» del reel copiado y la pista de la marca que usa al editar. */
  cancion_original?: string | null;
  pista_id?: string | null;
  /** F2-15: con una canción puesta, este estilo quita la voz del clip. */
  musica_quita_voz?: boolean;
  /** Fase 7 · R3: ritmo del reel original (bpm medido en el análisis), si lo hay. */
  bpm_original?: number | null;
  /** Front fácil · S2: energía de la música del reel original (`audio.musica.energia` del spec), si la hay. */
  energia_original?: "baja" | "media" | "alta" | null;
  /** Front fácil · S2: si tiene vídeo de prueba o muestra, es decir, si GET /api/estilos/:id/poster da foto. */
  tiene_poster?: boolean;
  /** EC-3: si tiene prueba.mp4, es decir, si GET /api/estilos/:id/video da vídeo. */
  tiene_video?: boolean;
}

/** Solo los estilos en estado `validado` se pueden usar para editar (regla 14). */
export function estilosValidados<T extends { estado: string }>(estilos: T[]): T[] {
  return estilos.filter((e) => e.estado === "validado");
}

/** Ids de los estilos del menú (GET /api/estilos/carpetas): los validados cuya carpeta pasa el validador. */
export function idsDelMenu(nodos: { estilos: { id: string }[]; subcarpetas: unknown[] }[]): Set<string> {
  const ids = new Set<string>();
  const andar = (lista: { estilos: { id: string }[]; subcarpetas: unknown[] }[]) => {
    for (const n of lista) {
      for (const e of n.estilos) ids.add(e.id);
      andar(n.subcarpetas as { estilos: { id: string }[]; subcarpetas: unknown[] }[]);
    }
  };
  andar(nodos);
  return ids;
}

/**
 * «Editar con un estilo» (V2-FR-060): solo los validados que salen en el menú de Estilos, así un estilo «validado» con la
 * carpeta rota no se ofrece. `menu` null = el servidor no tiene GET /api/estilos/carpetas (404): solo los validados.
 */
export function estilosParaEditar<T extends { id: string; estado: string }>(estilos: T[], menu: Set<string> | null): T[] {
  const validados = estilosValidados(estilos);
  return menu ? validados.filter((e) => menu.has(e.id)) : validados;
}

const ERRORES_EDITAR: Record<string, "e.err_no_validado" | "e.err_sin_transcripcion" | "e.err_incompleto" | "e.err_en_curso" | "app.error_red"> = {
  estilo_no_validado: "e.err_no_validado",
  edicion_en_curso: "e.err_en_curso", // H45
  sin_transcripcion: "e.err_sin_transcripcion",
  estilo_incompleto: "e.err_incompleto",
  error_red: "app.error_red",
};

/** Clave del texto propio para un error de POST /api/clips/:id/editar; null = usar el mensaje de la API. */
export function claveErrorEditar(codigo: string): (typeof ERRORES_EDITAR)[string] | null {
  return ERRORES_EDITAR[codigo] ?? null;
}

/** Id del clip nuevo que deja un trabajo `reelkit` de edición (resultado.datos.clip_id), o null. */
export function clipDeEdicion(resultado: unknown): string | null {
  const id = (resultado as { datos?: { clip_id?: unknown } } | null)?.datos?.clip_id;
  return typeof id === "string" && id ? id : null;
}

type ClaveEstado = "e.est_validado" | "e.est_roto" | "e.est_pendiente" | "e.est_desconocido";
const ESTADOS: Record<string, { clave: ClaveEstado; clase: "ok" | "mal" | "aviso" }> = {
  validado: { clave: "e.est_validado", clase: "ok" },
  roto: { clave: "e.est_roto", clase: "mal" },
  borrador: { clave: "e.est_pendiente", clase: "aviso" },
};

/** Texto del estado de un estilo. En la base es `borrador`; a la persona se le dice «pendiente de validar». */
export function claveEstadoEstilo(estado: string): ClaveEstado {
  return ESTADOS[estado]?.clave ?? "e.est_desconocido";
}

/** Clase del chip del estado (ok, mal, aviso; gris si no se conoce). */
export function claseEstadoEstilo(estado: string): "ok" | "mal" | "aviso" | "gris" {
  return ESTADOS[estado]?.clase ?? "gris";
}

/** Archivos que faltan según el mensaje del 409 `estilo_incompleto` («…le falta: a, b.»); [] si no tiene esa forma. */
export function faltanDeIncompleto(mensaje: string): string[] {
  const m = /falta:\s*(.+?)\.?\s*$/.exec(mensaje);
  if (!m) return [];
  return m[1].split(",").map((x) => x.trim()).filter(Boolean);
}

/** Fecha de validación legible en el idioma de la interfaz, o null si no hay o no es una fecha. */
export function fechaValidacion(iso: string | null, idioma: "es" | "en", zona?: string): string | null {
  if (!iso) return null;
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return null;
  return f.toLocaleString(idioma === "es" ? "es-ES" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: zona });
}

/**
 * Línea de validación bajo el nombre del estilo. `validado_en` no se borra cuando una prueba posterior falla:
 * un estilo roto con fecha enseña «última prueba superada», no «Validado el…».
 */
export function lineaValidacion(estado: string, iso: string | null, idioma: "es" | "en", zona?: string): { clave: "e.est_validado_en" | "e.est_ultima_buena" | "e.est_sin_validar"; fecha: string } {
  const fecha = fechaValidacion(iso, idioma, zona);
  if (!fecha) return { clave: "e.est_sin_validar", fecha: "" };
  return { clave: estado === "validado" ? "e.est_validado_en" : "e.est_ultima_buena", fecha };
}

// ── B6 · Añadir estilo (POST /api/estilos, regla 26). Mismos límites que la API (lib/estilos.ts, que es solo del servidor). ──

const MB = 1024 * 1024;
const LIMITES = { nombre: 60, spec: MB, muestra: 200 * MB, muestra_s: 15, captura: 5 * MB, capturas: 10 };

/** Lo que hace falta de un archivo elegido para comprobarlo (un File del navegador lo cumple). */
interface ArchivoElegido {
  name: string;
  size: number;
}

export interface FormEstilo<A extends ArchivoElegido = ArchivoElegido> {
  nombre: string;
  spec: A | null;
  muestra: A | null;
  transcripcion: A | null;
  capturas: A[];
  /** Segundos de la muestra medidos en el navegador al elegirla; null o sin dar = no se pudo medir (lo comprueba la API). */
  duracionMuestra?: number | null;
  /** V2-FR-060: carpeta del menú donde nace (ya limpia); sin dar, la API la deja en Viral. */
  carpeta?: string | null;
}

export type ProblemaEstilo =
  | "e.add_err_nombre"
  | "e.add_err_spec"
  | "e.add_err_spec_grande"
  | "e.add_err_muestra"
  | "e.add_err_larga"
  | "e.add_err_dura"
  | "e.add_err_capturas"
  | "e.add_err_captura_grande";

/** Problemas del formulario que se ven sin enviarlo (la duración de la muestra y el contenido los comprueba la API). */
export function problemasEstilo(f: FormEstilo): ProblemaEstilo[] {
  const p: ProblemaEstilo[] = [];
  const nombre = f.nombre.trim();
  if (!nombre || nombre.length > LIMITES.nombre) p.push("e.add_err_nombre");
  if (!f.spec) p.push("e.add_err_spec");
  else if (f.spec.size > LIMITES.spec) p.push("e.add_err_spec_grande");
  if (!f.muestra) p.push("e.add_err_muestra");
  else if (f.muestra.size > LIMITES.muestra) p.push("e.add_err_larga");
  else if (f.duracionMuestra != null && f.duracionMuestra > LIMITES.muestra_s) p.push("e.add_err_dura");
  if (f.capturas.length > LIMITES.capturas) p.push("e.add_err_capturas");
  else if (f.capturas.some((c) => c.size > LIMITES.captura)) p.push("e.add_err_captura_grande");
  return p;
}

const ERRORES_CREAR: Record<string, "e.add_err_repetido" | "e.add_err_larga" | "app.error_red"> = {
  nombre_repetido: "e.add_err_repetido",
  muestra_larga: "e.add_err_larga",
  error_red: "app.error_red",
};

/** Clave del texto propio para un error de POST /api/estilos; null = usar el mensaje de la API (los 400 ya dicen qué falla). */
export function claveErrorCrearEstilo(codigo: string): (typeof ERRORES_CREAR)[string] | null {
  return ERRORES_CREAR[codigo] ?? null;
}

/** Formulario multipart con solo los campos del contrato; sin `transcripcion` si no se eligió (entonces la API la hace), y `carpeta` si se da. */
export function formularioEstilo(f: FormEstilo<File>): FormData {
  const d = new FormData();
  d.append("nombre", f.nombre.trim());
  if (f.spec) d.append("spec", f.spec);
  if (f.muestra) d.append("muestra", f.muestra);
  if (f.transcripcion) d.append("transcripcion", f.transcripcion);
  for (const c of f.capturas) d.append("capturas", c);
  if (f.carpeta) d.append("carpeta", f.carpeta);
  return d;
}

/** Duración en segundos de un vídeo elegido, leída por el navegador sin subirlo; null si no se puede leer. */
export function medirVideo(archivo: File): Promise<number | null> {
  return new Promise((resolver) => {
    const url = URL.createObjectURL(archivo);
    const v = document.createElement("video");
    const fin = (d: number | null) => {
      URL.revokeObjectURL(url);
      resolver(d);
    };
    v.preload = "metadata";
    v.onloadedmetadata = () => fin(Number.isFinite(v.duration) ? v.duration : null);
    v.onerror = () => fin(null);
    v.src = url;
  });
}

const CINCO_GB = 5 * 1024 ** 3;

/** Front fácil · Fase 4a: en qué va el vídeo que se acaba de soltar (o enlazar) en Editar. */
export type FaseSubida = "subiendo" | "bajando" | "transcribiendo" | "recortando";
export interface DepsPreparar {
  seguir: (trabajo_id: string) => Promise<TrabajoVisto>;
}
export type FinSubida = { ok: true; bruto_id: string; pocaVoz: boolean } | { ok: false; error: ErrorApi } | { ok: false; fallido: TrabajoVisto };

/**
 * F7-37: sigue la cadena que lleva el servidor (bajar → transcribir → recortar). Aquí no se pide nada: cada trabajo
 * hecho dice cuál es el siguiente (`resultado.datos.siguiente_trabajo_id`). Si se sale de la pantalla, la cadena sigue
 * igual en el servidor. Para en el primer fallo.
 */
export async function prepararBruto(inicio: { trabajo_id: string; fase: Exclude<FaseSubida, "subiendo">; bruto_id?: string }, d: DepsPreparar, alFase: (f: FaseSubida) => void): Promise<FinSubida> {
  let { trabajo_id, fase } = inicio;
  let bruto_id = inicio.bruto_id ?? null;
  let pocaVoz = false;
  for (;;) {
    alFase(fase);
    const t = await d.seguir(trabajo_id);
    if (t.estado !== "hecho") return { ok: false, fallido: t };
    const datos = (t.resultado as { datos?: Record<string, unknown> } | null)?.datos ?? {};
    if (typeof datos.bruto_id === "string") bruto_id = datos.bruto_id;
    if (fase === "transcribiendo") pocaVoz = datos.poca_voz === true;
    if (fase === "recortando") break;
    const siguiente = datos.siguiente_trabajo_id;
    if (typeof siguiente !== "string") {
      // El servidor no pudo lanzar el paso siguiente (sin espacio…) y dice por qué.
      const f = datos.siguiente_fallo as { codigo?: unknown; mensaje?: unknown } | undefined;
      return { ok: false, error: { codigo: typeof f?.codigo === "string" ? f.codigo : "sin_siguiente", mensaje: typeof f?.mensaje === "string" ? f.mensaje : "" } };
    }
    trabajo_id = siguiente;
    fase = fase === "bajando" ? "transcribiendo" : "recortando";
  }
  if (!bruto_id) return { ok: false, error: { codigo: "sin_siguiente", mensaje: "" } };
  return { ok: true, bruto_id, pocaVoz };
}

/** Sube un vídeo del equipo (Editar y Vídeos): el archivo va tal cual en el cuerpo de POST /api/brutos, en flujo. */
export async function subirArchivoBruto(
  archivo: File,
  guion_id: string | undefined,
  aceptar: boolean,
  /** F7-37 (Editar): el servidor transcribe y recorta él solo; la respuesta trae el trabajo que hay que seguir. */
  preparar = false,
): Promise<{ bruto_id: string; trabajo_id?: string } | { grande: true } | { error: ErrorApi | null }> {
  if (archivo.size > CINCO_GB && !aceptar) return { grande: true };
  const q = new URLSearchParams({ nombre: archivo.name, ...(guion_id ? { guion_id } : {}), ...(aceptar ? { aceptar_grande: "1" } : {}), ...(preparar ? { preparar: "1" } : {}) });
  try {
    // Sin tipo (o con uno raro) va como binario, nunca como JSON.
    const tipo = archivo.type.startsWith("video/") ? archivo.type : "application/octet-stream";
    const r = await fetch(`/api/brutos?${q}`, { method: "POST", headers: { "content-type": tipo }, body: archivo });
    const j = (await r.json().catch(() => null)) as { bruto?: { id: string }; trabajo_id?: string; error?: ErrorApi } | null;
    if (r.ok && j?.bruto) return { bruto_id: j.bruto.id, ...(typeof j.trabajo_id === "string" ? { trabajo_id: j.trabajo_id } : {}) };
    return j?.error?.codigo === "archivo_grande" && !aceptar ? { grande: true } : { error: j?.error ?? null };
  } catch {
    return { error: null };
  }
}
