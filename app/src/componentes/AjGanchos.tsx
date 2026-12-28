"use client";
// Ajustes → «Ganchos que aprenden» (decisión 3.6; diseño 2026-12-16-ganchos-que-aprenden §6): el interruptor, el tope
// diario de llamadas a Claude y el aspecto del gancho quemado (PUT /api/marca), y lo que verá Claude según GET
// /api/ganchos/aprenden: «Tus ganchos» (TusGanchos, el mismo bloque que la tarjeta de Métricas). Solo lee y guarda
// ajustes: no llama a Claude.
import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { llamar } from "@/lib/llamar";
import { AvisoFallo } from "./Estados";
import { Esqueleto } from "./Logs";
import { useCarga } from "./useCarga";
import { useIdioma } from "./Idioma";
import { TusGanchos, type DatosGanchos } from "./TusGanchos";

const ET = "et !mb-0";
export function AjGanchos() {
  const { t } = useIdioma();
  const { carga, recargar, refrescar } = useCarga<DatosGanchos>("/api/ganchos/aprenden");
  const [activo, setActivo] = useState(false);
  const [aspecto, setAspecto] = useState<"maestria" | "classic">("maestria");
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [hecho, setHecho] = useState(false);

  useEffect(() => {
    if (carga.cargando || !carga.datos) return;
    setActivo(carga.datos.ganchos_ia);
    setAspecto(carga.datos.gancho_aspecto);
  }, [carga]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setFallo(null);
    setHecho(false);
    setGuardando(true);
    const r = await llamar("/api/marca", { metodo: "PUT", cuerpo: { ganchos_ia: activo, gancho_aspecto: aspecto } });
    setGuardando(false);
    if (r.error) return setFallo(r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
    setHecho(true);
    refrescar(); // U6-4: el bloque de abajo, con lo ya guardado
  }

  return (
    <div className="caja">
      <h2 className="mb-1 flex items-center gap-2 text-[18px] font-semibold tracking-[-.02em]">{t("v2.gan.titulo")}</h2>
      <p className="sub mb-3">{t("v2.gan.sub")}</p>
      {carga.cargando ? (
        <Esqueleto filas={2} />
      ) : carga.fallo ? (
        <AvisoFallo tipo={carga.fallo} reintentar={recargar} />
      ) : (
        <>
          <form className="flex flex-col gap-3" onSubmit={(e) => void guardar(e)}>
            <label className="interruptor">
              <input id="gan-activar" type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
              <i aria-hidden="true" />
              <span>{t("v2.gan.activar")}</span>
            </label>
              <label className="flex flex-col gap-1.5">
                <span className={ET}>{t("v2.gan.aspecto")}</span>
                <select id="gan-aspecto" value={aspecto} onChange={(e) => setAspecto(e.target.value as "maestria" | "classic")}>
                  <option value="maestria">{t("v2.gan.aspecto_maestria")}</option>
                  <option value="classic">{t("v2.gan.aspecto_classic")}</option>
                </select>
              </label>
            <div className="fila">
              <span className="sub">{t("v2.gan.hoy", { usadas: carga.datos.llamadas_hoy })}</span>
              <span className="sp" />
              <button type="submit" className="btn btn-borde" disabled={guardando}><Save />{guardando ? t("g.aju_guardando") : t("v2.gan.guardar")}</button>
            </div>
            {fallo && <p role="alert" className="aviso-caja [overflow-wrap:anywhere]">{fallo}</p>}
            {hecho && <p role="status" className="aviso-caja info">{t("g.aju_guardado")}</p>}
          </form>
          <div className="mt-4 border-t border-[var(--borde)] pt-4">
            <TusGanchos datos={carga.datos} />
          </div>
        </>
      )}
    </div>
  );
}

/** Debajo de «Crear las 5 versiones» (diseño §6): con el interruptor encendido, qué hará Claude. */
export function AvisoGanchosVersiones() {
  const { t } = useIdioma();
  const { carga } = useCarga<DatosGanchos>("/api/ganchos/aprenden");
  if (carga.cargando || !carga.datos || !carga.datos.ganchos_ia) return null;
  const d = carga.datos;
  const texto = d.mejores.length ? t("v2.gan.aviso_con", { n: d.medidos }) : t("v2.gan.aviso_sin", { minimo: d.minimo });
  return <p className="sub mt-2">{texto}</p>;
}
