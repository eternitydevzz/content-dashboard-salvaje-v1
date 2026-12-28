"use client";
// Pantalla Estilos (front fácil, Fase 5; D.7, maqueta nueva). Primero «¿qué estilos tengo?»: la galería, cada tarjeta con la foto
// del gancho del reel original o, sin él, la de su vídeo de prueba (GET /api/estilos/:id/poster?gancho=1). «Copiar el de un reel»
// cambia la pantalla por EEstiloEnlace en 3 pasos (sigue montado al volver, para no perder un análisis en marcha; con ?clip=, desde
// Editar, se abre directamente). Al tocar un estilo se abre su panel (EDetalleEstilo). Subir archivos de estilo (EAnadirEstilo) y, en
// modo central, carpetas, publicar y motores (EEstilosCarpetas, F7/C5) van en «Opciones avanzadas», al final.
// T10: /estilos?estilo=<id> (Competencia → «Usarlo en mis vídeos») abre la ficha de ese estilo.
import { useCallback, useEffect, useRef, useState } from "react";
import { llamar } from "@/lib/llamar";
import { agruparEstilos, lineaValidacion, type EstiloLista } from "@/lib/edicion-ui";
import { palabraEstado } from "@/lib/estilos-pantalla";
import { AvisoFallo, Vacio, type Fallo } from "./Estados";
import { VMarco } from "./VTarjetaVideo";
import { EAnadirEstilo } from "./EAnadirEstilo";
import { EEstilosCarpetas } from "./EEstilosCarpetas";
import { EFichaEstilo } from "./EFichaEstilo";
import { EEstiloEnlace } from "./EEstiloEnlace";
import { EDetalleEstilo } from "./EDetalleEstilo";
import { Pantalla } from "./Pantalla";
import { useIdioma } from "./Idioma";
import { ChevronDown, Folder, Palette, Plus } from "lucide-react";

export { sinMuestra } from "./EDetalleEstilo";

/** La foto de su vídeo de prueba encima del dibujo del estilo (regla 50) y, al pasar el ratón, el vídeo (VMarco, como en
 *  Editar). Solo se pide si la API dice `tiene_poster` (sin 404): si no, o mientras carga, se ve el dibujo, nunca un hueco. */
function FotoEstilo({ e, vivo, marcado }: { e: EstiloLista; vivo: boolean; marcado: boolean }) {
  const { t } = useIdioma();
  const estado = palabraEstado(e.estado);
  const id = encodeURIComponent(e.id);
  return (
    <span aria-hidden="true" className={`clip [&>.v2-marco]:absolute [&>.v2-marco]:inset-0 [&>.v2-marco]:bg-transparent ${marcado ? "outline-3 outline-offset-3 outline-[var(--enfasis)]" : ""}`}>
      <EFichaEstilo apariencia={e.apariencia} soloMovil className="!absolute !inset-0 !mb-0 !aspect-auto !h-full !max-h-none !rounded-none !border-0" />
      {e.tiene_poster && <VMarco poster={`/api/estilos/${id}/poster?gancho=1`} video={e.tiene_video ? `/api/estilos/${id}/video` : null} vivo={vivo} play={!!e.tiene_video} />}
      {estado.clase !== "ok" && <span className="ar"><span className={`chip ${estado.clase}`}>{t(estado.clave)}</span></span>}
    </span>
  );
}

