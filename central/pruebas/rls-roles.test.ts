// RLS de los 6 roles: cada prueba entra con una persona de la semilla y llama al servidor
// sin pasar por la app. Es la fuente de verdad de la tabla RLS del contrato.
import { afterAll, describe, expect, it } from 'vitest';
import { clienteServicio, CRIS, entrarComo, JOHN } from './ayuda.ts';

const ID = {
  cristian: '00000000-0000-4000-a000-000000000001',
  saul: '00000000-0000-4000-a000-000000000002',
  pacheco: '00000000-0000-4000-a000-000000000003',
  coord: '00000000-0000-4000-a000-000000000004',
  mateo: '00000000-0000-4000-a000-000000000005',
  lucia: '00000000-0000-4000-a000-000000000006',
  ana: '00000000-0000-4000-a000-000000000007',
  john: '00000000-0000-4000-a000-000000000008',
};
const CUENTA_MATEO = '01JCUENTAJOHNMATEO0000000';
const CUENTA_LUCIA = '01JCUENTAJOHNLUCIA0000000';
const CUENTA_OFICIAL = '01JCUENTAJOHNOFICIAL00000';

const creados: { tabla: string; id: string }[] = [];
afterAll(async () => {
  const sb = clienteServicio();
  for (const { tabla, id } of creados.reverse()) await sb.from(tabla).delete().eq('id', id);
  await sb.from('ajuste_global').update({ meta_clips_dia: 5 }).eq('id', 'global');
});

function nuevoId(prefijo: string): string {
  return `${prefijo}${Date.now()}${Math.floor(Math.random() * 1e6)}`.slice(0, 26).padEnd(26, '0');
}

async function ids(email: string, tabla: string, filtro?: (q: any) => any): Promise<string[]> {
  const sb = await entrarComo(email);
  let q = sb.from(tabla).select('id');
  if (filtro) q = filtro(q);
  const { data, error } = await q;
  if (error) throw new Error(`${tabla} como ${email}: ${error.message}`);
  return (data ?? []).map((f: { id: string }) => f.id).sort();
}

describe('cliente', () => {
  it('cada persona ve solo sus clientes; el superadmin, todos', async () => {
    expect(await ids('ana@prueba.local', 'cliente')).toEqual([CRIS]);
    expect(await ids('mateo@prueba.local', 'cliente')).toEqual([JOHN]);
    expect(await ids('cristian@prueba.local', 'cliente')).toEqual([CRIS, JOHN].sort());
  });

  it('solo el superadmin crea clientes', async () => {
    const id = nuevoId('01JCLIENTEPRUEBA');
    const saul = await entrarComo('saul@prueba.local');
    expect((await saul.from('cliente').insert({ id, nombre: 'No' })).error).not.toBeNull();
    const cris = await entrarComo('cristian@prueba.local');
    expect((await cris.from('cliente').insert({ id, nombre: 'Sí' })).error).toBeNull();
    creados.push({ tabla: 'cliente', id });
  });

  it('el admin edita su cliente y el director no', async () => {
    const saul = await entrarComo('saul@prueba.local');
    const pacheco = await entrarComo('pacheco@prueba.local');
    const r1 = await pacheco.from('cliente').update({ logo_url: 'x' }).eq('id', JOHN).select('id');
    expect(r1.data ?? []).toHaveLength(0);
    const r2 = await saul.from('cliente').update({ logo_url: 'https://logo' }).eq('id', JOHN).select('id');
    expect(r2.data).toHaveLength(1);
    await clienteServicio().from('cliente').update({ logo_url: null }).eq('id', JOHN);
  });
});

describe('membresia', () => {
  it('el clipper ve solo la suya; el admin_clippers ve las de su cliente', async () => {
    expect(await ids('mateo@prueba.local', 'membresia')).toEqual(['01JMEMBMATEO0000000000000']);
    const deCoord = await ids('coord@prueba.local', 'membresia');
    expect(deCoord).toContain('01JMEMBLUCIA0000000000000');
    expect(deCoord).not.toContain('01JMEMBANA000000000000000');
  });

  it('nadie escribe membresías a mano, ni el admin', async () => {
    const saul = await entrarComo('saul@prueba.local');
    const { error } = await saul
      .from('membresia')
      .insert({ id: nuevoId('01JMEMB'), persona_id: ID.ana, cliente_id: JOHN, rol: 'admin' });
    expect(error).not.toBeNull();
    const r = await saul.from('membresia').update({ rol: 'admin' }).eq('id', '01JMEMBMATEO0000000000000').select('id');
    expect(r.data ?? []).toHaveLength(0);
  });
});

