// D.2 en modo equipo: con ?desde=/?hasta= (el Calendario), un clipper no ve lo que otra persona publicó en una cuenta que
// no es suya; sí lo de sus cuentas y lo suyo de una cuenta quitada. Quien dirige lo ve todo. Sin fechas, nada cambia.
import { it, expect, beforeEach, afterEach } from "vitest";
import type Database from "better-sqlite3";
import { prepararApp, peticion } from "../ayuda";
import { DobleCentral, MATEO, ANA, ID_JOHN, activarModoCentral, desactivarModoCentral } from "../doble-central";
import { crearCuenta, crearVersion, entrarComo } from "../central-fixtura";
import { reiniciarLimites } from "@/lib/limite";
import * as ruta from "@/app/api/publicaciones/route";

let db: Database.Database;
let datos: string;
let doble: DobleCentral;

beforeEach(() => {
  ({ db, datos } = prepararApp());
  reiniciarLimites();
  activarModoCentral();
  doble = new DobleCentral().instalar();
  doble.usuario(MATEO);
  doble.usuario(ANA);
  doble.cliente(ID_JOHN, "John · Digital Guidance");
  doble.membresia(MATEO.id, ID_JOHN, "director");
  doble.membresia(ANA.id, ID_JOHN, "clipper");
});
afterEach(() => {
  doble.quitar();
  desactivarModoCentral();
});

it("cada persona ve lo de sus cuentas", async () => {
  const mateo = await entrarComo(MATEO);
  const ana = await entrarComo(ANA);
  const t = "2026-12-05T10:00:00Z";
  const poner = (id: string, persona_id: string, cuenta: string) => {
    const { version } = crearVersion(db, datos, { marca_id: ID_JOHN, persona_id });
    db.prepare("INSERT INTO publicacion (id, marca_id, persona_id, version_id, cuenta_social_id, tipo, estado, publicada_en, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'normal', 'publicada', ?, ?, ?)").run(id, ID_JOHN, persona_id, version, cuenta, t, t, t);
  };
  const viva = crearCuenta(db, { marca_id: ID_JOHN, persona_id: ANA.id }, "viva");
  const quitada = crearCuenta(db, { marca_id: ID_JOHN, persona_id: MATEO.id }, "quitada");
  db.prepare("UPDATE cuenta_social SET eliminado_en = ? WHERE id = ?").run(t, quitada);
  poner("P1", MATEO.id, viva);
  poner("P2", ANA.id, quitada);
  poner("P3", MATEO.id, quitada);
  const pedir = async (cookie: string, q: string) =>
    ((await (await ruta.GET(peticion("GET", `/api/publicaciones${q}`, { cookie }))).json()).publicaciones as { id: string }[]).map((p) => p.id);
  const q = "?desde=2026-12-05T00:00:00Z&hasta=2026-12-06T00:00:00Z";
  expect(await pedir(ana.cookie, q)).toEqual(["P2", "P1"]);
  expect(await pedir(mateo.cookie, q)).toEqual(["P3", "P2", "P1"]);
  expect(await pedir(ana.cookie, "")).toEqual(["P3", "P2", "P1"]);
});
