"use client";
// Detalle de un carrusel (C5; diseño 2026-12-14 carruseles §5, regla 56; D.7, maqueta nueva): arriba las imágenes, con los
// pasos y lo que toca en cada fase (generar con vista previa y cupo → confirmar → seguir el trabajo, corregir, elegir, cerrar);
// debajo, plegados, los textos (ficha por casillas), la descripción y descargar o borrar.
// Todo trabajo se sigue con SeguirTrabajo y, al terminar, el carrusel se vuelve a leer (GET /api/carruseles/:id).
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Download, ExternalLink, FileText, Lock, MessageCircle, RotateCcw, Send, Sparkles, Trash2, TriangleAlert, type LucideIcon } from "lucide-react";
import type { CarruselPublico } from "@/contratos/tipos";
import { llamar } from "@/lib/llamar";
import type { TrabajoVisto } from "@/lib/seguir-trabajo";
import {
  accionesFase,
  claseFase,
  claveFase,
  errorDeFin,
  mensajeErrorCarrusel,
  pasosCarrusel,
  textoFalta,
  trabajoVivo,
} from "@/lib/carruseles-ui";
import { AvisoFallo, type Fallo } from "./Estados";
import { CajaGasto, useDosPasos, type ErrorCarrusel } from "./KConfirmarGasto";
import { KDescripcionCarrusel } from "./KDescripcionCarrusel";
import { KFichaCarrusel } from "./KFichaCarrusel";
import { ANCLA_MARCA_CARRUSEL, useMarcaCarrusel } from "./KMarcaCarrusel";
import { KSlidesCarrusel } from "./KSlidesCarrusel";
import { KVisorImagen } from "./KVisorImagen";
import { Esqueleto } from "./Logs";
import { Pantalla } from "./Pantalla";
import { SeguirTrabajo } from "./SeguirTrabajo";
import { useIdioma } from "./Idioma";

type Aviso = { ok: boolean; texto: string };

export function KCarrusel({ id }: { id: string }) {
  const { t } = useIdioma();
  const [c, setC] = useState<CarruselPublico | null>(null);
  const [fallo, setFallo] = useState<Fallo | "no_encontrado" | null>(null);
  const cargar = useCallback(async () => {
    const r = await llamar<{ carrusel: CarruselPublico }>(`/api/carruseles/${encodeURIComponent(id)}`);
    if (r.error) return setFallo(r.estado === 401 ? "sin_sesion" : r.estado === 404 ? "no_encontrado" : "red");
    setFallo(null);
    setC(r.datos.carrusel);
  }, [id]);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  // El detalle pinta su propia cabecera, con el título del carrusel: <Pantalla> solo admite textos fijos.
  if (c && !fallo) return <DetalleCarrusel carrusel={c} poner={setC} recargar={cargar} />;
  return (
    <Pantalla titulo="car.titulo" acciones={<Link href="/carruseles" className="btn btn-borde" data-car-volver>{t("d7.piezas.car_todos")}</Link>}>
      {fallo === "no_encontrado" ? (
        <p role="alert" className="aviso-caja">{t("car.no_encontrado")}</p>
      ) : fallo ? (
        <AvisoFallo tipo={fallo} reintentar={() => void cargar()} />
      ) : (
        <Esqueleto filas={4} alto="h-24" />
      )}
    </Pantalla>
  );
}

/** Un desplegable de la pantalla; `inicio`: abierto al llegar, y se abre si pasa a serlo (avisos nuevos de la ficha). Lo de dentro sigue montado al cerrarlo. */
function Mas({ Icono, titulo, inicio = false, children }: { Icono: LucideIcon; titulo: string; inicio?: boolean; children: React.ReactNode }) {
  const [abierto, setAbierto] = useState(inicio);
  useEffect(() => {
    if (inicio) setAbierto(true);
  }, [inicio]);
  return (
    <details className="mas" open={abierto} onToggle={(e) => setAbierto(e.currentTarget.open)}>
      <summary><Icono aria-hidden="true" /><span>{titulo}</span><ChevronDown aria-hidden="true" /></summary>
      <div>{children}</div>
    </details>
  );
}

