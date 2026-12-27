// F5-3 · copia de seguridad y restauración de TODO lo de la persona (base, vídeos, estilos, ediciones), en datos/copias/<fecha>/.
// En el disco del Mac (APFS) los archivos se clonan: la copia casi no ocupa hasta que algo cambia. No protege si se rompe el
// disco: para eso hay que llevar la carpeta a otro. Las claves van cifradas con el Llavero: en otro Mac hay que volver a ponerlas.
// Restaurar se aplica al arrancar, antes de abrir la base, y aparta lo actual en vez de borrarlo.
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { carpetaDatos } from "./base";
import { espacioLibre, tamanoCarpeta } from "./sistema";
import { ErrorApiLocal } from "./api";

const MARCA = ".restaurar";
/** Fase 5.5: la carpeta de otro disco donde también se guardan copias (ruta completa), como `.restaurar`. */
const DESTINO = ".destino";
const EXTERNA = "externa:"; // prefijo en `.restaurar`: la copia pedida está en el otro disco
const FALLO = ".fallo";
const MARGEN_BYTES = 1024 ** 3;
/** Ni las propias copias ni los modelos (los pone el instalador en cada equipo). */
const FUERA = new Set(["copias", "modelos"]);
const NOMBRE = /^(antes-de-restaurar-)?\d{4}-\d{2}-\d{2}_\d{6}$/;

const carpetaCopias = () => path.join(path.resolve(carpetaDatos()), "copias");
const lista = (dir: string) => fs.readdirSync(dir).filter((n) => !FUERA.has(n) && n !== ".DS_Store");

