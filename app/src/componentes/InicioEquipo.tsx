"use client";
// Inicio por rol en modo central (F5a, V2-FR-041; portada C1), como V.inicio de docs/maqueta-v2.html: filtros con
// periodos, búsqueda y «Solo Trial Reels»; «Vistas por día» y el podio «Top clippers»; 8 KPIs con su cambio frente al
// periodo anterior; las pestañas Resumen, Por plataforma, Por clipper, Por cuenta y Objetivos, y «Clippers hoy». Los
// números los da el central (GET /api/central/panel) con la RLS del rol: el clipper ve lo suyo y el usuario todo su
// cliente, en solo lectura. En modo local sigue Inicio.tsx (v1).
// D.7 (docs/maqueta-nueva.html, «inicio-equipo» e «inicio-cliente»): arriba el cartel de cada rol y pocas cifras; todo lo anterior,
// plegado en «Más datos».
import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, Building2, ChartLine, ChevronDown, Eye, FlaskConical, Flame, Heart, Link2, MessageCircle, Share2, Sparkles, Upload, Clapperboard, Users, type LucideIcon } from "lucide-react";
import { llamar } from "@/lib/llamar";
import { conTodosEnUrl } from "@/lib/todos-clientes";
import type { ErrorApi } from "@/lib/errores-ui";
import type { ClaveTexto } from "@/i18n/textos";
import type { Rol } from "@/lib/central/tipos";
import type { Panel, FilaDesglose, PortadaPanel } from "@/lib/central/panel";
import { puede } from "@/lib/permisos";
import { diaCorto, numero } from "@/lib/formato-graficos";
import { useIdioma } from "./Idioma";
import type { EstadoRevision } from "@/lib/central/revision";
import { Cartel, InicioHoyCentral } from "./Inicio";
import { haceCuanto } from "./RevCola";
import { BotonReintentar, useFalloRed } from "./Conexion";
import { consultaUrl, FiltrosPortada, GraficoVistasDia, normalizar, notaCambio, PodioClippers, TablaClippersHoy, textoFuente, type Consulta } from "./InicioEquipoPortada";
import { fueraDelRol } from "./navegacion-v2";

export type DatosPanel = Panel & PortadaPanel & { rol: Rol | null };
export type Filtro = "resumen" | "cliente" | "plataforma" | "clipper" | "cuenta" | "objetivos";

const FILTROS: { id: Filtro; clave: ClaveTexto }[] = [
  { id: "resumen", clave: "v2.f5a.filtro_resumen" },
  { id: "cliente", clave: "v2.f5a.filtro_cliente" },
  { id: "plataforma", clave: "v2.f5a.filtro_plataforma" },
  { id: "clipper", clave: "v2.f5a.filtro_clipper" },
  { id: "cuenta", clave: "v2.f5a.filtro_cuenta" },
  { id: "objetivos", clave: "v2.f5a.filtro_objetivos" },
];

const REDES: Record<string, ClaveTexto> = {
  instagram: "v2.f5a.red_instagram",
  tiktok: "v2.f5a.red_tiktok",
  youtube: "v2.f5a.red_youtube",
  facebook: "v2.f5a.red_facebook",
};
const TIPOS: Record<string, ClaveTexto> = {
  trial: "v2.f5a.tipo_trial",
  feed: "v2.f5a.tipo_feed",
  carrusel: "v2.f5a.tipo_carrusel",
  fijado: "v2.f5a.tipo_fijado",
};

/** Nombre visible de una red (o el texto tal cual si no se conoce). */
export function useNombres() {
  const { t } = useIdioma();
  return {
    red: (r: string | null) => (r ? (REDES[r] ? t(REDES[r]) : r) : "—"),
    tipo: (x: string | null) => (x ? (TIPOS[x] ? t(TIPOS[x]) : x) : "—"),
  };
}

function Kpi({ icono: Icono, rotulo, valor, nota }: { icono: LucideIcon; rotulo: string; valor: string; nota?: { texto: string; tono?: "ok" | "mal" } }) {
  return (
    <div className="tarjeta vidrio kpi">
      <div className="rotulo">
        <span className="ico"><Icono aria-hidden="true" /></span>
        {rotulo}
      </div>
      <b>{valor}</b>
      {nota && <small className={nota.tono}>{nota.texto}</small>}
    </div>
  );
}

