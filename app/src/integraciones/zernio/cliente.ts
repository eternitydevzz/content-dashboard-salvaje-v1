// Cliente de Zernio: subir vídeo o imágenes, publicar (Trial Reel o carrusel), listar para evitar duplicados y leer analíticas.
// Todo por la API v2. Fuente: docs.zernio.com, leída el 28 dic 2026 (ver grabadas/*.json → _origen).
// Lo marcado «NO VERIFICADO» no se ha comprobado con una cuenta real.
import { crearTransporte, ErrorIntegracion, errorComun, simulandoPorEntorno, type Fetch, type Grabada } from '../comun/http';
import presign from './grabadas/presign.json';
import completarSubida from './grabadas/completar-subida.json';
import subida from './grabadas/subida.json';
import crearPost from './grabadas/crear-post.json';
import crearPostProgramada from './grabadas/crear-post-programada.json';
import crearPostCarrusel from './grabadas/crear-post-carrusel.json';
import crearPostTiktok from './grabadas/crear-post-tiktok.json';
import crearPostYoutube from './grabadas/crear-post-youtube.json';
import crearPostFacebook from './grabadas/crear-post-facebook.json';
import reprogramarPost from './grabadas/reprogramar-post.json';
import listarPosts from './grabadas/listar-posts.json';
import analiticas from './grabadas/analiticas.json';
import obtenerPost from './grabadas/obtener-post.json';
import listarCuentas from './grabadas/listar-cuentas.json';
import validarPost from './grabadas/validar-post.json';
import { explicarErrorZernio, problemasDeValidacion, type ExplicacionZernio } from '../../lib/errores-zernio';
import mejoresHorasGrabada from './grabadas/mejores-horas.json';
import panelDias from './grabadas/panel-dias.json';
import panelTotal from './grabadas/panel-total.json';
import panelAnterior from './grabadas/panel-anterior.json';

export const BASE_ZERNIO = 'https://api.zernio.com/v2';
/** 6.3: la versión de la API con la que envía la app; se apunta en cada envío (publicacion.zernio_api, fijado.zernio_api). */
export const API_ZERNIO: 'v1' | 'v2' = 'v2';
/** FR-028b: margen para relojes desfasados al exigir que el duplicado sea posterior a la publicación. */
export const MARGEN_DUPLICADO_MS = 2 * 60_000;
/** buscarDuplicado: páginas de 100 que mira como mucho. Si la lista sigue, no se sabe si está: no se envía. */
export const MAX_PAGINAS_DUPLICADO = 50;
/** seguidoresDeCuenta: páginas de 100 cuentas de Instagram que mira como mucho. */
const MAX_PAGINAS_CUENTAS = 50;
/** Id del post de la grabada crear-post-programada.json (modo simulado, H43). */
export const ID_POST_PROGRAMADO_SIMULADO = crearPostProgramada.cuerpo.id;
/** Modo simulado (H43, P3-4): cada programada lleva su hora en el id («<id de la grabada>@<hora ISO>»), para que
 *  buscarPublicaciones sepa por sí solo si ya salió. Solo lo crea y lo lee el cliente simulado. */
const SEPARADOR_PROGRAMADA = '@';
function horaDeProgramadaSimulada(id: string): number | null {
  const base = baseDeIdSimulado(id);
  if (!base.startsWith(ID_POST_PROGRAMADO_SIMULADO + SEPARADOR_PROGRAMADA)) return null;
  const t = Date.parse(base.slice(ID_POST_PROGRAMADO_SIMULADO.length + 1));
  return Number.isFinite(t) ? t : null;
}

/**
 * Modo simulado: cada post creado lleva su propio id, «<id de la grabada>~<sufijo único>», como en Zernio de verdad
 * (un post de Zernio, una publicación viva: índice único del central, 20261218002100). Lo simulado que busca por id
 * (GET /posts/:id, la lista, las analíticas) reconoce la grabada por lo que va antes de «~». La lectura horaria
 * simulada del central (functions/metricas-hora/manejador.ts) sigue la misma regla.
 */