describe('cuenta_social', () => {
  it('ana (clipper de Cristian) no ve ninguna cuenta de John', async () => {
    expect(await ids('ana@prueba.local', 'cuenta_social', (q) => q.eq('cliente_id', JOHN))).toEqual([]);
  });

  it('mateo ve solo sus cuentas y las compartidas de John', async () => {
    expect(await ids('mateo@prueba.local', 'cuenta_social')).toEqual([CUENTA_MATEO, CUENTA_OFICIAL].sort());
  });

  it('el director y el usuario ven todas las cuentas de John', async () => {
    const todas = [CUENTA_MATEO, CUENTA_LUCIA, CUENTA_OFICIAL].sort();
    expect(await ids('pacheco@prueba.local', 'cuenta_social')).toEqual(todas);
    expect(await ids('john@prueba.local', 'cuenta_social')).toEqual(todas);
  });

  it('mateo no inserta una cuenta con otro clipper_id, pero sí con el suyo', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const base = { cliente_id: JOHN, red: 'youtube', usuario: 'canal' };
    const mal = await mateo.from('cuenta_social').insert({ ...base, id: nuevoId('01JCUENTAMAL'), clipper_id: ID.lucia });
    expect(mal.error).not.toBeNull();
    const id = nuevoId('01JCUENTABIEN');
    const bien = await mateo.from('cuenta_social').insert({ ...base, id, clipper_id: ID.mateo });
    expect(bien.error).toBeNull();
    creados.push({ tabla: 'cuenta_social', id });
  });

  it('el admin_clippers da de alta cuentas de su cliente', async () => {
    const coord = await entrarComo('coord@prueba.local');
    const id = nuevoId('01JCUENTACOORD');
    const r = await coord
      .from('cuenta_social')
      .insert({ id, cliente_id: JOHN, red: 'facebook', usuario: 'pagina', clipper_id: ID.lucia });
    expect(r.error).toBeNull();
    creados.push({ tabla: 'cuenta_social', id });
  });

  it('john (usuario) no inserta cuentas', async () => {
    const john = await entrarComo('john@prueba.local');
    const r = await john
      .from('cuenta_social')
      .insert({ id: nuevoId('01JCUENTAJOHNU'), cliente_id: JOHN, red: 'instagram', usuario: 'x' });
    expect(r.error).not.toBeNull();
  });
});

describe('publicacion y evento_clip', () => {
  it('ana no ve ninguna publicación de John', async () => {
    expect(await ids('ana@prueba.local', 'publicacion', (q) => q.eq('cliente_id', JOHN))).toEqual([]);
  });

  it('mateo ve solo las suyas; john (usuario) ve todas las de John', async () => {
    expect(await ids('mateo@prueba.local', 'publicacion')).toEqual(['01JPUBJOHNMATEO000000000']);
    expect(await ids('john@prueba.local', 'publicacion')).toEqual(
      ['01JPUBJOHNMATEO000000000', '01JPUBJOHNLUCIA000000000'].sort(),
    );
  });

  it('john (usuario) no inserta publicaciones', async () => {
    const john = await entrarComo('john@prueba.local');
    const r = await john.from('publicacion').insert({
      id: nuevoId('01JPUBJOHNU'),
      cliente_id: JOHN,
      cuenta_social_id: CUENTA_OFICIAL,
      persona_id: ID.john,
      version_id: 'v',
      huella_dhash: 'h',
      tipo: 'feed',
      estado: 'publicada',
    });
    expect(r.error).not.toBeNull();
  });

  // T6 (20261218001200): mateo está en prueba y ya no publica directo (lo cubre seguridad.test.ts); la prueba pasa a
  // lucía, clipper con check. El estado inventado ('x') ya no se acepta: solo pendiente, publicada o fallida (22023).
  it('lucía inserta la suya y no una a nombre de mateo; repetir el upsert no duplica; un estado inventado no entra', async () => {
    const lucia = await entrarComo('lucia@prueba.local');
    const fila = {
      cliente_id: JOHN,
      cuenta_social_id: CUENTA_LUCIA,
      version_id: 'v1',
      huella_dhash: 'h1',
      tipo: 'feed',
      estado: 'publicada',
    };
    const ajena = await lucia.from('publicacion').insert({ ...fila, id: nuevoId('01JPUBAJENA'), persona_id: ID.mateo });
    expect(ajena.error).not.toBeNull();
    const id = nuevoId('01JPUBLUCIA');
    expect((await lucia.from('publicacion').upsert({ ...fila, id, persona_id: ID.lucia })).error).toBeNull();
    creados.push({ tabla: 'publicacion', id });
    expect((await lucia.from('publicacion').upsert({ ...fila, id, persona_id: ID.lucia })).error).toBeNull();
    expect((await lucia.from('publicacion').upsert({ ...fila, id, persona_id: ID.lucia, estado: 'x' })).error?.code).toBe('22023');
    const { count } = await clienteServicio().from('publicacion').select('id', { count: 'exact', head: true }).eq('id', id);
    expect(count).toBe(1);
  });

  it('evento_clip: mateo registra el suyo, john no puede y ana no ve los de John', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const id = nuevoId('01JEVENTO');
    const r = await mateo
      .from('evento_clip')
      .insert({ id, cliente_id: JOHN, persona_id: ID.mateo, clip_id: 'c1', tipo: 'editado' });
    expect(r.error).toBeNull();
    creados.push({ tabla: 'evento_clip', id });
    const john = await entrarComo('john@prueba.local');
    const rj = await john
      .from('evento_clip')
      .insert({ id: nuevoId('01JEVENTOJ'), cliente_id: JOHN, persona_id: ID.john, clip_id: 'c', tipo: 'subido' });
    expect(rj.error).not.toBeNull();
    expect(await ids('john@prueba.local', 'evento_clip')).toContain(id);
    expect(await ids('ana@prueba.local', 'evento_clip')).not.toContain(id);
  });
});

