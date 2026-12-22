// Logs que no se pueden falsear (hallazgo de la auditoría del 16-dic) contra el Supabase LOCAL.
// Antes, `actividad_crear` y `error_app_crear` solo pedían persona_id = auth.uid(): cualquiera podía escribir una línea
// en un cliente ajeno, con el rol que quisiera y con el nombre de una clave del MCP.
// Ahora: el cliente (si lo hay) es uno donde quien escribe tiene membresía (o es superadmin); el rol lo pone el servidor
// (rol_en del cliente); clave_nombre solo lo pone service_role (el MCP); quien solo admite los canales conocidos.
import { afterAll, describe, expect, it } from 'vitest';
import { clienteServicio, CRIS, entrarComo, JOHN } from './ayuda.ts';

const ID = {
  cristian: '00000000-0000-4000-a000-000000000001',
  pacheco: '00000000-0000-4000-a000-000000000003',
  mateo: '00000000-0000-4000-a000-000000000005',
};

const creados: { tabla: string; id: string }[] = [];
afterAll(async () => {
  const sb = clienteServicio();
  for (const { tabla, id } of creados.reverse()) await sb.from(tabla).delete().eq('id', id);
});

function nuevoId(prefijo: string): string {
  return `${prefijo}${Date.now()}${Math.floor(Math.random() * 1e6)}`.slice(0, 26).padEnd(26, '0');
}

async function actividad(id: string) {
  const { data, error } = await clienteServicio().from('actividad').select('cliente_id, persona_id, rol, quien, clave_nombre').eq('id', id).single();
  if (error) throw new Error(error.message);
  return data;
}

const linea = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  cliente_id: JOHN,
  persona_id: ID.mateo,
  quien: 'persona',
  tipo: 'publicar',
  donde: 'app',
  resultado: 'ok',
  ...extra,
});

describe('actividad: nadie escribe en un cliente ajeno ni se pone otro rol', () => {
  it('mateo (clipper de John) no escribe en Cristian, ni con insert ni con el upsert de la bandeja', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const r1 = await mateo.from('actividad').insert(linea(nuevoId('01JLOGAJENO'), { cliente_id: CRIS }));
    expect(r1.error?.code).toBe('42501');
    const r2 = await mateo.from('actividad').upsert(linea(nuevoId('01JLOGAJENU'), { cliente_id: CRIS }), { ignoreDuplicates: true });
    expect(r2.error?.code).toBe('42501');
  });

  it('el rol lo pone el servidor y clave_nombre se borra: mateo no se hace pasar por superadmin ni por una clave del MCP', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const id = nuevoId('01JLOGROL');
    const r = await mateo.from('actividad').upsert(linea(id, { rol: 'superadmin', clave_nombre: 'Clave de Cristian' }), { ignoreDuplicates: true });
    expect(r.error).toBeNull();
    creados.push({ tabla: 'actividad', id });
    expect(await actividad(id)).toEqual({ cliente_id: JOHN, persona_id: ID.mateo, rol: 'clipper', quien: 'persona', clave_nombre: null });
  });

  it('quien: los canales conocidos se respetan (claude_cli, como la app con el CLI); un nombre inventado queda en «persona»', async () => {
    const pacheco = await entrarComo('pacheco@prueba.local');
    const cli = nuevoId('01JLOGCLI');
    expect((await pacheco.from('actividad').insert(linea(cli, { persona_id: ID.pacheco, quien: 'claude_cli' }))).error).toBeNull();
    creados.push({ tabla: 'actividad', id: cli });
    expect(await actividad(cli)).toMatchObject({ rol: 'director', quien: 'claude_cli' });
    const falso = nuevoId('01JLOGFALSO');
    expect((await pacheco.from('actividad').insert(linea(falso, { persona_id: ID.pacheco, quien: 'Cristian (superadmin)' }))).error).toBeNull();
    creados.push({ tabla: 'actividad', id: falso });
    expect(await actividad(falso)).toMatchObject({ rol: 'director', quien: 'persona' });
  });

  it('sin cliente: mateo queda sin rol; el superadmin, como superadmin; y el superadmin escribe en cualquier cliente', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const sinCliente = nuevoId('01JLOGNULL');
    expect((await mateo.from('actividad').insert(linea(sinCliente, { cliente_id: null, rol: 'admin' }))).error).toBeNull();
    creados.push({ tabla: 'actividad', id: sinCliente });
    expect(await actividad(sinCliente)).toMatchObject({ cliente_id: null, rol: null });

    const cristian = await entrarComo('cristian@prueba.local');
    const enCris = nuevoId('01JLOGCRIS');
    expect((await cristian.from('actividad').insert(linea(enCris, { cliente_id: CRIS, persona_id: ID.cristian, rol: null }))).error).toBeNull();
    creados.push({ tabla: 'actividad', id: enCris });
    expect(await actividad(enCris)).toMatchObject({ cliente_id: CRIS, rol: 'superadmin' });
    const cristianSin = nuevoId('01JLOGCRISN');
    expect((await cristian.from('actividad').insert(linea(cristianSin, { cliente_id: null, persona_id: ID.cristian }))).error).toBeNull();
    creados.push({ tabla: 'actividad', id: cristianSin });
    expect(await actividad(cristianSin)).toMatchObject({ rol: 'superadmin' });
  });

  it('service_role (el MCP) sí pone rol, quien y clave_nombre tal cual', async () => {
    const id = nuevoId('01JLOGMCP');
    const r = await clienteServicio()
      .from('actividad')
      .insert(linea(id, { persona_id: ID.pacheco, rol: 'director', quien: 'claude_mcp', clave_nombre: 'Portátil de Pacheco', donde: 'mcp' }));
    expect(r.error).toBeNull();
    creados.push({ tabla: 'actividad', id });
    expect(await actividad(id)).toEqual({ cliente_id: JOHN, persona_id: ID.pacheco, rol: 'director', quien: 'claude_mcp', clave_nombre: 'Portátil de Pacheco' });
  });
});

describe('error_app: solo en un cliente propio', () => {
  it('mateo anota un error en John y sin cliente; en Cristian, no', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const error = (id: string, cliente_id: string | null) => ({ id, cliente_id, persona_id: ID.mateo, sitio: 'publicar', texto: 'falló' });
    const enJohn = nuevoId('01JERRJOHN');
    expect((await mateo.from('error_app').upsert(error(enJohn, JOHN), { ignoreDuplicates: true })).error).toBeNull();
    creados.push({ tabla: 'error_app', id: enJohn });
    const sin = nuevoId('01JERRNULL');
    expect((await mateo.from('error_app').insert(error(sin, null))).error).toBeNull();
    creados.push({ tabla: 'error_app', id: sin });
    expect((await mateo.from('error_app').insert(error(nuevoId('01JERRCRIS'), CRIS))).error?.code).toBe('42501');
    expect((await mateo.from('error_app').upsert(error(nuevoId('01JERRCRISU'), CRIS), { ignoreDuplicates: true })).error?.code).toBe('42501');
  });

  it('el superadmin anota en cualquier cliente', async () => {
    const cristian = await entrarComo('cristian@prueba.local');
    const id = nuevoId('01JERRSUPER');
    expect((await cristian.from('error_app').insert({ id, cliente_id: JOHN, persona_id: ID.cristian, sitio: 'x', texto: 'y' })).error).toBeNull();
    creados.push({ tabla: 'error_app', id });
  });
});
