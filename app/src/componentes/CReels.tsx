"use client";
// «Mis reels», la otra pestaña de Métricas (diseño 2026-12-14-pantalla-reels; D.7, docs/maqueta-nueva.html `reels`): KPI, dispersión vistas ×
// engagement, mapa de calor de cuándo publicas y rejilla de tarjetas con ×N vs tu media. Un null nunca se pinta como 0.
import { useMemo, useState } from "react";
import Link from "next/link";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import { ChartColumn, ChevronDown, Eye, Film, Heart, Medal, Send, TrendingUp } from "lucide-react";
import { useIdioma } from "./Idioma";
import { useCarga } from "./useCarga";
import { AvisoFallo } from "./Estados";
import { PosterReel } from "./PosterReel";
import { Kpi, PestanasMetricas } from "./CMetricas";
import { Pantalla } from "./Pantalla";
import { textoVsMedia } from "./CGraficosMetricas";
import { formatoMetrica } from "@/lib/publicar-ui";
import { conVsMedia, cuantosTriplican, filtrarOrdenar, mapaCalor, resumenReels, topReels, type FiltroTipo, type OrdenReels, type ReelCalculado, type ReelLista } from "@/lib/reels-calculos";
import type { ClaveTexto } from "@/i18n/textos";
import { miniSeries } from "@/lib/metricas-mas";
import type { LecturaGrafico } from "@/lib/metricas-graficos";
import { compacto, conteoCompacto, EJE, localDe, numero, porcentaje } from "@/lib/formato-graficos";

const FILTROS: FiltroTipo[] = ["todos", "trial", "normal"];
const ORDENES: OrdenReels[] = ["vistas", "recientes", "engagement", "vs_media", "tiron"];

/** Color de la insignia ×N: verde desde ×1,5, rojo hasta ×0,67, neutra en medio o sin dato. */
export function claseVsMedia(vs: number | null): "ok" | "mal" | "gris" {
  if (vs === null) return "gris";
  if (vs >= 1.5) return "ok";
  if (vs <= 0.67) return "mal";
  return "gris";
}