export const SEPARADOR_ID_SIMULADO = '~';
/** En otra red que no sea Instagram, el sufijo empieza por ella («~tiktok-…»): así postSimulado da su enlace. */
function idSimulado(base: string, plataforma: PlataformaZernio): string {
  return `${base}${SEPARADOR_ID_SIMULADO}${plataforma === 'instagram' ? '' : `${plataforma}-`}${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}
/** El id de la grabada de un id simulado (el mismo id si no lo es). */
export function baseDeIdSimulado(id: string): string {
  const i = id.indexOf(SEPARADOR_ID_SIMULADO);
  return i < 0 ? id : id.slice(0, i);
}

const GRABADAS: Record<string, Grabada> = {
  'POST /media/uploads': presign,
  'PUT subida': subida,
  'POST /media/uploads/:id/complete': completarSubida,
  'POST /posts': crearPost,
  /** Modo simulado: un pedido con scheduledFor recibe «scheduled» (queda pendiente), no «published». */
  'POST /posts programada': crearPostProgramada,
  /** Modo simulado: un carrusel de imágenes (C7). */
  'POST /posts carrusel': crearPostCarrusel,
  /** Modo simulado (F4b): un vídeo en TikTok, YouTube o Facebook. */
  'POST /posts tiktok': crearPostTiktok,
  'POST /posts youtube': crearPostYoutube,
  'POST /posts facebook': crearPostFacebook,
  'GET /posts': listarPosts,
  'GET /metrics/posts': analiticas,
  'GET /posts/:id': obtenerPost,
  'PATCH /posts/:id': reprogramarPost,
  'GET /accounts': listarCuentas,
  'POST /posts/validations': validarPost,
  'GET /metrics/posts horas': mejoresHorasGrabada,
  'GET /metrics/accounts dias': panelDias,
  'GET /metrics/accounts total': panelTotal,
  'GET /metrics/accounts anterior': panelAnterior,
};

export type EstrategiaTrial = 'MANUAL' | 'SS_PERFORMANCE';
export type PlataformaZernio = 'instagram' | 'tiktok' | 'youtube' | 'facebook';
/** Documentación de Zernio (14-dic): un carrusel de Instagram admite hasta 20 imágenes. */
export const MAXIMO_IMAGENES_CARRUSEL = 20;

export interface OpcionesZernio {
  fetch?: Fetch;
  simular?: boolean;
  /** La clave llega descifrada por variable de entorno solo durante la ejecución. */
  clave?: () => string | undefined;
}

export interface PedidoPublicacion {
  /** accountId de Zernio (cuenta_social.zernio_cuenta_id). */
  cuentaId: string;
  texto: string;
  /** Un Reel: la url del vídeo ya subido. Va esto o `imagenes`, nunca los dos. */
  videoUrl?: string;
  /** Un carrusel (C7): las url de las imágenes (JPG o PNG), en el orden en que se verán; de 1 a 20. Sin Trial. */
  imagenes?: string[];
  /** null = Reel normal; MANUAL o SS_PERFORMANCE = Trial Reel (solo lo ven no seguidores). Con imágenes, siempre null. */
  trial: EstrategiaTrial | null;
  /** v2 (F4b): la red de la cuenta. Sin esto, Instagram. Los Trial son solo de Instagram. */
  plataforma?: PlataformaZernio;
  /** YouTube: el título del Short (platformOptions.title). NO VERIFICADO con una cuenta real. */
  titulo?: string;
  /**
   * El id de la publicación (o del fijado) en la app: no cambia si se reenvía. Va también como `externalId`, para poder
   * preguntar luego a Zernio por ella (buscarDuplicado).
   */
  claveIdempotencia: string;
  /** Sin esto se publica ya (publishNow). */
  programadaPara?: string;
  zonaHoraria?: string;
}

export interface ResultadoPublicacion {
  postId: string | null;
  estado: 'publicada' | 'pendiente' | 'fallida';
  /** true si Zernio dijo 409 duplicate_content y esa publicación que ya tenía (postId) está publicada. */
  duplicado: boolean;
  url: string | null;
  /** Hora real de publicación en Instagram (horaPublicacion), si Zernio la da. */
  publicadaEn: string | null;
  errores: string[];
  status: number;
}

export interface PostZernio {
  id: string;
  /** El id que le dimos nosotros al crearla; null si no se le dio (las de antes de esto, o hechas en Zernio). */
  externalId?: string | null;
  content?: string | null;
  /** draft, pending_approval, scheduled, publishing, published, partial, failed o cancelled (guía post-lifecycle). */
  status?: string;
  /** v2 lo da en ISO; se aceptan también created_at y epoch (ver fechaDePost). */
  createdAt?: string | number;
  created_at?: string | number;
  /** Cuándo saldrá (ISO). En simulación puede faltar. */
  scheduledFor?: string;
  /** v2 solo la da por plataforma; aquí, la de una programada simulada. */
  publishedAt?: string;
  /** Por plataforma: publishedAt = hora real; removedFromPlatformAt = ya no está en la red. */
  platforms?: { platform?: string; accountId?: string; status?: string; platformPostUrl?: string | null; error?: { message?: string } | null; publishedAt?: string | null; removedFromPlatformAt?: string | null }[];
}

export interface AnaliticaPost {
  /** El id con el que Zernio sincroniza el post (externalPostId en v2). */
  postId: string;
  /** El id de la publicación hecha por Zernio (postId en v2); null si se publicó fuera. */
  latePostId: string | null;
  url: string | null;
  vistas: number | null;
  likes: number | null;
  comentarios: number | null;
  compartidos: number | null;
  guardados: number | null;
  alcance: number | null;
  impresiones: number | null;
  /** La documentación no menciona retención para Instagram: llega null hasta que se compruebe. */
  retencion: number | null;
  actualizada_en: string | null;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const txt = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
/** Una fecha ISO legible, sin milisegundos (como el resto de la base); si no, null. */
const fechaIso = (v: unknown): string | null => {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? new Date(t).toISOString().replace(/\.\d+Z$/, 'Z') : null;
};

/** Hora real de publicación: la publishedAt de la entrada de Instagram; si no, la del post (R3-11, hallazgo 3). */
export function horaPublicacion(p: PostZernio): string | null {
  const ig = (p.platforms ?? []).find((x) => x.platform === 'instagram') ?? p.platforms?.[0];
  return fechaIso(ig?.publishedAt) ?? fechaIso(p.publishedAt);
}

/** Cuándo detectó Zernio que el post ya no está en la plataforma (removedFromPlatformAt); el estado sigue «published». */
export function retiradaEn(p: PostZernio): string | null {
  for (const x of p.platforms ?? []) {
    const t = fechaIso(x.removedFromPlatformAt);
    if (t) return t;
  }
  return null;
}

/** Zernio no lo publicó ni lo publicará: falló, o se canceló (cuenta desconectada o copias quitadas). */
const sinSalir = (status: string | undefined) => status === 'failed' || status === 'cancelled';

/** Enlaces de mentira de un post simulado ya publicado, uno por red. */
const ENLACES_SIMULADOS: Record<string, string> = {
  instagram: 'https://www.instagram.com/reel/ABC123xyz/',
  carrusel: 'https://www.instagram.com/p/CAR123xyz/',
  tiktok: 'https://www.tiktok.com/@john.clips/video/7451234567890123456',
  youtube: 'https://www.youtube.com/shorts/AbCdEfGhIjK',
  facebook: 'https://www.facebook.com/reel/1234567890123456',
};

/**
 * Solo en simulación (H43, P3-4): cómo está un post creado por el cliente simulado, según su id. Una programada sigue
 * «scheduled» hasta su hora y sale publicada a esa hora; las demás ya están publicadas. null si el id no es simulado.
 */
function postSimulado(id: string): PostZernio | null {
  const hora = horaDeProgramadaSimulada(id);
  if (hora === null && !id.includes(SEPARADOR_ID_SIMULADO)) return null;
  if (hora !== null && hora > Date.now()) return { id, status: 'scheduled', platforms: [{ platform: 'instagram', status: 'pending' }] };
  const publishedAt = new Date(hora ?? Date.now()).toISOString();
  const post = structuredClone(obtenerPost.cuerpo) as PostZernio;
  const red = /~(tiktok|youtube|facebook)-/.exec(id)?.[1] ?? 'instagram';
  const platformPostUrl = ENLACES_SIMULADOS[baseDeIdSimulado(id) === crearPostCarrusel.cuerpo.id ? 'carrusel' : red];
  return { ...post, id, publishedAt, platforms: post.platforms!.map((x) => ({ ...x, platform: red, publishedAt, platformPostUrl })) };
}

function traducirError(status: number, cuerpo: unknown) {
  const x = explicarErrorZernio(status, cuerpo); // A2: por código, con su acción
  return x ? { codigo: x.codigo, mensaje: x.es, mensaje_en: x.en } : errorComun('Zernio', status);
}

/** Fecha de creación de un post en ms (createdAt o created_at; ISO o epoch en s o ms), o null si no se puede leer. */
export function fechaDePost(p: PostZernio): number | null {
  const v: unknown = p.createdAt ?? p.created_at;
  let n: number;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'string' && /^\d+(\.\d+)?$/.test(v.trim())) n = Number(v);
  else if (typeof v === 'string') {
    // A8: solo ISO 8601. Date.parse acepta cualquier cosa («-5» es el año 2001) y lee una ISO sin zona en la hora local:
    // en España, una hora antes, y el post propio parecería de otra publicación (se publicaría dos veces). Sin zona = UTC.
    const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(v.trim());
    if (!m) return null;
    const t = Date.parse(m[2] ? `${m[1]}T${m[2]}${m[3] ?? 'Z'}` : m[1]);
    return Number.isFinite(t) ? t : null;
  } else return null;
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n >= 1e14) return null; // microsegundos o nanosegundos: leerlos como ms daría una fecha de dentro de siglos
  return n < 1e12 ? n * 1000 : n; // por debajo de 1e12 son segundos
}

export function crearClienteZernio(o: OpcionesZernio = {}) {
  const simular = o.simular ?? simulandoPorEntorno();
  const transporte = (traducir = traducirError) => crearTransporte({
    servicio: 'zernio',
    nombre: 'Zernio',
    base: BASE_ZERNIO,
    autenticar: (clave) => ({ Authorization: `Bearer ${clave}` }),
    clave: o.clave ?? (() => process.env.ZERNIO_API_KEY),
    grabadas: GRABADAS,
    fetch: o.fetch,
    simular: o.simular,
    traducirError: traducir,
  });
  const peticion = transporte();

  /**
   * Una página de cualquier lista de v2: { data, pagination: { nextCursor, hasMore } }; `cursor` null = no hay más. Una
   * página vacía con cursor NO es el final. Si falta la lista o la paginación, o el cursor es el mismo que se mandó
   * (sería un bucle sin fin), lanza: leerlo como «no hay más» haría reenviar una publicación o dar cifras a medias.
   */
  async function leerPagina<T>(ruta: string, query: Record<string, string | number | undefined>, claveGrabada?: string): Promise<{ data: T[]; cursor: string | null }> {
    const r = await peticion({ metodo: 'GET', ruta, query, claveGrabada });
    const c = (r.cuerpo ?? {}) as { data?: T[]; pagination?: { nextCursor?: string | null; hasMore?: boolean } };
    const hayMas = c.pagination?.hasMore;
    const cursor = hayMas ? txt(c.pagination?.nextCursor) : null;
    if (!Array.isArray(c.data) || typeof hayMas !== 'boolean' || (hayMas && (!cursor || cursor === query.cursor))) {
      throw new ErrorIntegracion('zernio', 'respuesta_rara', 'Zernio devolvió una lista con una forma que no entiendo.');
    }
    return { data: c.data, cursor };
  }

  async function prepararSubida(a: { nombre: string; tipo: string }) {
    // Una clave nueva cada vez: repetirla devolvería la misma dirección de subida, que caduca en 1 h.
    const r = await peticion({ metodo: 'POST', ruta: '/media/uploads', json: { filename: a.nombre, contentType: a.tipo }, cabeceras: { 'Idempotency-Key': globalThis.crypto.randomUUID() } });
    const c = r.cuerpo as { id?: string; uploadUrl?: string; url?: string; expiresIn?: number };
    if (!c?.id || !c.uploadUrl || !c.url) throw new ErrorIntegracion('zernio', 'respuesta_rara', 'Zernio no devolvió la dirección para subir el archivo.');
    return { id: c.id, urlSubida: c.uploadUrl, urlPublica: c.url, caducaEnSegundos: num(c.expiresIn) };
  }

  /** `datos`: el archivo ya en memoria. `archivo` (F7-5): su ruta; se lee del disco por trozos (para vídeos). */
  type Contenido = { datos: Uint8Array } | { archivo: string };

  async function subirArchivo(a: { urlSubida: string; tipo: string } & Contenido) {
    const binario = 'archivo' in a ? { archivo: a.archivo, tipo: a.tipo } : { datos: a.datos, tipo: a.tipo };
    await peticion({ metodo: 'PUT', urlExterna: a.urlSubida, claveGrabada: 'PUT subida', binario });
  }

  /** Pedir la dirección, PUT del archivo y confirmarlo. Devuelve la url para mediaItems. */
  async function subirVideo(a: { nombre: string; tipo: string } & Contenido) {
    const s = await prepararSubida(a);
    await subirArchivo({ ...a, urlSubida: s.urlSubida });
    const r = await peticion({ metodo: 'POST', ruta: `/media/uploads/${encodeURIComponent(s.id)}/complete`, claveGrabada: 'POST /media/uploads/:id/complete' });
    const url = txt((r.cuerpo as { url?: string } | null)?.url);
    if (!url) throw new ErrorIntegracion('zernio', 'respuesta_rara', 'Zernio no confirmó la subida del archivo.');
    return url;
  }

  /** Una imagen de un carrusel (C7): igual que el vídeo, con su Content-Type (image/jpeg o image/png). */
  const subirImagen = subirVideo;

  /** mediaItems del pedido: un vídeo, o de 1 a 20 imágenes en orden (sin Trial). Si no cuadra, lanza sin llamar. */
  function mediosDe(p: PedidoPublicacion): { type: 'video' | 'image'; url: string }[] {
    if (p.imagenes !== undefined) {
      if (p.videoUrl) throw new ErrorIntegracion('zernio', 'pedido_invalido', 'Una publicación lleva un vídeo o imágenes, no las dos cosas.');
      if (p.trial) throw new ErrorIntegracion('zernio', 'trial_no_carrusel', 'Un carrusel no puede ser Trial Reel: los Trial son solo de Reels.');
      if (!p.imagenes.length || p.imagenes.length > MAXIMO_IMAGENES_CARRUSEL) {
        throw new ErrorIntegracion('zernio', 'pedido_invalido', `Un carrusel lleva de 1 a ${MAXIMO_IMAGENES_CARRUSEL} imágenes (hay ${p.imagenes.length}).`);
      }
      return p.imagenes.map((url) => ({ type: 'image', url }));
    }
    if (!p.videoUrl) throw new ErrorIntegracion('zernio', 'pedido_invalido', 'Falta el vídeo o las imágenes de la publicación.');
    return [{ type: 'video', url: p.videoUrl }];
  }

  /** Cuerpo de POST /posts (y de /posts/validations, que acepta el mismo). Si el pedido no cuadra, lanza sin llamar. */
  function cuerpoPost(p: PedidoPublicacion): Record<string, unknown> {
    const plataforma = p.plataforma ?? 'instagram';
    if (p.trial && plataforma !== 'instagram') {
      throw new ErrorIntegracion('zernio', 'trial_solo_instagram', 'Los Trial Reels son solo de Instagram: en otra red se publica normal.');
    }
    const mediaItems = mediosDe(p);
    const destino: Record<string, unknown> = { platform: plataforma, accountId: p.cuentaId };
    if (p.trial) destino.platformOptions = { trialParams: { graduationStrategy: p.trial } };
    if (plataforma === 'youtube' && p.titulo) destino.platformOptions = { title: p.titulo };
    const cuerpo: Record<string, unknown> = {
      content: p.texto,
      mediaItems,
      platforms: [destino],
      externalId: p.claveIdempotencia,
    };
    if (p.programadaPara) {
      cuerpo.scheduledFor = p.programadaPara;
      if (p.zonaHoraria) cuerpo.timezone = p.zonaHoraria;
    } else {
      cuerpo.publishNow = true;
    }
    return cuerpo;
  }

  /**
   * A2: POST /posts/validations, la prueba en seco de Zernio (no crea nada, según validate-post).
   * Devuelve los problemas ([] = válida); un error HTTP lanza ErrorIntegracion con el código traducido. Nunca reintenta.
   */
  async function validarPublicacion(p: PedidoPublicacion): Promise<ExplicacionZernio[]> {
    const r = await peticion({ metodo: 'POST', ruta: '/posts/validations', json: cuerpoPost(p) });
    return problemasDeValidacion(r.cuerpo);
  }

  async function crearPublicacion(p: PedidoPublicacion): Promise<ResultadoPublicacion> {
    if (!p.claveIdempotencia?.trim()) {
      throw new ErrorIntegracion('zernio', 'falta_idempotencia', 'Falta la clave de idempotencia de la publicación: sin ella un reenvío podría duplicarla.');
    }
    const plataforma = p.plataforma ?? 'instagram';
    const cuerpo = cuerpoPost(p);
    let cuerpoError: unknown = null; // ErrorIntegracion solo lleva un extracto: aquí hace falta existingPostId entero
    const enviar = transporte((status, c) => {
      cuerpoError = c;
      return traducirError(status, c);
    });
    let r;
    try {
      r = await enviar({
        metodo: 'POST',
        ruta: '/posts',
        json: cuerpo,
        cabeceras: { 'Idempotency-Key': p.claveIdempotencia },
        // Solo cuenta en modo simulado: la respuesta grabada de una programada.
        claveGrabada: p.programadaPara ? 'POST /posts programada' : p.imagenes ? 'POST /posts carrusel' : plataforma !== 'instagram' ? `POST /posts ${plataforma}` : undefined,
      });
    } catch (e) {
      // Solo es «ya publicada» un 409 duplicate_content cuya publicación existente está publicada. Lo demás es un fallo.
      if (e instanceof ErrorIntegracion && e.status === 409 && e.codigo === 'duplicado') {
        const existente = txt((cuerpoError as { error?: { details?: { existingPostId?: unknown } } } | null)?.error?.details?.existingPostId);
        const ya = existente ? await obtenerPublicacion(existente).catch(() => null) : null;
        if (ya?.status === 'published') {
          return { postId: ya.id, estado: 'publicada', duplicado: true, url: txt(ya.platforms?.find((x) => x.platformPostUrl)?.platformPostUrl), publicadaEn: horaPublicacion(ya), errores: [], status: 409 };
        }
      }
      throw e;
    }
    const post = (r.cuerpo ?? {}) as PostZernio;
    const plataformas = post.platforms ?? [];
    const errores = plataformas.filter((x) => x.status === 'failed').map((x) => `${x.platform}: ${x.error?.message ?? 'sin motivo'}`);
    // 202 = sale ya y 201 = programada: las dos vuelven «scheduled» (pendiente) y las cierra seguirPublicacion o la lectura.
    let estado: ResultadoPublicacion['estado'];
    if (post.status === 'failed' || post.status === 'partial' || post.status === 'cancelled' || errores.length) estado = 'fallida';
    else if (post.status === 'published') estado = 'publicada';
    else estado = 'pendiente'; // scheduled, publishing
    // H43, solo en simulación: la grabada de una programada trae siempre el mismo id; se le añade su hora.
    const grabado = simular && p.programadaPara && post.id === ID_POST_PROGRAMADO_SIMULADO && Number.isFinite(Date.parse(p.programadaPara))
      ? `${ID_POST_PROGRAMADO_SIMULADO}${SEPARADOR_PROGRAMADA}${new Date(p.programadaPara).toISOString()}`
      : txt(post.id);
    // Solo en simulación: la grabada trae siempre el mismo id; cada post creado recibe el suyo.
    const postId = simular && grabado ? idSimulado(grabado, plataforma) : grabado;
    return {
      postId,
      estado,
      duplicado: false,
      url: txt(plataformas.find((x) => x.platformPostUrl)?.platformPostUrl),
      publicadaEn: estado === 'publicada' ? horaPublicacion(post) : null,
      errores,
      status: r.status,
    };
  }

  /** Una página de GET /posts, lo último creado primero; `cursor`, el de la página anterior (null = no hay más). */
  async function listarPublicaciones(a: { cursor?: string; limite?: number; cuentaId?: string; externalId?: string }): Promise<{ posts: PostZernio[]; cursor: string | null }> {
    const { data, cursor } = await leerPagina<PostZernio>('/posts', { sort: 'created-desc', limit: a.limite ?? 50, accountId: a.cuentaId, externalId: a.externalId, cursor: a.cursor });
    return { posts: data, cursor };
  }

  /**
   * Antes de reenviar una publicación fallida (botón manual, nunca automático): ¿ya está en Zernio?
   * Primero por `externalId` (nuestro id; list-posts: «Your own id for the post, matched exactly»). Si no aparece, porque
   * se envió antes de mandarlo, coincide por cuenta + texto; ignora las que Zernio marca como fallidas o canceladas.
   * FR-028b (H2): el post tiene que haberse creado después de `desde` (cuándo se creó la publicación en la app), con un
   * margen de 2 min por si los relojes no cuadran. Uno con fecha anterior (la misma descripción de hace días, o texto
   * vacío) es de otra publicación: no se toma. La fecha se lee de
   * `createdAt` o `created_at`, en ISO o epoch (s o ms). Si hay un candidato (cuenta, texto, no fallido) cuya fecha no se
   * puede leer y ninguno seguro, FALLA CERRADO: lanza `fecha_ilegible` (no devuelve null), para que nadie la reenvíe.
   * Mira toda la lista de la cuenta. Si llega al tope de páginas sin acabarla, FALLA CERRADO: `busqueda_incompleta`.
   * `descartar`: ids que no valen (ya son de otra publicación de la app); se sigue buscando como si no estuvieran.
   */
  async function buscarDuplicado(a: { externalId?: string; cuentaId: string; texto: string; desde: string; descartar?: (id: string) => boolean }) {
    const max = MAX_PAGINAS_DUPLICADO;
    const limite = Date.parse(a.desde) - MARGEN_DUPLICADO_MS;
    const incompleta = () => new ErrorIntegracion('zernio', 'busqueda_incompleta', 'Esta cuenta tiene demasiadas publicaciones en Zernio y no pude mirarlas todas.');
    let dudoso = false;
    let cursor: string | null | undefined;
    if (a.externalId) {
      for (let pagina = 1; cursor !== null && pagina <= max; pagina++) {
        const lote = await listarPublicaciones({ cursor, limite: 100, externalId: a.externalId });
        const suya = lote.posts.find((p) => p.externalId === a.externalId && !sinSalir(p.status));
        if (suya) return suya;
        cursor = lote.cursor;
      }
      if (cursor !== null) throw incompleta();
      cursor = undefined;
    }
    for (let pagina = 1; cursor !== null && pagina <= max; pagina++) {
      const lote = await listarPublicaciones({ cursor, limite: 100, cuentaId: a.cuentaId });
      cursor = lote.cursor;
      const { posts } = lote;
      const candidatos = posts.filter(
        (p) =>
          !sinSalir(p.status) &&
          !a.descartar?.(p.id) &&
          (p.content ?? '').trim() === a.texto.trim() &&
          (p.platforms ?? []).some((x) => x.accountId === a.cuentaId && !sinSalir(x.status)),
      );
      for (const p of candidatos) {
        const t = fechaDePost(p);
        if (t === null || !Number.isFinite(limite)) dudoso = true;
        else if (t >= limite) return p;
      }
    }
    if (dudoso) {
      throw new ErrorIntegracion('zernio', 'fecha_ilegible', 'Zernio tiene una publicación igual en esa cuenta, pero no puedo leer su fecha para saber si es esta.');
    }
    if (cursor !== null) throw incompleta();
    return null;
  }

  /**
   * Regla 37: las publicaciones de Zernio con esos ids (para saber si una `pendiente` ya salió o falló).
   * Pagina GET /posts con un tope; lo que no aparezca en esas páginas no se devuelve.
   */
  async function buscarPublicaciones(a: { ids: string[] }): Promise<PostZernio[]> {
    const faltan = new Set(a.ids);
    const halladas: PostZernio[] = [];
    if (simular) {
      for (const id of [...faltan]) {
        const post = postSimulado(id);
        if (post && faltan.delete(id)) halladas.push(post);
      }
    }
    let cursor: string | null | undefined;
    for (let pagina = 1; cursor !== null && pagina <= 5 && faltan.size; pagina++) {
      const lote = await listarPublicaciones({ cursor, limite: 100 });
      cursor = lote.cursor;
      for (const p of lote.posts) if (faltan.delete(p.id)) halladas.push(p);
    }
    return halladas;
  }

  /** GET /posts/{postId} → la publicación. 404 = Zernio no la conoce → null. */
  async function obtenerPublicacion(id: string): Promise<PostZernio | null> {
    const simulado = simular ? postSimulado(id) : null;
    if (simulado) return simulado;
    try {
      const r = await peticion({ metodo: 'GET', ruta: `/posts/${encodeURIComponent(id)}`, claveGrabada: 'GET /posts/:id' });
      const post = r.cuerpo as PostZernio | null;
      if (!post || typeof post !== 'object') return null;
      // Simulado: la grabada trae siempre el mismo id; responde con el que se pidió, como Zernio.
      return simular ? { ...post, id } : post;
    } catch (e) {
      if (e instanceof ErrorIntegracion && e.status === 404) return null;
      throw e;
    }
  }

  /**
   * D.4: PATCH /posts/{postId} con solo `scheduledFor` (docs.zernio.com/v2/posts/update-post): cambia la hora del mismo
   * post, no crea otro. OJO: Zernio también deja cambiar una fallida o cancelada, y eso la volvería a enviar; quien llama
   * comprueba antes que sigue «scheduled». Una sola llamada, sin reintentos.
   * shortcut: en simulación la programada sigue saliendo a su hora de antes (va en su id); si hace falta, guardarla aparte.
   */
  async function reprogramarPublicacion(a: { postId: string; programadaPara: string }): Promise<void> {
    const cambiar = transporte((status, c) => {
      const motivo = txt((c as { error?: { message?: unknown } } | null)?.error?.message);
      return explicarErrorZernio(status, c) || !motivo ? traducirError(status, c) : { codigo: 'error_servicio', mensaje: `Zernio no la ha cambiado: ${motivo}`, mensaje_en: `Zernio did not change it: ${motivo}` };
    });
    const r = await cambiar({ metodo: 'PATCH', ruta: `/posts/${encodeURIComponent(a.postId)}`, json: { scheduledFor: a.programadaPara }, claveGrabada: 'PATCH /posts/:id' });
    if (!simular && Date.parse((r.cuerpo as PostZernio | null)?.scheduledFor ?? '') !== Date.parse(a.programadaPara)) {
      throw new ErrorIntegracion('zernio', 'respuesta_rara', 'Zernio no ha confirmado la hora nueva.', null, null, 'Zernio did not confirm the new time.');
    }
  }

  /**
   * Mejora 1 del informe de R3-11: seguidores de una cuenta de Instagram, para no ofrecer un Trial Reel que Instagram
   * rechazaría (pide 200). GET /accounts?platform=instagram: followersCount y followersLastUpdated, solo con acceso a
   * analíticas. null si no se sabe.
   */
  async function seguidoresDeCuenta(cuentaId: string): Promise<{ seguidores: number; actualizado_en: string | null } | null> {
    let cursor: string | null | undefined;
    for (let pagina = 1; cursor !== null && pagina <= MAX_PAGINAS_CUENTAS; pagina++) {
      const lote: { data: Record<string, unknown>[]; cursor: string | null } = await leerPagina('/accounts', { platform: 'instagram', limit: 100, cursor });
      cursor = lote.cursor;
      const c = lote.data.find((x) => x?.id === cuentaId);
      if (!c) continue;
      const n = num(c.followersCount);
      return n === null || n < 0 ? null : { seguidores: n, actualizado_en: txt(c.followersLastUpdated) };
    }
    return null;
  }

  /**
   * Una página de GET /metrics/posts?syncStatus=synced: las cifras de cada publicación (`cursor` null = no hay más).
   * `ids` solo cuenta en modo simulado: la grabada trae un solo post, y cada id pedido que sea de un post simulado de esa
   * grabada («<externalPostId o postId>~…») recibe sus mismas cifras con su propio id (en la primera página).
   */
  async function leerAnaliticas(a: { plataforma: string; desde: string; hasta: string; cursor?: string; ids?: string[] }): Promise<{ posts: AnaliticaPost[]; cursor: string | null }> {
    const lote = await leerPagina<Record<string, unknown>>('/metrics/posts', { syncStatus: 'synced', platform: a.plataforma, fromDate: a.desde, toDate: a.hasta, limit: 50, cursor: a.cursor });
    let filas = lote.data;
    if (simular && a.ids?.length && !a.cursor) {
      const copias = a.ids.flatMap((id) => {
        const base = baseDeIdSimulado(id);
        const p = base !== id && filas.find((x) => x.externalPostId === base || x.postId === base);
        return p ? [{ ...p, externalPostId: id, postId: null }] : [];
      });
      filas = [...filas, ...copias];
    }
    const posts = filas.map((p) => {
      const m = (p.metrics ?? {}) as Record<string, unknown>;
      return {
        postId: txt(p.externalPostId) ?? txt(p.postId) ?? '',
        latePostId: txt(p.postId),
        url: txt(p.platformPostUrl),
        vistas: num(m.views),
        likes: num(m.likes),
        comentarios: num(m.comments),
        compartidos: num(m.shares),
        guardados: num(m.saves),
        alcance: num(m.reach),
        impresiones: num(m.impressions),
        // completionRate es de TikTok; en Instagram un 0 no sería un dato (hallazgo 5 de R3-11).
        retencion: p.platform === 'tiktok' ? num(m.completionRate) : null,
        actualizada_en: txt(p.lastSyncedAt),
      };
    });
    return { posts, cursor: lote.cursor };
  }

  // A5: la idea de pedir las mejores horas y el periodo anterior, de Enriquemarq1/zernio-library-skills@d5629640
  // (apps/white-label-app/zernio.js), MIT, (c) 2026 Enrique Marquez. Piden acceso a analíticas: en los planes antiguos es
  // un add-on de pago (402/403). NO VERIFICADO con la cuenta real: confirmar en la factura de Zernio que no se paga aparte.

  /**
   * GET /metrics/posts?groupBy=dayOfWeek,hour (los últimos 90 días): franjas con su interacción media. `dia` 0 = lunes;
   * `hora` en UTC. Zernio numera los días desde 1 = lunes y da la SUMA de la franja: se divide por sus publicaciones.
   */
  async function mejoresHoras(): Promise<{ dia: number; hora: number; interaccion: number; publicaciones: number }[]> {
    const { data } = await leerPagina<Record<string, unknown>>('/metrics/posts', { groupBy: 'dayOfWeek,hour', metrics: 'engagement', platform: 'instagram' }, 'GET /metrics/posts horas');
    return data.flatMap((x) => {
      const dia = num(x?.dayOfWeek), hora = num(x?.hour), publicaciones = num(x?.postCount), suma = num((x?.metrics as Record<string, unknown> | undefined)?.engagement);
      if (dia === null || hora === null || suma === null || !publicaciones || dia < 1 || dia > 7 || hora < 0 || hora > 23) return [];
      return [{ dia: dia - 1, hora, interaccion: suma / publicaciones, publicaciones }];
    });
  }

  /**
   * Seguidores ganados cada día (UTC) y en las dos ventanas: la pedida y la de la misma duración que acaba el día antes.
   * v2 no compara periodos: es una llamada por ventana, más la de los días. Cada una con su followersGrowth, porque sumar
   * los días no da el total de la ventana (el primero se compara con el de antes de ella).
   * NO VERIFICADO con la cuenta real: que followersGrowth dé lo mismo que daba el «gained» de v1 (la documentación los
   * define igual: el último recuento menos el primero de la ventana; por día, contra el recuento anterior).
   */
  async function panelAnaliticas(a: { desde: string; hasta: string }) {
    const DIA_MS = 86_400_000;
    const dia = (ms: number) => new Date(ms).toISOString().slice(0, 10);
    const inicio = Date.parse(a.desde);
    const antes = { desde: dia(inicio - (Date.parse(a.hasta) - inicio) - DIA_MS), hasta: dia(inicio - DIA_MS) };
    const leer = async (v: { desde: string; hasta: string }, granularity: 'day' | 'total', grabada: string) =>
      (await leerPagina<Record<string, unknown>>(
        '/metrics/accounts',
        { platform: 'instagram', fromDate: v.desde, toDate: v.hasta, granularity, groupBy: 'none', metrics: 'followers,followersGrowth', limit: 100 },
        `GET /metrics/accounts ${grabada}`,
      )).data.map((f) => {
        const m = (f?.metrics ?? {}) as Record<string, unknown>;
        return { dia: txt(f?.date), actual: num(m.followers), ganados: num(m.followersGrowth) };
      });
    const [dias, total, anterior] = await Promise.all([leer(a, 'day', 'dias'), leer(a, 'total', 'total'), leer(antes, 'total', 'anterior')]);
    const seg = (f: (typeof total)[number] | undefined) => (f ? { actual: f.actual, ganados: f.ganados } : null);
    // Un día sin recuento puede llegar vacío o faltar: va a 0, como en v1, para que el gráfico tenga todos los días.
    const porDia = new Map(dias.map((d) => [d.dia, d.ganados ?? 0]));
    const ventana = Array.from({ length: Math.round((Date.parse(a.hasta) - inicio) / DIA_MS) + 1 }, (_, i) => dia(inicio + i * DIA_MS));
    return {
      dias: dias.length ? ventana.map((d) => ({ dia: d, ganados: porDia.get(d) ?? 0 })) : [],
      seguidores: seg(total[0]),
      antes: seg(anterior[0]),
    };
  }

  return { prepararSubida, subirArchivo, subirVideo, subirImagen, validarPublicacion, crearPublicacion, listarPublicaciones, buscarDuplicado, buscarPublicaciones, obtenerPublicacion, reprogramarPublicacion, seguidoresDeCuenta, leerAnaliticas, mejoresHoras, panelAnaliticas };
}