describe('bruto_enlace', () => {
  it('pacheco comparte un bruto: los de John lo ven, ana no; john (usuario) también comparte (V2-FR-029)', async () => {
    const pacheco = await entrarComo('pacheco@prueba.local');
    const id = nuevoId('01JBRUTO');
    const r = await pacheco
      .from('bruto_enlace')
      .insert({ id, cliente_id: JOHN, persona_id: ID.pacheco, url: 'https://drive.google.com/x' });
    expect(r.error).toBeNull();
    creados.push({ tabla: 'bruto_enlace', id });
    expect(await ids('mateo@prueba.local', 'bruto_enlace')).toContain(id);
    expect(await ids('ana@prueba.local', 'bruto_enlace')).not.toContain(id);
    const john = await entrarComo('john@prueba.local');
    const idJohn = nuevoId('01JBRUTOJ');
    const rj = await john
      .from('bruto_enlace')
      .insert({ id: idJohn, cliente_id: JOHN, persona_id: ID.john, url: 'https://x' });
    expect(rj.error).toBeNull();
    creados.push({ tabla: 'bruto_enlace', id: idJohn });
    expect(await ids('mateo@prueba.local', 'bruto_enlace')).toContain(idJohn);
    // Pero a su nombre y en su cliente: ni a nombre de otro ni en un cliente ajeno.
    const rOtro = await john
      .from('bruto_enlace')
      .insert({ id: nuevoId('01JBRUTOJO'), cliente_id: JOHN, persona_id: ID.pacheco, url: 'https://x' });
    expect(rOtro.error).not.toBeNull();
    const rAjeno = await john
      .from('bruto_enlace')
      .insert({ id: nuevoId('01JBRUTOJC'), cliente_id: CRIS, persona_id: ID.john, url: 'https://x' });
    expect(rAjeno.error).not.toBeNull();
  });
});

describe('metrica', () => {
  // T6 (20261218001000): las métricas solo las escribe el servicio (la lectura horaria); antes el dueño podía inflar
  // su pago. Ni el dueño de la publicación ni otro clipper; la lectura por roles sigue igual.
  it('solo el servicio escribe métricas: el dueño de la publicación y otro clipper no; el usuario las lee', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const lucia = await entrarComo('lucia@prueba.local');
    const base = { publicacion_id: '01JPUBJOHNMATEO000000000', leida_en: new Date().toISOString(), vistas: 10, likes: 1, comentarios: 0, compartidos: 0 };
    expect((await lucia.from('metrica').insert({ ...base, id: nuevoId('01JMETLUCIA') })).error?.code).toBe('42501');
    expect((await mateo.from('metrica').insert({ ...base, id: nuevoId('01JMETMATEO') })).error?.code).toBe('42501');
    const id = nuevoId('01JMETSERVI');
    expect((await clienteServicio().from('metrica').insert({ ...base, id })).error).toBeNull();
    creados.push({ tabla: 'metrica', id });
    expect(await ids('john@prueba.local', 'metrica')).toContain(id);
    expect(await ids('mateo@prueba.local', 'metrica')).toContain(id);
    expect(await ids('lucia@prueba.local', 'metrica')).not.toContain(id);
    expect(await ids('ana@prueba.local', 'metrica')).not.toContain(id);
  });
});