export function EEstilos() {
  const { t, idioma } = useIdioma();
  // Lista propia (no useCarga): al volver a leerla tras una prueba no se vacía la pantalla.
  const [lista, setLista] = useState<EstiloLista[] | null>(null);
  const [falloLista, setFalloLista] = useState<Fallo | null>(null);
  const [pistas, setPistas] = useState<{ id: string; nombre: string; bpm?: number | null }[]>([]);
  const cargar = useCallback(async () => {
    const r = await llamar<{ estilos: EstiloLista[] }>("/api/estilos");
    if (r.error) return setFalloLista(r.estado === 401 ? "sin_sesion" : "red");
    setFalloLista(null);
    setLista(r.datos.estilos);
    // Las pistas de Mi marca → Música, para el selector de música de cada estilo (sin ellas, solo «Sin música»).
    const p = await llamar<{ pistas: { id: string; nombre: string; bpm?: number | null }[] }>("/api/marca/musica");
    if (!p.error && Array.isArray(p.datos.pistas)) setPistas(p.datos.pistas);
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const [abierto, setAbierto] = useState<string | null>(null);
  const [marcado, setMarcado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [vivo, setVivo] = useState<string | null>(null);
  const [copiando, setCopiando] = useState(false);
  useEffect(() => {
    const url = new URLSearchParams(window.location.search);
    if (url.has("clip") && !url.has("estilo")) setCopiando(true);
  }, []);
  useEffect(() => {
    if (copiando) document.getElementById("enlace-url")?.focus();
  }, [copiando]);
  const urlVista = useRef(false);
  useEffect(() => {
    if (urlVista.current || !lista) return;
    urlVista.current = true;
    // Un id que no está en la lista (desconocido o de otra marca) deja la lista normal.
    const id = new URLSearchParams(window.location.search).get("estilo");
    if (id && lista.some((e) => e.id === id)) setAbierto(id);
  }, [lista]);

  const detalle = abierto ? lista?.find((e) => e.id === abierto) : undefined;

  return (
    <Pantalla
      titulo={copiando ? "est3.accion_titulo" : "e.est_titulo"}
      texto={t(copiando ? "est3.accion_sub" : "d7.piezas.est_sub")}
      acciones={
        copiando ? (
          <button type="button" className="btn btn-borde" onClick={() => setCopiando(false)}>{t("d7.piezas.est_volver")}</button>
        ) : (
          <button type="button" className="btn btn-primario" data-copiar-reel onClick={() => setCopiando(true)}><Plus aria-hidden="true" />{t("d7.piezas.est_copiar")}</button>
        )
      }
    >
      <div hidden={!copiando}>
        <EEstiloEnlace
          lista={lista}
          alCambiar={() => void cargar()}
          alGuardar={(id, nombre) => {
            setMarcado(id);
            setAviso(t("est3.guardado", { nombre }));
            setCopiando(false);
          }}
        />
      </div>

      <div hidden={copiando} className="pila l">
        <section className="flex min-w-0 flex-col gap-6" aria-label={t("e.est_lista")}>
          {aviso && <p role="status" className="aviso-caja info [overflow-wrap:anywhere]">{aviso}</p>}
          {falloLista ? (
            <AvisoFallo tipo={falloLista} reintentar={() => void cargar()} />
          ) : lista === null ? (
            // C5: la carga se dice con texto visible; en móvil, una sola tarjeta de espera (no tres vacías apiladas).
            <div role="status" className="flex flex-col gap-3">
              <p className="sub">{t("v2.c5.cargando")}</p>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] items-start gap-x-4 gap-y-[18px]">
                <div aria-hidden="true" className="esqueleto h-64" />
                <div aria-hidden="true" className="esqueleto hidden h-64 sm:block" />
                <div aria-hidden="true" className="esqueleto hidden h-64 sm:block" />
              </div>
            </div>
          ) : lista.length === 0 ? (
            <div data-estilos-vacio className="contents">
              {/* El botón lleva al paso 1 de «Copiar el estilo de un reel», con el foco en el enlace. */}
              <Vacio className="caja" icono={<Palette aria-hidden="true" />} texto={t("d7.piezas.est_vacio")} boton={t("s2.vacio_boton")} onClick={() => setCopiando(true)} />
            </div>
          ) : (
            // F2-21: «Hablando a cámara» primero, luego los propios y al final «Escena con frase».
            agruparEstilos(lista).map((g) => (
            <div key={g.grupo} className="flex min-w-0 flex-col gap-3" data-grupo-estilos={g.grupo}>
            <div>
              <h2>{t(`est.grupo_${g.grupo}`)} <span className="xs font-normal">{g.estilos.length}</span></h2>
              <p className="xs mt-1">{t(`est.grupo_${g.grupo}_sub`)}</p>
            </div>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] items-start gap-x-4 gap-y-[18px]">
              {g.estilos.map((e) => {
                const linea = lineaValidacion(e.estado, e.validado_en, idioma);
                return (
                  <li key={e.id}>
                    <button type="button" className="tarj" data-estilo-tarjeta={e.id} aria-haspopup="dialog" aria-current={marcado === e.id || abierto === e.id ? "true" : undefined} onClick={() => setAbierto(e.id)}
                      onPointerEnter={(x) => x.pointerType === "mouse" && setVivo(e.id)}
                      onPointerLeave={() => setVivo((v) => (v === e.id ? null : v))}
                    >
                      <FotoEstilo e={e} vivo={vivo === e.id} marcado={marcado === e.id || abierto === e.id} />
                      <span className="pie">
                        <b>{e.nombre}</b>
                        <span className="sr-only">{t(palabraEstado(e.estado).clave)}</span>
                        <span className="xs">{t(linea.clave, { fecha: linea.fecha })}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            </div>
            ))
          )}
        </section>

        <details className="mas" data-mas-opciones>
          <summary><Folder aria-hidden="true" /><span>{t("d7.piezas.avanzadas")}</span><ChevronDown aria-hidden="true" /></summary>
          <div className="pila l">
            <EAnadirEstilo alCambiar={() => void cargar()} />
            {/* F7 (v2): carpetas, publicar y bajar estilos del central. En modo local no pinta nada. */}
            <EEstilosCarpetas />
          </div>
        </details>
      </div>

      {detalle && (
        <EDetalleEstilo
          key={detalle.id}
          estilo={detalle}
          pistas={pistas}
          alCerrar={() => setAbierto(null)}
          alCambiar={() => void cargar()}
          alBorrar={(nombre) => {
            setAbierto(null);
            setAviso(t("est8.borrado", { nombre }));
            void cargar();
          }}
        />
      )}
    </Pantalla>
  );
}