function sello(d = new Date()): string {
  const n = (v: number) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())}_${n(d.getHours())}${n(d.getMinutes())}${n(d.getSeconds())}`;
}

/** ¿El disco clona archivos sin ocupar? Si no, la copia ocupa lo mismo que el original y hay que mirar el espacio. */
function clona(dir: string): boolean {
  const a = path.join(dir, `.prueba-${process.pid}`);
  try {
    fs.writeFileSync(a, "x");
    fs.copyFileSync(a, `${a}-2`, fs.constants.COPYFILE_FICLONE_FORCE);
    return true;
  } catch {
    return false;
  } finally {
    fs.rmSync(a, { force: true });
    fs.rmSync(`${a}-2`, { force: true });
  }
}

/** `dir` = donde se escribe: el espacio se mide en SU disco (fase 5.5: el de destino, no el del Mac). */
function exigirEspacio(dir: string, origen: string, nombres: string[]): void {
  const hace = clona(dir) ? 0 : nombres.reduce((s, n) => s + Math.max(tamanoCarpeta(path.join(origen, n)), fs.statSync(path.join(origen, n)).size), 0);
  if (espacioLibre(dir) < hace + MARGEN_BYTES) {
    throw new ErrorApiLocal("sin_espacio", "No queda espacio en el disco para la copia. Libera espacio y vuelve a intentarlo.", 507, { mensaje_en: "Not enough disk space for the backup. Free up space and try again." });
  }
}

const copiar = (de: string, a: string) => fs.promises.cp(de, a, { recursive: true, mode: fs.constants.COPYFILE_FICLONE, preserveTimestamps: true, verbatimSymlinks: true });

function baseSana(archivo: string): boolean {
  if (!fs.existsSync(archivo)) return false;
  let db: Database.Database | null = null;
  try {
    db = new Database(archivo, { fileMustExist: true });
    return db.pragma("integrity_check", { simple: true }) === "ok" && !!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'marca'").get();
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

export interface Copias {
  carpeta: string;
  copias: string[];
  /** La que se restaurará al volver a abrir la app. */
  pendiente: string | null;
  /** La última restauración no se pudo hacer (los datos siguen como estaban). */
  fallo: string | null;
  /** Fase 5.5: la carpeta de otro disco elegida (null si ninguna), si ahora está conectada, y sus copias. */
  destino: string | null;
  destino_disponible: boolean;
  externas: string[];
}

const leer = (n: string) => {
  try {
    return fs.readFileSync(path.join(carpetaCopias(), n), "utf8").trim() || null;
  } catch {
    return null;
  }
};

const fecha = (n: string) => n.replace("antes-de-restaurar-", "");
/** Las copias enteras de una carpeta, la más nueva primero. Una a medias (`.haciendo-…`) nunca sale. */
const copiasEn = (dir: string) => fs.readdirSync(dir).filter((n) => NOMBRE.test(n) && fs.existsSync(path.join(dir, n, "maestria.db"))).sort((a, b) => fecha(b).localeCompare(fecha(a)));
const sinPrefijo = (n: string | null) => (n?.startsWith(EXTERNA) ? n.slice(EXTERNA.length) : n);

/** ¿Está conectado el disco de la carpeta elegida? */
function destinoListo(destino: string | null): destino is string {
  try {
    return !!destino && fs.statSync(destino).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Elige (o quita, con null) la carpeta de otro disco donde guardar copias. Tiene que existir, ser una ruta completa y
 * estar FUERA de la carpeta de datos (dentro, la copia se copiaría a sí misma y no protegería de nada).
 */
export function fijarDestino(ruta: string | null): void {
  const marca = path.join(carpetaCopias(), DESTINO);
  if (ruta === null) return fs.rmSync(marca, { force: true });
  const mal = (es: string, en: string) => new ErrorApiLocal("destino_invalido", es, 400, { mensaje_en: en, campo: "destino" });
  if (!path.isAbsolute(ruta)) throw mal("Escribe la ruta completa de la carpeta (por ejemplo /Volumes/MiDisco/copias).", "Type the full path of the folder (for example /Volumes/MyDisk/backups).");
  let real: string;
  try {
    real = fs.realpathSync(ruta);
    if (!fs.statSync(real).isDirectory()) throw new Error("no es carpeta");
  } catch {
    throw mal("No encuentro esa carpeta. Comprueba que el disco está conectado y que la carpeta existe.", "I can't find that folder. Check that the disk is connected and the folder exists.");
  }
  const datos = fs.realpathSync(path.resolve(carpetaDatos()));
  if (real === datos || real.startsWith(datos + path.sep)) throw mal("Esa carpeta está dentro de la carpeta de datos de la app: elige una de otro disco.", "That folder is inside the app's data folder: choose one on another disk.");
  fs.mkdirSync(carpetaCopias(), { recursive: true });
  fs.writeFileSync(marca, real);
}

export function listarCopias(): Copias {
  const dir = carpetaCopias();
  const destino = leer(DESTINO);
  const listo = destinoListo(destino);
  return {
    carpeta: dir,
    copias: fs.existsSync(dir) ? copiasEn(dir) : [],
    pendiente: sinPrefijo(leer(MARCA)),
    fallo: sinPrefijo(leer(FALLO)),
    destino,
    destino_disponible: listo,
    externas: listo ? copiasEn(destino) : [],
  };
}

/** La carpeta donde va (o de donde sale) una copia: la del Mac, o la del otro disco si está conectado. */
function carpetaDe(externa: boolean): string {
  if (!externa) return carpetaCopias();
  const destino = leer(DESTINO);
  if (!destinoListo(destino)) {
    throw new ErrorApiLocal("destino_no_disponible", "El disco de las copias no está conectado (o aún no has elegido su carpeta). Conéctalo y vuelve a intentarlo. Las copias del Mac siguen igual.", 409, {
      mensaje_en: "The backup disk is not connected (or you haven't chosen its folder yet). Connect it and try again. The copies on the Mac are untouched.",
    });
  }
  return destino;
}

/** `externa` (fase 5.5): la copia va a la carpeta del otro disco en vez de a datos/copias. */
export async function crearCopia(db: Database.Database, externa = false): Promise<string> {
  if (db.prepare("SELECT 1 FROM trabajo WHERE estado = 'en_curso' AND eliminado_en IS NULL LIMIT 1").get()) {
    throw new ErrorApiLocal("trabajo_en_curso", "Hay un trabajo en marcha. Espera a que acabe para hacer la copia.", 409, { mensaje_en: "A job is running. Wait for it to finish before making the backup." });
  }
  const datos = path.resolve(carpetaDatos());
  const dir = carpetaDe(externa);
  fs.mkdirSync(dir, { recursive: true });
  const nombres = lista(datos).filter((n) => !n.startsWith("maestria.db"));
  exigirEspacio(dir, datos, nombres);
  const nombre = sello();
  const temporal = path.join(dir, `.haciendo-${nombre}`);
  fs.mkdirSync(temporal);
  try {
    // La base primero: si un vídeo se añade a mitad, sobra un archivo; nunca falta uno que la base nombre.
    db.prepare("VACUUM INTO ?").run(path.join(temporal, "maestria.db"));
    if (!baseSana(path.join(temporal, "maestria.db"))) throw new Error("la base copiada no pasa la comprobación");
    for (const n of nombres) await copiar(path.join(datos, n), path.join(temporal, n));
    fs.renameSync(temporal, path.join(dir, nombre)); // solo aparece en la lista cuando está entera
  } catch (e) {
    fs.rmSync(temporal, { recursive: true, force: true });
    throw e;
  }
  return nombre;
}

export function pedirRestauracion(nombre: string, externa = false): void {
  const dir = path.join(NOMBRE.test(nombre) ? carpetaDe(externa) : carpetaCopias(), nombre);
  if (!NOMBRE.test(nombre) || !fs.existsSync(dir)) throw new ErrorApiLocal("no_encontrado", "No encuentro esa copia.", 404, { mensaje_en: "That backup was not found." });
  if (!baseSana(path.join(dir, "maestria.db"))) throw new ErrorApiLocal("copia_rota", "Esa copia está dañada y no se puede restaurar.", 409, { mensaje_en: "That backup is damaged and cannot be restored." });
  fs.writeFileSync(path.join(carpetaCopias(), MARCA), externa ? `${EXTERNA}${nombre}` : nombre);
}

/** Al arrancar, ANTES de abrir la base: aplica la restauración pedida. Si algo falla, lo actual vuelve a su sitio. */
export async function aplicarRestauracion(): Promise<string | null> {
  const pedida = leer(MARCA);
  if (!pedida) return null;
  const nombre = sinPrefijo(pedida)!;
  const datos = path.resolve(carpetaDatos());
  const dir = carpetaCopias();
  // Fase 5.5: la copia puede estar en el otro disco; si está desenchufado, la restauración falla y los datos no se tocan.
  const origen = path.join(pedida.startsWith(EXTERNA) ? (leer(DESTINO) ?? path.join(dir, ".sin-destino")) : dir, nombre);
  const entrante = path.join(dir, `.entrante-${sello()}`);
  const antes = path.join(dir, `antes-de-restaurar-${sello()}`);
  const apartados: string[] = [];
  const puestos: string[] = [];
  fs.rmSync(path.join(dir, MARCA), { force: true }); // un fallo no se repite en cada arranque
  fs.rmSync(path.join(dir, FALLO), { force: true });
  try {
    if (!NOMBRE.test(nombre) || !baseSana(path.join(origen, "maestria.db"))) throw new Error("la copia no vale");
    exigirEspacio(dir, origen, lista(origen));
    await copiar(origen, entrante); // lo lento, sin tocar todavía lo actual
    fs.mkdirSync(antes);
    for (const n of lista(datos)) {
      fs.renameSync(path.join(datos, n), path.join(antes, n));
      apartados.push(n);
    }
    for (const n of lista(entrante)) {
      fs.renameSync(path.join(entrante, n), path.join(datos, n));
      puestos.push(n);
    }
    return nombre;
  } catch (e) {
    for (const n of puestos) fs.renameSync(path.join(datos, n), path.join(entrante, n));
    for (const n of apartados) fs.renameSync(path.join(antes, n), path.join(datos, n));
    if (fs.existsSync(antes)) fs.rmdirSync(antes);
    fs.writeFileSync(path.join(dir, FALLO), nombre);
    console.error("[mclips] No se pudo restaurar la copia; los datos siguen como estaban:", e);
    return null;
  } finally {
    fs.rmSync(entrante, { recursive: true, force: true });
  }
}