describe('encargo', () => {
  it('john (usuario) no crea encargos; pacheco (director) sí', async () => {
    const john = await entrarComo('john@prueba.local');
    const base = { cliente_id: JOHN, ejecuta: ID.mateo, tipo: 'publicar', datos: {} };
    expect((await john.from('encargo').insert({ ...base, id: nuevoId('01JENCJOHN'), pedido_por: ID.john })).error).not.toBeNull();
    const pacheco = await entrarComo('pacheco@prueba.local');
    const id = nuevoId('01JENCPACHECO');
    expect((await pacheco.from('encargo').insert({ ...base, id, pedido_por: ID.pacheco })).error).toBeNull();
    creados.push({ tabla: 'encargo', id });
  });

  it('el clipper solo se encarga cosas a sí mismo', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const base = { cliente_id: JOHN, pedido_por: ID.mateo, tipo: 'crear_versiones', datos: {} };
    expect((await mateo.from('encargo').insert({ ...base, id: nuevoId('01JENCMAL'), ejecuta: ID.lucia })).error).not.toBeNull();
    const id = nuevoId('01JENCMATEO');
    expect((await mateo.from('encargo').insert({ ...base, id, ejecuta: ID.mateo })).error).toBeNull();
    creados.push({ tabla: 'encargo', id });
  });

  it('mateo actualiza el estado de su encargo y no el de otro', async () => {
    const sb = clienteServicio();
    const suyo = nuevoId('01JENCSUYO');
    const otro = nuevoId('01JENCOTRO');
    const base = { cliente_id: JOHN, pedido_por: ID.pacheco, tipo: 'publicar', datos: {} };
    await sb.from('encargo').insert([
      { ...base, id: suyo, ejecuta: ID.mateo },
      { ...base, id: otro, ejecuta: ID.lucia },
    ]);
    creados.push({ tabla: 'encargo', id: suyo }, { tabla: 'encargo', id: otro });
    const mateo = await entrarComo('mateo@prueba.local');
    const r1 = await mateo.from('encargo').update({ estado: 'hecho' }).eq('id', suyo).select('id, estado');
    expect(r1.data).toEqual([{ id: suyo, estado: 'hecho' }]);
    const r2 = await mateo.from('encargo').update({ estado: 'hecho' }).eq('id', otro).select('id');
    expect(r2.data ?? []).toHaveLength(0);
    const { data } = await sb.from('encargo').select('estado').eq('id', otro).single();
    expect(data!.estado).toBe('pendiente');
  });

  it('quien ejecuta no puede cambiar a quién va el encargo', async () => {
    const sb = clienteServicio();
    const id = nuevoId('01JENCCAMBIO');
    await sb.from('encargo').insert({ id, cliente_id: JOHN, pedido_por: ID.pacheco, ejecuta: ID.mateo, tipo: 'publicar', datos: {} });
    creados.push({ tabla: 'encargo', id });
    const mateo = await entrarComo('mateo@prueba.local');
    const r = await mateo.from('encargo').update({ ejecuta: ID.lucia }).eq('id', id);
    expect(r.error).not.toBeNull();
  });

  it('lucía no ve los encargos de mateo; saul (admin) sí', async () => {
    const deMateo = await ids('mateo@prueba.local', 'encargo');
    expect(deMateo.length).toBeGreaterThan(0);
    const deLucia = await ids('lucia@prueba.local', 'encargo');
    const deSaul = await ids('saul@prueba.local', 'encargo');
    for (const id of deMateo) {
      expect(deSaul).toContain(id);
    }
    const { data } = await clienteServicio().from('encargo').select('id').eq('ejecuta', ID.mateo);
    for (const { id } of data ?? []) expect(deLucia).not.toContain(id);
  });
});