export function DetalleCarrusel({ carrusel: c, poner, recargar }: { carrusel: CarruselPublico; poner: (c: CarruselPublico) => void; recargar: () => Promise<void> }) {
  const { t, idioma } = useIdioma();
  const router = useRouter();
  const marca = useMarcaCarrusel();
  // Trabajo lanzado desde esta pantalla (aún sin reflejo en c.trabajo) o el que trae el carrusel si sigue vivo.
  const [lanzado, setLanzado] = useState<string | null>(null);
  const [falloFin, setFalloFin] = useState<{ id: string; texto: string } | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [fichaSucia, setFichaSucia] = useState(false);
  const [visor, setVisor] = useState<{ src: string; titulo: string } | null>(null);
  const [borrar, setBorrar] = useState<"pregunta" | "borrando" | null>(null);

  const seguido = lanzado ?? (trabajoVivo(c) ? c.trabajo!.id : null);
  const vista: CarruselPublico = lanzado ? { ...c, trabajo: { id: lanzado, estado: "en_cola", paso: null, error: null } } : c;
  const acciones = accionesFase(vista);
  const marcaLista = marca.estado ? marca.estado.completa : true;

  function trabajo(idTrabajo: string) {
    setAviso(null);
    setFalloFin(null);
    setLanzado(idTrabajo);
  }

  async function terminado(fin: TrabajoVisto) {
    setLanzado(null);
    if (fin.estado === "fallido") {
      const e = errorDeFin(fin.resultado);
      setFalloFin({ id: fin.id, texto: mensajeErrorCarrusel(e, idioma) });
    }
    await recargar();
  }

  /** Errores al lanzar algo: los del carrusel entero (ocupado, marca, ficha) con su arreglo; los demás, tal cual. */
  function alError(e: ErrorCarrusel, texto: string) {
    if (e.codigo === "carrusel_ocupado" && e.trabajo_id) {
      setLanzado(e.trabajo_id);
      return setAviso({ ok: true, texto: t("car.ocupado_sigue") });
    }
    if (e.codigo === "marca_incompleta") {
      void marca.cargar();
      if (e.falta?.length) return setAviso({ ok: false, texto: t("car.marca_incompleta", { falta: textoFalta(e.falta, idioma) }) });
    }
    if (e.codigo === "ficha_con_fallos" && e.avisos_ficha) poner({ ...c, avisos_ficha: e.avisos_ficha });
    setAviso({ ok: false, texto });
  }

  const generar = useDosPasos<{ trabajo_id: string }>(`/api/carruseles/${encodeURIComponent(c.id)}/generar`, (r) => trabajo(r.trabajo_id), alError);
  const rehacer = useDosPasos<{ trabajo_id: string }>(`/api/carruseles/${encodeURIComponent(c.id)}/ficha-ia`, (r) => trabajo(r.trabajo_id), alError);
  // Cerrar no gasta pero no tiene vuelta atrás: también con vista previa y confirmación (dueño 20-dic).
  const cerrar = useDosPasos<{ trabajo_id: string }>(`/api/carruseles/${encodeURIComponent(c.id)}/cerrar`, (r) => trabajo(r.trabajo_id), alError);

  async function borrarlo() {
    setBorrar("borrando");
    const r = await llamar<{ ok: true }>(`/api/carruseles/${encodeURIComponent(c.id)}`, { metodo: "DELETE" });
    if (r.error && r.estado !== 404) {
      setBorrar(null);
      return setAviso({ ok: false, texto: mensajeErrorCarrusel(r.error, idioma) });
    }
    router.push("/carruseles");
  }

  // Error del último trabajo: el que acabamos de seguir o el que guarda el carrusel.
  const errorTrabajo =
    falloFin?.texto ??
    (!seguido && c.trabajo?.estado === "fallido" ? mensajeErrorCarrusel(c.trabajo.error ?? null, idioma) : null);
  const titulo = c.titulo.trim() || t("car.sin_titulo");
  const ampliar = (src: string, tituloImg: string) => setVisor({ src, titulo: tituloImg });

  return (
    <section className="flex flex-col gap-4" aria-labelledby="titulo-pantalla" data-car-detalle={c.id}>
      <header className="tit">
        <div>
          <h1 id="titulo-pantalla">{titulo}</h1>
          <p className="fila !mt-3 !gap-1.5">
            <span className={`chip ${claseFase(c.fase)}`} data-car-fase={c.fase}>{t(claveFase(c.fase))}</span>
            <span className="chip gris">{t(c.origen === "instagram" ? "car.origen_instagram" : "car.origen_guion")}</span>
            <span className="chip gris">{t("car.slides_n", { n: c.slides })}</span>
            {c.enlace_origen && (
              <a href={c.enlace_origen} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--enfasis)] underline-offset-2 hover:underline">
                <ExternalLink className="i14" aria-hidden="true" />
                {t("car.ver_original")}
              </a>
            )}
          </p>
        </div>
        <div className="fila">
          <Link href="/carruseles" className="btn btn-borde" data-car-volver>{t("d7.piezas.car_todos")}</Link>
          {acciones.publicar && (
            <Link className="btn btn-primario" href={`/publicar?carrusel=${encodeURIComponent(c.id)}`} data-car-publicar>
              <Send aria-hidden="true" />
              {t("car.publicar")}
            </Link>
          )}
        </div>
      </header>

      {marca.estado && !marca.estado.completa && c.fase !== "cerrado" && (
        <div role="status" className="aviso-caja flex flex-wrap items-center gap-3" data-car-aviso-marca>
          <TriangleAlert className="i14 flex-none" aria-hidden="true" />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{t("car.marca_incompleta", { falta: textoFalta(marca.estado.falta, idioma) })}</span>
          <Link href={`/carruseles#${ANCLA_MARCA_CARRUSEL}`} className="btn btn-borde btn-peq text-[var(--texto)] enabled:hover:text-[var(--enfasis)]">{t("car.ir_marca")}</Link>
        </div>
      )}
      {seguido && (
        <div className="caja flex flex-col gap-2" data-car-trabajo={seguido}>
          <span className="font-medium">{t("car.trabajo_en_marcha")}</span>
          <SeguirTrabajo key={seguido} id={seguido} alTerminar={(fin) => void terminado(fin)} />
        </div>
      )}
      {errorTrabajo && <p role="alert" className="aviso-caja [overflow-wrap:anywhere]" data-car-error-trabajo>{t("car.trabajo_fallo", { error: errorTrabajo })}</p>}
      {aviso && <p role={aviso.ok ? "status" : "alert"} className={`aviso-caja [overflow-wrap:anywhere] ${aviso.ok ? "info" : ""}`}>{aviso.texto}</p>}

      <ol className="pasos-fila" aria-label={t("car.pasos")}>
        {pasosCarrusel(c).map((p, i) => (
          <li key={p.clave} className={p.estado === "hecho" ? "hecho" : undefined} aria-current={p.estado === "va" ? "step" : undefined}>
            <span aria-hidden="true">{p.estado === "hecho" ? <Check className="i14" /> : i + 1}</span>
            <span>{t(p.clave)}</span>
          </li>
        ))}
      </ol>

      {acciones.rehacerFicha && !rehacer.previa && (
        <div className="flex flex-col gap-1.5">
          <p className="s">{t("car.rehacer_ficha_ayuda")}</p>
          <button
            type="button"
            className="btn btn-borde self-start"
            data-car-rehacer-ficha
            disabled={rehacer.preparando || fichaSucia}
            onClick={() => {
              setAviso(null);
              void rehacer.pedir({});
            }}
          >
            <RotateCcw aria-hidden="true" />
            {rehacer.preparando ? t("car.preparando") : t("car.rehacer_ficha")}
          </button>
          {/* F7-42: rehacerla trae una ficha nueva; con cambios sin guardar, al guardar se pisaría. */}
          {fichaSucia && <p className="s">{t("car.guardar_antes_rehacer")}</p>}
        </div>
      )}
      {rehacer.previa && <CajaGasto previa={rehacer.previa} enviando={rehacer.enviando} alConfirmar={() => void rehacer.confirmar()} alCancelar={rehacer.cancelar} />}

      {acciones.generar && !generar.previa && (
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            className={`btn self-start ${c.imagenes.length > 0 ? "btn-borde" : "btn-primario"}`}
            data-car-generar
            disabled={generar.preparando || fichaSucia || !marcaLista}
            onClick={() => {
              setAviso(null);
              void generar.pedir({});
            }}
          >
            <Sparkles aria-hidden="true" />
            {generar.preparando ? t("car.preparando") : c.imagenes.length > 0 ? t("car.regenerar") : t("car.generar")}
          </button>
          {fichaSucia && <p className="s">{t("car.guardar_antes")}</p>}
        </div>
      )}
      {generar.previa && <CajaGasto previa={generar.previa} enviando={generar.enviando} alConfirmar={() => void generar.confirmar()} alCancelar={generar.cancelar} />}

      <KSlidesCarrusel carrusel={c} acciones={acciones} marcaLista={marcaLista} alTrabajo={trabajo} alError={alError} alAmpliar={ampliar} />

      {acciones.cerrar && (
        <section className="caja flex flex-col items-start gap-3" aria-labelledby="car-cierre-titulo" data-car-cierre>
          <h2 id="car-cierre-titulo">{t("car.paso.cerrar")}</h2>
          <p className="s">{t("car.cerrar_ayuda")}</p>
          {cerrar.previa ? (
            <CajaGasto previa={cerrar.previa} enviando={cerrar.enviando} etiqueta={t("car.cerrar")} alConfirmar={() => void cerrar.confirmar()} alCancelar={cerrar.cancelar} />
          ) : (
            <button
              type="button"
              className="btn btn-primario"
              data-car-cerrar
              disabled={cerrar.preparando || fichaSucia}
              onClick={() => {
                setAviso(null);
                void cerrar.pedir({});
              }}
            >
              <Lock aria-hidden="true" />
              {cerrar.preparando ? t("car.preparando") : t("car.cerrar")}
            </button>
          )}
        </section>
      )}

      <div className="pila j mt-3">
        {/* Sin imágenes aún, o con avisos de la comprobación, los textos son lo que toca: abiertos. */}
        <Mas Icono={FileText} titulo={t("d7.piezas.car_textos")} inicio={c.imagenes.length === 0 || c.avisos_ficha.length > 0}>
          <KFichaCarrusel carrusel={c} editable={acciones.editar} alGuardar={poner} alSucia={setFichaSucia} alAmpliar={ampliar} />
        </Mas>
        {(acciones.descripcion || c.descripcion || c.variaciones.length > 0) && (
          <Mas Icono={MessageCircle} titulo={t("d7.piezas.car_descripcion")}>
            <KDescripcionCarrusel carrusel={c} activo={acciones.descripcion} alTrabajo={trabajo} alError={alError} />
          </Mas>
        )}
        <Mas Icono={Download} titulo={t(acciones.zip ? "d7.piezas.car_descargar_borrar" : "d7.piezas.car_borrar")}>
          {borrar === null ? (
            <div className="fila">
              {acciones.zip && (
                <a className="btn btn-borde" href={`/api/carruseles/${encodeURIComponent(c.id)}/zip`} download data-car-zip>
                  <Download aria-hidden="true" />
                  {t("car.zip")}
                </a>
              )}
              <button type="button" className="btn btn-peligro" data-car-borrar disabled={!!seguido} onClick={() => setBorrar("pregunta")}>
                <Trash2 aria-hidden="true" />
                {t("d7.piezas.car_borrar")}
              </button>
            </div>
          ) : (
            <div role="group" aria-label={t("car.borrar")} className="aviso-caja flex flex-col gap-2">
              <span className="[overflow-wrap:anywhere]">{t("car.borrar_pregunta", { titulo })}</span>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-peligro" data-car-borrar-si disabled={borrar === "borrando"} onClick={() => void borrarlo()}>
                  {borrar === "borrando" ? t("car.borrando") : t("car.borrar_si")}
                </button>
                <button type="button" className="btn btn-borde text-[var(--texto)]" disabled={borrar === "borrando"} onClick={() => setBorrar(null)}>
                  {t("car.borrar_no")}
                </button>
              </div>
            </div>
          )}
        </Mas>
      </div>

      {visor && <KVisorImagen src={visor.src} titulo={visor.titulo} alCerrar={() => setVisor(null)} />}
    </section>
  );
}
