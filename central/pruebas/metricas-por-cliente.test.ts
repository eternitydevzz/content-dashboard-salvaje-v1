// Fase 9 del plan v2 (auditoría 16-dic tarde, §9 punto 5): metricas_por(…, por = 'cliente') para la vista agregada de
// «Todos los clientes» (V2-FR-013). Cada fila es un cliente con lo que ganó en la ventana, con el mismo alcance por rol
// que el resto de desgloses (ve_de_persona): el superadmin ve todos; cada uno, solo lo que ve de sus clientes.
// Datos propios (con service_role) sobre la semilla: Mateo y Lucía en John, Ana en Cristian.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clienteServicio, CRIS, entrarComo, JOHN } from './ayuda';

const PUB_MATEO = '01JPUBJOHNMATEO000000000';
const PUB_LUCIA = '01JPUBJOHNLUCIA000000000';
const PUB_ANA = '01JPUBCRISANA0000000000';

const ahora = Date.now();
const hace = (h: number) => new Date(ahora - h * 3_600_000).toISOString();
const desde = hace(24);
const hasta = new Date(ahora + 60_000).toISOString();

type Fila = { clave: string; nombre: string; red: string | null; tipo: string | null; publicada_en: string | null; publicados: number; vistas: number; likes: number };

async function porCliente(email: string, cliente: string | null): Promise<Fila[]> {
  const c = await entrarComo(email);
  const { data, error } = await c.rpc('metricas_por', { cliente, desde, hasta, por: 'cliente' });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map((f) => ({
    clave: String(f.clave),
    nombre: String(f.nombre),
    red: (f.red as string | null) ?? null,
    tipo: (f.tipo as string | null) ?? null,
    publicada_en: (f.publicada_en as string | null) ?? null,
    publicados: Number(f.publicados),
    vistas: Number(f.vistas),
    likes: Number(f.likes),
  }));
}

const corto = (l: Fila[]) => l.map((x) => [x.clave, x.nombre, x.publicados, x.vistas]);

beforeAll(async () => {
  const s = clienteServicio();
  const limpia = await s.from('metrica').delete().in('publicacion_id', [PUB_MATEO, PUB_LUCIA, PUB_ANA]);
  if (limpia.error) throw new Error(limpia.error.message);
  const r = await s.from('metrica').upsert([
    { id: 'METPCMATEO1', publicacion_id: PUB_MATEO, leida_en: hace(30), vistas: 1000, likes: 10, comentarios: 1, compartidos: 0 },
    { id: 'METPCMATEO2', publicacion_id: PUB_MATEO, leida_en: hace(1), vistas: 12000, likes: 410, comentarios: 31, compartidos: 12 },
    { id: 'METPCLUCIA1', publicacion_id: PUB_LUCIA, leida_en: hace(2), vistas: 5000, likes: 100, comentarios: 9, compartidos: 4 },
    { id: 'METPCANA001', publicacion_id: PUB_ANA, leida_en: hace(1), vistas: 50000, likes: 900, comentarios: 70, compartidos: 30 },
  ]);
  if (r.error) throw new Error(r.error.message);
});

afterAll(async () => {
  await clienteServicio().from('metrica').delete().like('id', 'METPC%');
});

describe("metricas_por(…, 'cliente')", () => {
  it('superadmin con «Todos los clientes» (null): una fila por cliente con su nombre, de más a menos vistas', async () => {
    const l = await porCliente('cristian@prueba.local', null);
    expect(corto(l)).toEqual([
      [CRIS, 'Cristian Ortiz', 1, 50000],
      [JOHN, 'John · Digital Guidance', 2, 16000],
    ]);
    // Sin red, tipo ni fecha: no son de una publicación.
    expect(l.every((x) => x.red === null && x.tipo === null && x.publicada_en === null)).toBe(true);
  });

  it('suma lo mismo que kpis con «Todos los clientes»', async () => {
    const yo = await entrarComo('cristian@prueba.local');
    const { data, error } = await yo.rpc('kpis', { cliente: null, desde, hasta });
    expect(error).toBeNull();
    const k = (Array.isArray(data) ? data[0] : data) as { vistas: number; likes: number };
    const l = await porCliente('cristian@prueba.local', null);
    expect(l.reduce((s, x) => s + x.vistas, 0)).toBe(Number(k.vistas));
    expect(l.reduce((s, x) => s + x.likes, 0)).toBe(Number(k.likes));
  });

  it('con un cliente elegido, solo su fila', async () => {
    expect(corto(await porCliente('cristian@prueba.local', JOHN))).toEqual([[JOHN, 'John · Digital Guidance', 2, 16000]]);
  });

  it('el admin de John, aun con null, solo ve John', async () => {
    expect(corto(await porCliente('saul@prueba.local', null))).toEqual([[JOHN, 'John · Digital Guidance', 2, 16000]]);
  });

  it('el alcance por rol se respeta: clipper, lo suyo; admin de clippers, lo de sus clippers; sin acceso, nada', async () => {
    expect(corto(await porCliente('mateo@prueba.local', null))).toEqual([[JOHN, 'John · Digital Guidance', 1, 11000]]);
    expect(corto(await porCliente('coord@prueba.local', null))).toEqual([[JOHN, 'John · Digital Guidance', 2, 16000]]);
    expect(corto(await porCliente('ana@prueba.local', null))).toEqual([[CRIS, 'Cristian Ortiz', 1, 50000]]);
    expect(await porCliente('ana@prueba.local', JOHN)).toEqual([]);
  });

  it('el usuario (John) ve su cliente entero', async () => {
    expect(corto(await porCliente('john@prueba.local', null))).toEqual([[JOHN, 'John · Digital Guidance', 2, 16000]]);
  });
});
