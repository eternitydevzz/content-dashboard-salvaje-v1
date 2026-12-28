"use client";
// Pantalla Competencia (diseño 2026-12-18 §1; D.7, docs/maqueta-nueva.html `competencia`): tres pestañas, los vídeos (lo más
// viral → ficha del reel), las cuentas que sigues y «Tú y ellos» (TuVsEllos, Ganchos y los KPI). Cada pieza hace su trabajo; aquí solo se montan.
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AtSign, Film, Plus, TrendingUp } from "lucide-react";
import type { VideoCompetencia } from "@/lib/competencia";
import { PAGINAS_POR_BUSQUEDA, superaMedia } from "@/lib/pantallas-b";
import { numero as numeroComun } from "@/lib/formato-graficos";
import { Pantalla } from "./Pantalla";
import { AvisoFallo } from "./Estados";
import { Esqueleto } from "./Logs";
import { useCarga } from "./useCarga";
import { useIdioma } from "./Idioma";
import { TuVsEllos } from "./BTuVsEllos";
import { Ganchos } from "./BGanchos";
import { CCuentas } from "./CCuentas";
import { CGaleria } from "./CGaleria";
import { CFichaReel } from "./CFichaReel";

interface Cuenta { id: string; usuario: string }

const PESTANAS = ["videos", "cuentas", "tu"] as const;

export function BCompetencia() {
  const { t, idioma } = useIdioma();
  const cuentas = useCarga<{ competencia: Cuenta[] }>("/api/competencia");
  const videos = useCarga<{ videos: VideoCompetencia[] }>("/api/videos-competencia");
  const [abierto, setAbierto] = useState<string | null>(null);
  // Abierta desde una sugerencia de «Tú contra ellos»: la ficha empieza el guion sola.
  const [conGuion, setConGuion] = useState(false);
  const abrir = (id: string, guion = false) => { setConGuion(guion); setAbierto(id); };

  // Formato común (lib/formato-graficos): miles también en 4 cifras («9.477»).
  const numero = (n: number) => numeroComun(n, idioma);
  const listaCuentas = cuentas.carga.cargando || cuentas.carga.fallo ? null : cuentas.carga.datos.competencia;
  const listaVideos = videos.carga.cargando || videos.carga.fallo ? null : videos.carga.datos.videos;
  const ficha = listaVideos?.find((v) => v.id === abierto);
  // refrescar, no recargar: sin pasar por «cargando», la ficha abierta y «Tú contra ellos» no se desmontan (§1.4).
  const recargar = () => { cuentas.refrescar(); videos.refrescar(); };

  // Sin tocar nada: los vídeos; si aún no sigues a nadie, las cuentas (ahí se añade la primera).
  const [pestana, setPestana] = useState<(typeof PESTANAS)[number] | null>(null);
  const vista = pestana ?? (listaCuentas?.length === 0 ? "cuentas" : "videos");
  const panelCuentas = useRef<HTMLDivElement>(null);
  /** Enseña ya la pestaña de cuentas: lo que se enfoca después tiene que estar a la vista. */
  const verCuentas = () => flushSync(() => setPestana("cuentas"));
  /** «Añadir cuenta» abre el formulario de CCuentas (si no lo está) y lleva el foco a su campo. */
  function anadirCuenta() {
    verCuentas();
    flushSync(() => panelCuentas.current?.querySelector<HTMLElement>("button.vigilada.anadir")?.click());
    panelCuentas.current?.querySelector<HTMLElement>("form input")?.focus();
  }

  return (
    <Pantalla
      titulo="d7.publicar.comp_titulo"
      texto={t("d7.publicar.comp_sub")}
      acciones={<button type="button" className="btn btn-primario" onClick={anadirCuenta}><Plus aria-hidden="true" />{t("d7.publicar.comp_anadir")}</button>}
    >
      <div className="tabs" role="group" aria-label={t("d7.publicar.comp_pestanas")}>
        {PESTANAS.map((p) => <button key={p} type="button" aria-pressed={p === vista} onClick={() => setPestana(p)}>{t(`d7.publicar.comp_${p}`)}</button>)}
      </div>

      {/* Las tres siguen montadas al cambiar: una búsqueda en marcha o un formulario a medias no se pierden. */}
      <div hidden={vista !== "videos"}>
        {!videos.carga.cargando && videos.carga.fallo ? (
          <AvisoFallo tipo={videos.carga.fallo} reintentar={videos.recargar} />
        ) : (
          <CGaleria videos={listaVideos} alAbrir={(id) => abrir(id)} alIrABuscar={verCuentas} />
        )}
      </div>
      <div hidden={vista !== "cuentas"} ref={panelCuentas}>
        <CCuentas alCambiar={recargar} />
        <p className="ay">{t("d7.publicar.comp_creditos")}</p>
      </div>
      <div hidden={vista !== "tu"}>
        {listaCuentas && listaVideos && listaCuentas.length > 0 ? (
          <section className="flex flex-col gap-4" aria-labelledby="comp-tu-vs-ellos">
            <h2 id="comp-tu-vs-ellos" className="sr-only">{t("b.comp2.tu_vs_ellos")}</h2>
            <TuVsEllos videos={listaVideos} cuentas={listaCuentas} alHacerGuion={(id) => { if (listaVideos.some((v) => v.id === id)) abrir(id, true); }} />
            <Ganchos alCambiar={videos.refrescar} />
            {/* KPI contados de lo que ya se ha leído (nunca cifras inventadas). */}
            <div className="rejilla g3">
              <Kpi icono={<AtSign />} rotulo={t("f3.comp.kpi_cuentas")} valor={numero(listaCuentas.length)} />
              <Kpi icono={<Film />} rotulo={t("f3.comp.kpi_videos")} valor={numero(listaVideos.length)} ayuda={t("b.comp2.busqueda_ayuda", { paginas: PAGINAS_POR_BUSQUEDA })} />
              <Kpi icono={<TrendingUp />} rotulo={t("f3.comp.kpi_supera")} valor={numero(listaVideos.filter((v) => superaMedia(v.veces_sobre_media)).length)} />
            </div>
          </section>
        ) : cuentas.carga.cargando || videos.carga.cargando ? (
          <Esqueleto filas={3} />
        ) : cuentas.carga.fallo || videos.carga.fallo ? (
          <AvisoFallo tipo={(cuentas.carga.fallo || videos.carga.fallo)!} reintentar={() => { cuentas.recargar(); videos.recargar(); }} />
        ) : (
          <p className="vacio">{t("tve.vacio")}</p>
        )}
      </div>
      {/* Al cerrar se recarga: la ficha puede haber clonado la edición («Edición clonada» en la tarjeta). */}
      {ficha && <CFichaReel key={ficha.id} video={ficha} empezarGuion={conGuion} alCerrar={() => { setConGuion(false); setAbierto(null); videos.refrescar(); }} />}
    </Pantalla>
  );
}

function Kpi({ icono, rotulo, valor, ayuda }: { icono: React.ReactNode; rotulo: string; valor: string; ayuda?: string }) {
  return (
    <div className="vidrio tarjeta kpi">
      <div className="rotulo"><span className="ico">{icono}</span>{rotulo}</div>
      <b>{valor}</b>
      {ayuda && <p className="sub mt-1 text-[12px]">{ayuda}</p>}
    </div>
  );
}