describe('actividad y error_app', () => {
  it('saul (admin) lee la actividad de John y no la de Cristian', async () => {
    const vistos = await ids('saul@prueba.local', 'actividad');
    expect(vistos).toContain('01JACTJOHN00000000000000');
    expect(vistos).not.toContain('01JACTCRIS00000000000000');
  });

  it('pacheco (director) no lee la actividad de otros; cristian lee toda', async () => {
    expect(await ids('pacheco@prueba.local', 'actividad')).toEqual([]);
    const todo = await ids('cristian@prueba.local', 'actividad');
    expect(todo).toEqual(expect.arrayContaining(['01JACTJOHN00000000000000', '01JACTCRIS00000000000000']));
  });

  it('cualquiera autenticado inserta la suya, no a nombre de otro; repetir no duplica', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const id = nuevoId('01JACTMATEO');
    const fila = { id, cliente_id: JOHN, persona_id: ID.mateo, quien: 'Mateo', tipo: 'entrar', donde: 'app', resultado: 'ok' };
    expect((await mateo.from('actividad').upsert(fila, { ignoreDuplicates: true })).error).toBeNull();
    expect((await mateo.from('actividad').upsert(fila, { ignoreDuplicates: true })).error).toBeNull();
    creados.push({ tabla: 'actividad', id });
    const ajena = await mateo.from('actividad').insert({ ...fila, id: nuevoId('01JACTAJENA'), persona_id: ID.lucia });
    expect(ajena.error).not.toBeNull();
    const { count } = await clienteServicio().from('actividad').select('id', { count: 'exact', head: true }).eq('id', id);
    expect(count).toBe(1);
  });

  it('error_app: mateo lo envía y ve el suyo, saul lo lee, ana y lucía no', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const id = nuevoId('01JERRMATEO');
    const r = await mateo.from('error_app').insert({ id, cliente_id: JOHN, persona_id: ID.mateo, sitio: 'publicar', texto: 'falló' });
    expect(r.error).toBeNull();
    creados.push({ tabla: 'error_app', id });
    expect(await ids('saul@prueba.local', 'error_app')).toContain(id);
    expect(await ids('ana@prueba.local', 'error_app')).not.toContain(id);
    expect(await ids('mateo@prueba.local', 'error_app')).toEqual([id]);
    expect(await ids('lucia@prueba.local', 'error_app')).not.toContain(id);
  });
});

describe('ajuste_global y conexion_zernio', () => {
  it('todos los autenticados leen ajuste_global', async () => {
    expect(await ids('john@prueba.local', 'ajuste_global')).toEqual(['global']);
  });

  it('solo cristian actualiza ajuste_global', async () => {
    const saul = await entrarComo('saul@prueba.local');
    const r1 = await saul.from('ajuste_global').update({ meta_clips_dia: 99 }).eq('id', 'global').select('id');
    expect(r1.data ?? []).toHaveLength(0);
    const cris = await entrarComo('cristian@prueba.local');
    const r2 = await cris.from('ajuste_global').update({ meta_clips_dia: 7 }).eq('id', 'global').select('meta_clips_dia');
    expect(r2.data).toEqual([{ meta_clips_dia: 7 }]);
  });

  it('nadie autenticado lee conexion_zernio, ni el superadmin', async () => {
    await clienteServicio()
      .from('conexion_zernio')
      .upsert({ id: '01JCONEXIONPRUEBA000000000', persona_id: ID.lucia, secreto_id: '00000000-0000-4000-b000-000000000001' });
    creados.push({ tabla: 'conexion_zernio', id: '01JCONEXIONPRUEBA000000000' });
    for (const email of ['lucia@prueba.local', 'cristian@prueba.local']) {
      const sb = await entrarComo(email);
      const { data } = await sb.from('conexion_zernio').select('id');
      expect(data ?? []).toEqual([]);
    }
  });
});

describe('persona y escalada', () => {
  it('nadie se hace superadmin a sí mismo', async () => {
    const saul = await entrarComo('saul@prueba.local');
    const r = await saul.from('persona').update({ es_superadmin: true }).eq('id', ID.saul);
    expect(r.error).not.toBeNull();
    const { data } = await clienteServicio().from('persona').select('es_superadmin').eq('id', ID.saul).single();
    expect(data!.es_superadmin).toBe(false);
  });

  it('cada uno cambia su nombre', async () => {
    const lucia = await entrarComo('lucia@prueba.local');
    const r = await lucia.from('persona').update({ nombre: 'Lucía P.' }).eq('id', ID.lucia).select('nombre');
    expect(r.data).toEqual([{ nombre: 'Lucía P.' }]);
    await clienteServicio().from('persona').update({ nombre: 'Lucía' }).eq('id', ID.lucia);
  });

  it('ana no ve a las personas de John; saul sí', async () => {
    expect(await ids('ana@prueba.local', 'persona')).toEqual([ID.ana]);
    expect(await ids('saul@prueba.local', 'persona')).toEqual(expect.arrayContaining([ID.mateo, ID.john]));
    expect(await ids('saul@prueba.local', 'persona')).not.toContain(ID.ana);
  });

  it('anon no lee nada', async () => {
    const { clienteAnonimo } = await import('./ayuda.ts');
    const anon = clienteAnonimo();
    for (const tabla of ['persona', 'cliente', 'publicacion', 'solicitud_acceso']) {
      const { data } = await anon.from(tabla).select('id');
      expect(data ?? []).toEqual([]);
    }
  });
});