/** Con la búsqueda puesta y nada que coincida, lo dice (en vez del «aún no hay» de la tabla). */
function SinCoincidencias({ q }: { q: string }) {
  const { t } = useIdioma();
  return <p className="sub">{t("v2.c1.sin_resultados", { q })}</p>;
}

/** Tabla de los que pegan (también la usa Contenido publicado). */
export function TablaPegando({ filas, umbral }: { filas: FilaDesglose[]; umbral: number }) {
  const { t, idioma } = useIdioma();
  const nombres = useNombres();
  if (!filas.length) return <p className="sub">{t("v2.f5a.pegando_vacio", { n: numero(umbral, idioma) })}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="tabla">
        <thead>
          <tr>
            <th scope="col">{t("v2.f5a.col_cuenta")}</th>
            <th scope="col">{t("v2.f5a.col_tipo")}</th>
            <th scope="col">{t("v2.f5a.col_vistas")}</th>
            <th scope="col">{t("v2.f5a.col_likes")}</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.clave}>
              <td>
                <b>@{f.nombre}</b> <span className="sub">{nombres.red(f.red)}</span>
              </td>
              <td data-t={t("v2.f5a.col_tipo")}><span className="chip">{nombres.tipo(f.tipo)}</span></td>
              <td data-t={t("v2.f5a.col_vistas")}>{numero(f.vistas, idioma)}</td>
              <td data-t={t("v2.f5a.col_likes")}>{numero(f.likes, idioma)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TablaDesglose({ filas, columna, nombre }: { filas: FilaDesglose[]; columna: ClaveTexto; nombre: (f: FilaDesglose) => string }) {
  const { t, idioma } = useIdioma();
  if (!filas.length) return <p className="sub">{t("v2.f5a.desglose_vacio")}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="tabla">
        <thead>
          <tr>
            <th scope="col">{t(columna)}</th>
            <th scope="col">{t("v2.f5a.col_publicados")}</th>
            <th scope="col">{t("v2.f5a.col_vistas")}</th>
            <th scope="col">{t("v2.f5a.col_likes")}</th>
            <th scope="col">{t("v2.f5a.col_comentarios")}</th>
            <th scope="col">{t("v2.f5a.col_compartidos")}</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.clave}>
              <td><b>{nombre(f)}</b></td>
              <td data-t={t("v2.f5a.col_publicados")}>{numero(f.publicados, idioma)}</td>
              <td data-t={t("v2.f5a.col_vistas")}>{numero(f.vistas, idioma)}</td>
              <td data-t={t("v2.f5a.col_likes")}>{numero(f.likes, idioma)}</td>
              <td data-t={t("v2.f5a.col_comentarios")}>{numero(f.comentarios, idioma)}</td>
              <td data-t={t("v2.f5a.col_compartidos")}>{numero(f.compartidos, idioma)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Objetivo({ rotulo, hecho, meta }: { rotulo: string; hecho: number; meta: number }) {
  const pct = meta > 0 ? Math.min(100, Math.round((hecho / meta) * 100)) : 0;
  return (
    <div className="tarjeta vidrio kpi">
      <div className="titulo-seccion">{rotulo}</div>
      <b>
        {hecho} / {meta}
      </b>
      <div className={`prog${pct < 100 ? " aviso" : ""}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={rotulo}>
        <i style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

const DESDE_CONSULTA = (d: DatosPanel): Consulta => ({ periodo: d.periodo ?? "hoy", soloTrial: !!d.solo_trial, todos: !!d.todos });

export function InicioEquipoVista({
  datos,
  filtroInicial = "resumen",
  busquedaInicial = "",
  consulta: consultaFija,
  alCambiarConsulta,
  cargando = false,
  ahora = new Date(),
}: {
  datos: DatosPanel;
  filtroInicial?: Filtro;
  busquedaInicial?: string;
  /** Periodo e interruptor elegidos (si no, los de los datos). */
  consulta?: Consulta;
  alCambiarConsulta?: (c: Consulta) => void;
  /** Hay otra consulta en camino: se atenúa lo de debajo de los filtros. */
  cargando?: boolean;
  ahora?: Date;
}) {
  const { t, idioma } = useIdioma();
  const nombres = useNombres();
  const [filtro, setFiltro] = useState<Filtro>(filtroInicial);
  const [busqueda, setBusqueda] = useState(busquedaInicial);
  const consulta = consultaFija ?? DESDE_CONSULTA(datos);
  const { kpis: k, rol } = datos;
  const antes = datos.kpis_antes ?? null;
  const soloLectura = !puede(rol, "editar");
  const num = (v: number) => numero(v, idioma);
  const periodo = datos.periodo ?? "hoy";

  // Rótulos: «hoy» con los de la F5a (hoy / 24 h); el resto, «Vistas · 7 días».
  const p =
    periodo === "fechas"
      ? `${diaCorto(diaLocal(new Date(datos.desde)), idioma)} – ${diaCorto(diaLocal(new Date(Date.parse(datos.hasta) - 1)), idioma)}`
      : periodo === "hoy"
        ? ""
        : t(`v2.c1.p_${periodo}` as ClaveTexto);
  const rotulo = (f5a: ClaveTexto, c1: ClaveTexto, extra: Record<string, string> = {}) => (periodo === "hoy" ? t(f5a, extra) : t(c1, { p, ...extra }));
  const vs = periodo === "todo" ? "" : t(`v2.c1.vs_${periodo}` as ClaveTexto);
  const nota = (clave: keyof typeof k, enNumero = false) => (antes ? notaCambio(k[clave], antes[clave], vs, idioma, t, enNumero) : undefined);
  const umbral = num(datos.umbral_pegando);
  const tarjetas: { icono: LucideIcon; rotulo: string; valor: string; nota?: ReturnType<typeof nota> }[] = [
    { icono: Upload, rotulo: rotulo("v2.f5a.kpi_subidos", "v2.c1.kpi_subidos"), valor: num(k.subidos), nota: nota("subidos") },
    { icono: Clapperboard, rotulo: rotulo("v2.f5a.kpi_editados", "v2.c1.kpi_editados"), valor: num(k.editados), nota: nota("editados") },
    { icono: Flame, rotulo: periodo === "hoy" ? t("v2.f5a.kpi_pegando", { n: umbral }) : t("v2.c1.kpi_pegando", { n: umbral, p }), valor: num(k.pegando), nota: nota("pegando", true) },
    { icono: Eye, rotulo: rotulo("v2.f5a.kpi_vistas", "v2.c1.kpi_vistas"), valor: num(k.vistas), nota: nota("vistas") },
    { icono: Heart, rotulo: rotulo("v2.f5a.kpi_likes", "v2.c1.kpi_likes"), valor: num(k.likes), nota: nota("likes") },
    { icono: MessageCircle, rotulo: rotulo("v2.f5a.kpi_comentarios", "v2.c1.kpi_comentarios"), valor: num(k.comentarios), nota: nota("comentarios") },
    { icono: Share2, rotulo: rotulo("v2.f5a.kpi_compartidos", "v2.c1.kpi_compartidos"), valor: num(k.compartidos), nota: nota("compartidos") },
    { icono: Users, rotulo: t("v2.f5a.kpi_cuentas"), valor: num(k.cuentas_activas) },
  ];

  // Búsqueda: clip (su cuenta), cuenta, clipper o red; sin tildes ni mayúsculas.
  const q = normalizar(busqueda);
  const casa = (...textos: (string | null)[]) => !q || textos.some((x) => x && normalizar(x).includes(q));
  const filtrar = {
    filas: (filas: FilaDesglose[]) => filas.filter((f) => casa(f.nombre, f.red ? nombres.red(f.red) : null)),
    red: (filas: FilaDesglose[]) => filas.filter((f) => casa(nombres.red(f.clave))),
  };
  const conBusqueda = (filas: FilaDesglose[], tabla: (f: FilaDesglose[]) => ReactNode, filtrador = filtrar.filas) => {
    const quedan = filtrador(filas);
    return q && filas.length && !quedan.length ? <SinCoincidencias q={busqueda.trim()} /> : tabla(quedan);
  };
  const clippersHoy = datos.clippers_hoy && rol !== "usuario" ? datos.clippers_hoy : null;
  const clippersVisibles = clippersHoy?.filter((c) => casa(c.nombre)) ?? [];

  const pestanas = (
    <div className="subrayadas !border-b-0" role="tablist" aria-label={t("v2.f5a.filtros")}>
      {FILTROS.filter((f) => f.id !== "cliente" || datos.todos).map((f) => (
        <button
          key={f.id}
          type="button"
          role="tab"
          aria-selected={filtro === f.id}
          aria-controls="inicio-equipo-panel"
          id={`inicio-equipo-${f.id}`}
          onClick={() => setFiltro(f.id)}
        >
          {t(f.clave)}
        </button>
      ))}
    </div>
  );

  return (
    <>
      {soloLectura && (
        <div className="aviso-ro" role="note">
          <Eye aria-hidden="true" className="size-4" />
          {t("v2.f5a.solo_lectura_inicio")}
        </div>
      )}
      {datos.todos && (
        <p className="sub flex items-center gap-2" role="note">
          <Building2 aria-hidden="true" className="size-4" />
          {t("v2.f5a.todos_aviso")}
        </p>
      )}
      <FiltrosPortada pestanas={pestanas} consulta={consulta} alCambiar={(c) => alCambiarConsulta?.(c)} busqueda={busqueda} alBuscar={setBusqueda} />
      {consulta.soloTrial && (
        <p className="sub flex items-center gap-2" role="status">
          <FlaskConical aria-hidden="true" className="size-4" />
          {t("v2.c1.trial_activo")}
        </p>
      )}
      <div aria-busy={cargando || undefined} className={`contents${cargando ? " [&>*]:opacity-60 [&>*]:transition-opacity" : ""}`}>
        <div className="rejilla grid-cols-1 lg:!grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <section className="tarjeta vidrio" aria-labelledby="inicio-equipo-vistas-dia">
            <h2 id="inicio-equipo-vistas-dia" className="text-[17px] font-bold">{t("v2.c1.vistas_dia_titulo")}</h2>
            <p className="sub">{textoFuente(datos.actualizado_en ?? null, ahora, t)}</p>
            <GraficoVistasDia dias={datos.vistas_dia ?? []} />
            <div className="fila">
              {!soloLectura && (
                <Link href="/versiones" className="btn btn-borde">
                  <Sparkles aria-hidden="true" />
                  {t("v2.f5a.crear_versiones")}
                </Link>
              )}
              {/* Solo si el destino está en su menú: si no, la guarda de rol lo pararía (admin de clippers). */}
              {!(rol && fueraDelRol(rol, soloLectura ? "/publicado" : "/trials")) && (
                <Link href={soloLectura ? "/publicado" : "/trials"} className="btn btn-borde">
                  <FlaskConical aria-hidden="true" />
                  {t("v2.f5a.ver_trials")}
                </Link>
              )}
            </div>
          </section>
          <section className="tarjeta vidrio" aria-labelledby="inicio-equipo-top">
            <div id="inicio-equipo-top" className="titulo-seccion">{t("v2.c1.top_titulo")}</div>
            <PodioClippers top={datos.top_clippers ?? []} />
          </section>
        </div>
        <div className="rejilla g4">
          {tarjetas.map((x) => (
            <Kpi key={x.rotulo} {...x} />
          ))}
        </div>
        <div id="inicio-equipo-panel" role="tabpanel" aria-labelledby={`inicio-equipo-${filtro}`} className="contents">
          {filtro === "resumen" && (
            <div className="rejilla g2">
              <section className="tarjeta vidrio" aria-labelledby="inicio-equipo-pegando">
                <h3 id="inicio-equipo-pegando" className="mb-1.5">{t("v2.f5a.pegando_titulo")}</h3>
                {conBusqueda(datos.pegando, (f) => <TablaPegando filas={f} umbral={datos.umbral_pegando} />)}
              </section>
              <section className="tarjeta vidrio" aria-labelledby="inicio-equipo-red">
                <h3 id="inicio-equipo-red" className="mb-1.5">{t("v2.f5a.por_red_titulo")}</h3>
                {conBusqueda(datos.por_red, (f) => <TablaDesglose filas={f} columna="v2.f5a.col_red" nombre={(x) => nombres.red(x.clave)} />, filtrar.red)}
              </section>
            </div>
          )}
          {filtro === "cliente" && datos.todos && (
            <section className="tarjeta vidrio">
              <h3 className="mb-1.5">{t("v2.f5a.por_cliente_titulo")}</h3>
              {conBusqueda(datos.por_cliente ?? [], (f) => <TablaDesglose filas={f} columna="v2.f5a.col_cliente" nombre={(x) => x.nombre} />)}
            </section>
          )}
          {filtro === "plataforma" && (
            <section className="tarjeta vidrio">
              <h3 className="mb-1.5">{t("v2.f5a.por_red_titulo")}</h3>
              {conBusqueda(datos.por_red, (f) => <TablaDesglose filas={f} columna="v2.f5a.col_red" nombre={(x) => nombres.red(x.clave)} />, filtrar.red)}
            </section>
          )}
          {filtro === "clipper" && (
            <section className="tarjeta vidrio">
              <h3 className="mb-1.5">{t("v2.f5a.por_clipper_titulo")}</h3>
              {conBusqueda(datos.por_clipper, (f) => <TablaDesglose filas={f} columna="v2.f5a.col_clipper" nombre={(x) => x.nombre} />)}
            </section>
          )}
          {filtro === "cuenta" && (
            <section className="tarjeta vidrio">
              <h3 className="mb-1.5">{t("v2.f5a.por_cuenta_titulo")}</h3>
              {conBusqueda(datos.por_cuenta, (f) => <TablaDesglose filas={f} columna="v2.f5a.col_cuenta" nombre={(x) => `@${x.nombre} · ${nombres.red(x.red)}`} />)}
            </section>
          )}
          {filtro === "objetivos" && (
            <section aria-label={t("v2.f5a.objetivos_titulo")} className="rejilla g2">
              <Objetivo rotulo={t("v2.f5a.objetivo_clips", { n: datos.objetivos.meta_clips_dia })} hecho={datos.objetivos.clips_hoy} meta={datos.objetivos.meta_clips_dia} />
              <Objetivo rotulo={t("v2.f5a.objetivo_trials", { n: datos.objetivos.meta_trials_dia })} hecho={datos.objetivos.trials_hoy} meta={datos.objetivos.meta_trials_dia} />
            </section>
          )}
        </div>
        {clippersHoy && (
          <section className="tarjeta vidrio" aria-labelledby="inicio-equipo-clippers-hoy">
            <h3 id="inicio-equipo-clippers-hoy" className="mb-1.5">{t("v2.c1.clippers_hoy_titulo")}</h3>
            {!clippersHoy.length ? (
              <p className="sub">{t("v2.c1.clippers_hoy_vacio")}</p>
            ) : !clippersVisibles.length ? (
              <SinCoincidencias q={busqueda.trim()} />
            ) : (
              <TablaClippersHoy filas={clippersVisibles} metas={{ clips: datos.objetivos.meta_clips_dia, trials: datos.objetivos.meta_trials_dia }} />
            )}
          </section>
        )}
      </div>
    </>
  );
}

/** Día local «AAAA-MM-DD». */
function diaLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const PERIODOS_CORTOS = [
  { id: "hoy", clave: "v2.c1.periodo_hoy" },
  { id: "semana", clave: "v2.c1.periodo_semana" },
  { id: "mes", clave: "v2.c1.periodo_mes" },
] as const;

/** Las cifras de arriba, con su periodo (el mismo que usa el panel de «Más datos»). */
function Cifras({ cifras, consulta, alCambiar, cargando }: { cifras: { rotulo: string; valor: string }[]; consulta: Consulta; alCambiar: (c: Consulta) => void; cargando: boolean }) {
  const { t } = useIdioma();
  return (
    <section aria-labelledby="inicio-como-va">
      <div className="fila e">
        <h2 id="inicio-como-va">{t("d7.inicio.como_va")}</h2>
        <div className="tabs" role="group" aria-label={t("d7.inicio.periodo")}>
          {PERIODOS_CORTOS.map((p) => (
            <button key={p.id} type="button" aria-pressed={consulta.periodo === p.id} onClick={() => alCambiar({ ...consulta, periodo: p.id, desde: undefined, hasta: undefined })}>
              {t(p.clave)}
            </button>
          ))}
        </div>
      </div>
      <div className={`${cifras.length === 4 ? "cuatro" : "tres"} mt transition-opacity${cargando ? " opacity-60" : ""}`} aria-busy={cargando || undefined}>
        {cifras.map((c) => (
          <div key={c.rotulo} className="caja">
            <p className="cifra m">{c.valor}</p>
            <p className="s mt-2">{c.rotulo}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Lo que ve de un vistazo quien dirige: 4 cifras, su equipo hoy y lo que despega. */
export function ResumenEquipo({ datos, consulta, alCambiar, cargando = false }: { datos: DatosPanel; consulta: Consulta; alCambiar: (c: Consulta) => void; cargando?: boolean }) {
  const { t, idioma } = useIdioma();
  const { red } = useNombres();
  const num = (v: number) => numero(v, idioma);
  const { objetivos: o, clippers_hoy: equipo, pegando } = datos;
  const cumplen = equipo?.filter((c) => c.clips_hoy >= o.meta_clips_dia && c.trials_hoy >= o.meta_trials_dia).length ?? 0;
  const cifras = [
    { rotulo: t("d7.inicio.cifra_vistas"), valor: num(datos.kpis.vistas) },
    { rotulo: t("d7.inicio.cifra_subidos"), valor: num(datos.kpis.subidos) },
    ...(equipo ? [{ rotulo: t("d7.inicio.cifra_meta"), valor: t("d7.inicio.cifra_meta_n", { n: cumplen, total: equipo.length }) }] : []),
    { rotulo: t("d7.inicio.cifra_pegando"), valor: num(datos.kpis.pegando) },
  ];
  return (
    <>
      <Cifras cifras={cifras} consulta={consulta} alCambiar={alCambiar} cargando={cargando} />
      <div className={equipo ? "dos a" : "contents"}>
        {equipo && (
          <section className="caja" aria-labelledby="inicio-tu-equipo">
            <div className="fila e">
              <h2 id="inicio-tu-equipo">{t("d7.inicio.equipo_hoy")}</h2>
              <Link className="btn btn-texto btn-peq" href="/clippers">{t("d7.inicio.ver_todos")}</Link>
            </div>
            {equipo.length ? <TablaClippersHoy filas={equipo} metas={{ clips: o.meta_clips_dia, trials: o.meta_trials_dia }} /> : <p className="s mt-2">{t("v2.c1.clippers_hoy_vacio")}</p>}
          </section>
        )}
        <section className="caja" aria-labelledby="inicio-despegando">
          <h2 id="inicio-despegando">{t("d7.inicio.despegando")}</h2>
          {pegando.length ? (
            <ul className="lista mt-2">
              {pegando.slice(0, 3).map((f) => (
                <li key={f.clave}>
                  <div className="crece">
                    <b className="[overflow-wrap:anywhere]">@{f.nombre}</b>
                    <p className="xs">{red(f.red)}</p>
                  </div>
                  <span className="chip ok">{t("d7.inicio.mas_vistas", { n: num(f.vistas) })}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="s mt-2">{t("v2.f5a.pegando_vacio", { n: num(datos.umbral_pegando) })}</p>
          )}
        </section>
      </div>
    </>
  );
}

/** El cartel de quien revisa: el envío que más espera. `undefined` = nada que revisar (o no se pudo leer): el cartel de siempre. */
function useCartelRevisar(activo: boolean): ReactNode {
  const { t } = useIdioma();
  const [cola, setCola] = useState<EstadoRevision["cola"] | null>(activo ? null : []);
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    void llamar<EstadoRevision>("/api/central/revision").then((r) => {
      if (vivo) setCola(r.error ? [] : (r.datos.cola ?? []));
    });
    return () => {
      vivo = false;
    };
  }, [activo]);
  if (!cola) return <div className="esqueleto h-[340px]" aria-busy="true" aria-label={t("app.cargando")} />;
  if (!cola.length) return undefined;
  const e = cola.reduce((a, b) => (b.creado_en < a.creado_en ? b : a));
  const n = e.version_ids.length;
  return (
    <Cartel
      titulo={t("d7.inicio.revisar_titulo", { quien: e.clipper.nombre, hace: haceCuanto(e.creado_en, Date.now()) })}
      texto={`${t(n === 1 ? "d7.inicio.revisar_texto_1" : "d7.inicio.revisar_texto", { n })}${cola.length > 1 ? ` ${t("d7.inicio.revisar_mas", { n: cola.length })}` : ""}`}
      boton={t("d7.inicio.revisar_boton")}
      href="/revision"
      icono={BadgeCheck}
      fotos={[null, null, null]}
    />
  );
}

/** Pantalla: el cartel del rol, sus cifras y, plegado en «Más datos», el panel de siempre (filtros, KPI, pestañas, Clippers hoy). */
export function InicioEquipo({ rol = null }: { rol?: Rol | null }) {
  return rol === "usuario" ? <InicioCliente /> : <InicioDireccion rol={rol} />;
}

function InicioDireccion({ rol }: { rol: Rol | null }) {
  const { t } = useIdioma();
  const revisar = useCartelRevisar(puede(rol, "revisar"));
  // Quien lleva a los clippers no edita ni publica: su cartel es el equipo.
  const cartel =
    rol && !puede(rol, "editar") ? (
      <Cartel titulo={t("d7.inicio.equipo_titulo")} texto={t("d7.inicio.equipo_texto")} boton={t("d7.inicio.equipo_boton")} href="/clippers" icono={Users} fotos={[null, null, null]} />
    ) : (
      revisar
    );
  return (
    <>
      <InicioHoyCentral cartel={cartel} />
      <PanelEquipo inicial="hoy" arriba={(p) => <ResumenEquipo {...p} />} />
    </>
  );
}

function InicioCliente() {
  const { t, idioma } = useIdioma();
  const num = (v: number) => numero(v, idioma);
  return (
    <>
      <h1 className="sr-only">{t("nav.bienvenida")}</h1>
      <Cartel titulo={t("d7.inicio.cliente_titulo")} texto={t("d7.inicio.cliente_texto")} boton={t("d7.inicio.cliente_boton")} href="/brutos" icono={Link2} fotos={[null, null, null]} />
      <PanelEquipo
        inicial="semana"
        arriba={({ datos, ...p }) => (
          <>
            <Cifras
              {...p}
              cifras={[
                { rotulo: t("d7.inicio.cifra_nuevas"), valor: num(datos.kpis.vistas) },
                { rotulo: t("d7.inicio.cifra_gusta"), valor: num(datos.kpis.likes + datos.kpis.comentarios) },
                { rotulo: t("d7.inicio.cifra_compartido"), valor: num(datos.kpis.compartidos) },
              ]}
            />
            <Link className="btn btn-borde self-start" href="/publicado">{t("d7.inicio.ver_publicado")}</Link>
          </>
        )}
      />
    </>
  );
}

type PropsArriba = { datos: DatosPanel; consulta: Consulta; alCambiar: (c: Consulta) => void; cargando: boolean };

/** Lee GET /api/central/panel: `arriba` pinta lo que va a la vista y el panel entero queda plegado. Sin sesión, a la entrada; si falla, aviso con Reintentar. */
function PanelEquipo({ inicial, arriba }: { inicial: "hoy" | "semana"; arriba: (p: PropsArriba) => ReactNode }) {
  const { t } = useIdioma();
  const router = useRouter();
  const falloRed = useFalloRed();
  const [datos, setDatos] = useState<DatosPanel | null>(null);
  const [error, setError] = useState<ErrorApi | null>(null);
  const [vuelta, setVuelta] = useState(0);
  // Fase 9: «Todos los clientes» del selector llega como /?cliente=todos (la ruta decide si el rol puede).
  const [consulta, setConsulta] = useState<Consulta>(() => ({ periodo: inicial, soloTrial: false, todos: conTodosEnUrl() }));
  const [cargando, setCargando] = useState(false);
  const reintentar = useCallback(() => {
    setError(null);
    setDatos(null);
    setVuelta((n) => n + 1);
  }, []);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      setCargando(true);
      const r = await llamar<DatosPanel>(`/api/central/panel${consultaUrl(consulta)}`);
      if (!vivo) return;
      setCargando(false);
      if (r.error) {
        if (r.estado === 401) return router.replace("/bienvenida");
        return setError(r.error);
      }
      setDatos(r.datos);
    })();
    return () => {
      vivo = false;
    };
  }, [router, vuelta, consulta]);

  if (error)
    return (
      <div role="alert" className="aviso-caja flex flex-wrap items-center gap-3">
        <span className="flex-1">{falloRed(error, error.mensaje || t("v2.f5a.error")).texto}</span>
        <BotonReintentar alPulsar={reintentar} />
      </div>
    );
  if (!datos)
    return (
      <div aria-busy="true" aria-label={t("app.cargando")} className="contents">
        <div className="esqueleto h-[70px]" />
        <div className="rejilla g4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="esqueleto h-[118px]" />
          ))}
        </div>
        <div className="esqueleto h-[260px]" />
      </div>
    );
  return (
    <>
      {arriba({ datos, consulta, alCambiar: setConsulta, cargando })}
      <details className="mas mas-datos">
        <summary><ChartLine aria-hidden="true" />{t("ini.hoy_mas_datos")}<ChevronDown aria-hidden="true" /></summary>
        <div className="flex flex-col gap-4">
          <InicioEquipoVista datos={datos} consulta={consulta} alCambiarConsulta={setConsulta} cargando={cargando} />
        </div>
      </details>
    </>
  );
}