function Dispersion({ reels }: { reels: ReelCalculado[] }) {
  const { t, idioma } = useIdioma();
  const puntos = reels.filter((x): x is ReelCalculado & { vistas: number; engagement: number } => x.vistas !== null && x.engagement !== null);
  const mediaV = puntos.length ? puntos.reduce((s, x) => s + x.vistas, 0) / puntos.length : 0;
  const mediaE = puntos.length ? puntos.reduce((s, x) => s + x.engagement, 0) / puntos.length : 0;
  return (
    <div className="caja" role="region" aria-labelledby="titulo-rl-disp">
      <h2 id="titulo-rl-disp">{t("d7.publicar.rl_disp")}</h2>
      <p className="xs">{t("d7.publicar.rl_disp_sub")}</p>
      {puntos.length < 2 ? (
        <p className="vacio !py-8">{t("rl.disp_pocos")}</p>
      ) : (
        <div className="mt-4 h-[260px]" role="img" aria-label={t("rl.disp_aria", { n: puntos.length, media: numero(Math.round(mediaV), idioma) ?? "—" })}>
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--borde)" />
              <XAxis type="number" dataKey="vistas" name={t("c.met_col_vistas")} tickFormatter={(n: number) => compacto(n, idioma)} axisLine={false} tickLine={false} tick={EJE} />
              <YAxis type="number" dataKey="engagement" tickFormatter={(n: number) => porcentaje(n, idioma)} axisLine={false} tickLine={false} tick={EJE} width={48} />
              <ReferenceLine x={mediaV} stroke="var(--borde-fuerte)" strokeDasharray="4 4" />
              <ReferenceLine y={mediaE} stroke="var(--borde-fuerte)" strokeDasharray="4 4" />
              <Tooltip
                cursor={{ strokeDasharray: "3 3", stroke: "var(--borde-fuerte)" }}
                content={({ active, payload }) => {
                  const x = active ? (payload?.[0]?.payload as ReelCalculado | undefined) : undefined;
                  if (!x) return null;
                  return (
                    <div className="vidrio max-w-[240px] rounded-xl border border-[var(--borde)] px-3 py-2 text-[12px]">
                      <p className="font-semibold [overflow-wrap:anywhere]">{x.gancho ?? t("rl.sin_gancho")}</p>
                      <p>{numero(x.vistas, idioma)} {t("rl.vistas")}{x.vsMedia !== null && ` · ${textoVsMedia(x.vsMedia, idioma)}`}</p>
                      {x.engagement !== null && <p>{t("f5.graf_engagement")}: {porcentaje(x.engagement, idioma)}</p>}
                    </div>
                  );
                }}
              />
              <Scatter data={puntos} fill="var(--primario)" fillOpacity={0.75} />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

function MapaCalor({ reels }: { reels: ReelCalculado[] }) {
  const { t, idioma } = useIdioma();
  const mapa = mapaCalor(reels);
  const max = Math.max(0, ...mapa.flat().map((c) => c.vistas_media ?? 0));
  return (
    <div className="caja" role="region" aria-labelledby="titulo-rl-calor">
      <h2 id="titulo-rl-calor">{t("rl.calor_titulo")}</h2>
      <p className="xs">{t("rl.calor_sub")}</p>
      <div className="relative mt-4 overflow-x-auto">
        <table className="calor w-full">
          <thead>
            <tr>
              <th scope="col" className="sr-only">{t("rl.calor_dia")}</th>
              {[0, 1, 2, 3].map((f) => <th key={f} scope="col" className="text-[11px] font-semibold text-[var(--texto-3)]">{t(`rl.franja_${f}` as ClaveTexto)}</th>)}
            </tr>
          </thead>
          <tbody>
            {mapa.map((fila, d) => (
              <tr key={d}>
                <th scope="row" className="pr-1 text-left text-[11px] font-semibold text-[var(--texto-3)]">{t(`rl.dia_${d}` as ClaveTexto)}</th>
                {fila.map((c, f) => {
                  const texto = c.reels === 0 ? t("rl.calor_vacia") : c.vistas_media === null ? t("rl.calor_casilla_sin", { n: c.reels }) : t("rl.calor_casilla", { n: c.reels, vistas: numero(Math.round(c.vistas_media), idioma) ?? "—" });
                  // Del 12 % al 70 % de --primario: con --texto encima el contraste queda ≥ 5:1 en claro y en oscuro.
                  const fuerza = c.vistas_media !== null && max > 0 ? 0.12 + 0.58 * (c.vistas_media / max) : 0;
                  return (
                    <td key={f} title={texto} className="h-8 rounded-lg p-0 text-center text-[11px] font-semibold tabular-nums" style={{ background: c.reels === 0 ? "var(--panel-2)" : `color-mix(in srgb, var(--primario) ${Math.round(fuerza * 100)}%, var(--panel-2))`, color: c.reels === 0 ? "var(--texto-2)" : "var(--texto)" }}>
                      <span className="sr-only">{texto}</span>
                      <span aria-hidden="true">{c.vistas_media !== null ? conteoCompacto(c.vistas_media, idioma) : c.reels > 0 ? "·" : ""}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const TOP = 5;

/**
 * Top 5 por vistas (capa visual tipo Arko, diseño 2026-12-14-capa-visual-arko): lista ordenada con portada, barra
 * proporcional al primero y ×media; en la cabecera, cuántos reels triplican tu media. Es una lista, no un dibujo.
 */
function TopReels({ reels }: { reels: ReelCalculado[] }) {
  const { t, idioma } = useIdioma();
  const top = topReels(reels, TOP);
  if (!top.length) return null;
  const triplican = cuantosTriplican(reels);
  return (
    <div className="caja" role="region" aria-labelledby="titulo-rl-top">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-[min(100%,16rem)] flex-1">
          <h2 id="titulo-rl-top" className="flex items-center gap-2 text-[length:var(--t-18)] font-semibold"><Medal className="i14" />{t("rl.top_titulo")}</h2>
          <p className="sub mt-1">{t("rl.top_sub")}</p>
        </div>
        {triplican !== null && (
          <span className={`chip ${triplican > 0 ? "ok" : "gris"}`}>
            {triplican === 0 ? t("rl.top_triplican_0") : triplican === 1 ? t("rl.top_triplican_1") : t("rl.top_triplican", { n: triplican })}
          </span>
        )}
      </div>
      <ol className="mt-4 flex flex-col gap-3">
        {top.map((x, i) => (
          <li key={x.id} className="flex items-center gap-3">
            <span className={`w-5 flex-none text-center text-[13px] font-bold tabular-nums ${i === 0 ? "text-[var(--enfasis)]" : "text-[var(--texto-3)]"}`}>{i + 1}</span>
            <PosterReel versionId={x.version_id} className="h-[48px] w-[27px] rounded-md" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <p className="min-w-0 flex-1 truncate text-[13px] font-semibold">{x.gancho ?? <span className="sub">{t("rl.sin_gancho")}</span>}</p>
                <b className="tabular-nums text-[13px]">{numero(x.vistas, idioma)}</b>
                {x.vsMedia !== null && <span className={`chip ${claseVsMedia(x.vsMedia)}`} aria-label={t("rl.vs_media_aria", { n: textoVsMedia(x.vsMedia, idioma) })}>{textoVsMedia(x.vsMedia, idioma)}</span>}
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--panel-2)]" aria-hidden="true">
                <div className="h-full rounded-full" style={{ width: `${Math.max(2, Math.round(x.fraccion * 100))}%`, background: "linear-gradient(90deg, var(--primario), var(--primario-2))" }} />
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Mini gráfica de la tarjeta (como las de Arko): vistas acumuladas por día. Decorativa: las cifras ya están al lado. */
function MiniGrafica({ serie }: { serie: { dia: string; valor: number }[] }) {
  if (serie.length < 2) return null;
  return (
    <div className="h-7 w-full" aria-hidden="true" data-mini-grafica>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={serie} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
          <Area type="monotone" dataKey="valor" stroke="var(--primario)" strokeWidth={1.5} fill="var(--primario)" fillOpacity={0.12} dot={false} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function Tarjeta({ x, serie }: { x: ReelCalculado; serie?: { dia: string; valor: number }[] }) {
  const { t, idioma } = useIdioma();
  const fecha = x.publicada_en ? new Date(x.publicada_en).toLocaleString(localDe(idioma), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
  const dur = x.duracion_s !== null ? `${Math.round(x.duracion_s)} s` : null;
  return (
    <li className="tarj">
      <span className="clip">
        <PosterReel versionId={x.version_id} className="h-full w-full !border-0" />
        {x.vsMedia !== null && (
          <span className="ar"><span className={`chip ${claseVsMedia(x.vsMedia)}`} aria-label={t("rl.vs_media_aria", { n: textoVsMedia(x.vsMedia, idioma) })}>{textoVsMedia(x.vsMedia, idioma)}</span></span>
        )}
        {dur && <span className="dur">{dur}</span>}
      </span>
      <div className="pie">
        <b className="line-clamp-2">{x.gancho ?? t("rl.sin_gancho")}</b>
        <p className="xs">
          {x.vistas === null ? t("rl.sin_lecturas") : <><span className="tabular-nums">{numero(x.vistas, idioma)}</span> {t("rl.vistas")}</>}
          {x.engagement !== null && ` · ${porcentaje(x.engagement, idioma)} ${t("d7.publicar.rl_reaccionan")}`}
        </p>
        <p className="xs">{fecha}{x.cuenta && ` · @${x.cuenta}`}</p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {x.tipo === "trial" && <span className="chip morado">{t("rl.chip_trial")}</span>}
          {x.estilo && <span className="chip gris">{x.estilo}</span>}
          {x.retirada_en && <span className="chip aviso">{t("rl.chip_retirada")}</span>}
          {x.outlier !== null && <span data-outlier className="chip gris" title={t("v2.b4.outlier_ayuda", { n: x.outlier })}>{t("v2.b4.outlier", { n: x.outlier })}</span>}
          {x.tiron !== null && x.tiron > 0 && <span className="chip">{t("rl.tiron", { n: numero(x.tiron, idioma) })}</span>}
        </div>
        {serie && <MiniGrafica serie={serie} />}
      </div>
    </li>
  );
}

/** La pantalla con los datos ya cargados (separada para probarla sin red). */
/** `lecturas` (opcional): todas las lecturas, para la mini gráfica de cada tarjeta; sin ellas no sale. */
export function ReelsVista({ reels, ahora, lecturas }: { reels: ReelLista[]; ahora: Date; lecturas?: LecturaGrafico[] }) {
  const { t, idioma } = useIdioma();
  const [tipo, setTipo] = useState<FiltroTipo>("todos");
  const [orden, setOrden] = useState<OrdenReels>("vistas");
  const calculados = useMemo(() => conVsMedia(reels, ahora), [reels, ahora]);
  const series = useMemo(() => (lecturas ? miniSeries(lecturas) : undefined), [lecturas]);
  if (!reels.length) {
    return (
      <div className="caja">
        <p className="vacio">{t("rl.vacio")}</p>
        <p className="text-center"><Link className="btn btn-primario" href="/publicar"><Send />{t("rl.ir_publicar")}</Link></p>
      </div>
    );
  }
  const res = resumenReels(calculados);
  const num = (n: number | null) => numero(n, idioma);
  const lista = filtrarOrdenar(calculados, tipo, orden);
  const triplican = cuantosTriplican(calculados) ?? 0;
  const mejor = triplican > 0 ? calculados.reduce((a, b) => ((b.vsMedia ?? 0) > (a.vsMedia ?? 0) ? b : a)) : null;
  return (
    <>
      {mejor && (
        <div className="aviso-fila ok">
          <TrendingUp aria-hidden="true" />
          <div className="crece [overflow-wrap:anywhere]">
            <b>{triplican === 1 ? t("d7.publicar.rl_triplica_1") : t("d7.publicar.rl_triplica_n", { n: triplican })}</b>
            {mejor.gancho && <p className="s">{t("d7.publicar.rl_triplica_linea", { gancho: mejor.gancho })}</p>}
          </div>
          <Link className="btn btn-primario" href={`/publicar?version=${encodeURIComponent(mejor.version_id)}`}>{t("d7.publicar.met_volver_subir")}</Link>
        </div>
      )}
      <section className="mt" aria-labelledby="titulo-rl-lista">
        <div className="fila">
          <h2 id="titulo-rl-lista">{t("rl.lista_titulo")}</h2>
          <span className="sp" />
          <div className="tabs" role="group" aria-label={t("rl.filtro")}>
            {FILTROS.map((f) => (
              <button key={f} type="button" aria-pressed={f === tipo} onClick={() => setTipo(f)}>{t(`rl.filtro_${f}` as ClaveTexto)}</button>
            ))}
          </div>
          <select className="campo !w-auto" aria-label={t("rl.orden")} value={orden} onChange={(e) => setOrden(e.target.value as OrdenReels)}>
            {ORDENES.map((o) => <option key={o} value={o}>{t(`rl.orden_${o}` as ClaveTexto)}</option>)}
          </select>
        </div>
        {lista.length === 0 ? (
          <p className="vacio !py-8">{t("rl.ninguno_filtro")}</p>
        ) : (
          <ul className="rejilla-clips mt">{lista.map((x) => <Tarjeta key={x.id} x={x} serie={series ? (series.get(x.id) ?? []) : undefined} />)}</ul>
        )}
        <p className="ay">{t("d7.publicar.rl_veces")}</p>
      </section>
      <div className="dos mt">
        <Dispersion reels={calculados} />
        <MapaCalor reels={calculados} />
      </div>
      <details className="mas">
        <summary><ChartColumn aria-hidden="true" /><span>{t("d7.publicar.rl_mas")} <small>{t("d7.publicar.rl_mas_nota")}</small></span><ChevronDown aria-hidden="true" /></summary>
        <div className="flex flex-col gap-4">
          <div className="rejilla g4" role="group" aria-label={t("rl.resumen")}>
            <Kpi icono={Film} rotulo={t("rl.kpi_reels")} valor={num(res.reels)} nota={t("rl.kpi_reels_nota")} />
            <Kpi icono={Eye} rotulo={t("rl.kpi_vistas")} valor={num(res.vistas_total)} nota={t("rl.kpi_vistas_nota")} />
            <Kpi icono={ChartColumn} rotulo={t("rl.kpi_media")} valor={num(res.vistas_media)} nota={t("rl.kpi_media_nota")} />
            <Kpi icono={Heart} rotulo={t("d7.publicar.rl_disp")} valor={res.engagement_medio === null ? "—" : porcentaje(res.engagement_medio, idioma)} nota={t("rl.kpi_eng_nota")} />
          </div>
          <TopReels reels={calculados} />
        </div>
      </details>
    </>
  );
}

export function CReels() {
  const { t } = useIdioma();
  const reels = useCarga<{ reels: ReelLista[] }>("/api/reels");
  // Las lecturas son solo para las mini gráficas: si fallan, la pantalla sale igual, sin ellas.
  const metricas = useCarga<{ metricas: LecturaGrafico[] }>("/api/metricas");
  const [ahora] = useState(() => new Date());
  return (
    <Pantalla titulo="c.titulo_metricas" texto={t("d7.publicar.rl_sub")}>
      <PestanasMetricas actual="/reels" />
      {reels.carga.cargando ? (
        <>
          <span className="sr-only" role="status">{t("app.cargando")}</span>
          <div className="rejilla g4" aria-hidden="true">{[0, 1, 2, 3].map((i) => <div key={i} className="esqueleto h-[110px]" />)}</div>
          <div className="rejilla g2" aria-hidden="true"><div className="esqueleto h-[320px]" /><div className="esqueleto h-[320px]" /></div>
        </>
      ) : reels.carga.fallo ? (
        <AvisoFallo tipo={reels.carga.fallo} reintentar={reels.recargar} />
      ) : (
        <ReelsVista reels={reels.carga.datos.reels} ahora={ahora} lecturas={metricas.carga.cargando || metricas.carga.fallo ? undefined : metricas.carga.datos.metricas} />
      )}
    </Pantalla>
  );
}
