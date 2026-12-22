// Funciones del central: invitar, aprobar_solicitud, guardar_clave_zernio y tomar_encargos.
// Llaman al servidor sin la app (Review Focus 5: escalada de rol).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clienteAnonimo, clienteServicio, CONTRASENA_PRUEBA, CRIS, entrarComo, JOHN } from './ayuda.ts';

const ID = {
  coord: '00000000-0000-4000-a000-000000000004',
  mateo: '00000000-0000-4000-a000-000000000005',
  lucia: '00000000-0000-4000-a000-000000000006',
  ana: '00000000-0000-4000-a000-000000000007',
  pacheco: '00000000-0000-4000-a000-000000000003',
};
const marca = `${Date.now()}`;
const correo = (n: string) => `${n}-${marca}@prueba.local`;

const usuariosCreados: string[] = [];
const membresiasCreadas: string[] = [];

async function crearUsuario(email: string): Promise<string> {
  const { data, error } = await clienteServicio().auth.admin.createUser({
    email,
    password: CONTRASENA_PRUEBA,
    email_confirm: true,
  });
  if (error) throw new Error(error.message);
  usuariosCreados.push(data.user!.id);
  return data.user!.id;
}

async function invitar(email: string, quien: string, cliente: string, rol: string) {
  const sb = await entrarComo(quien);
  return sb.rpc('invitar', { email, cliente, rol });
}

afterAll(async () => {
  const sb = clienteServicio();
  for (const id of membresiasCreadas) await sb.from('membresia').delete().eq('id', id);
  for (const id of usuariosCreados) await sb.auth.admin.deleteUser(id);
  await sb.from('solicitud_acceso').delete().like('email', `%-${marca}@prueba.local`);
  await sb.from('conexion_zernio').delete().eq('persona_id', ID.mateo);
});

describe('invitar: quién invita a quién', () => {
  it('saul (admin) invita a un director: al registrarse tiene la membresía y queda activo', async () => {
    const email = correo('director');
    expect((await invitar(email, 'saul@prueba.local', JOHN, 'director')).error).toBeNull();
    const id = await crearUsuario(email);
    const sb = clienteServicio();
    const { data: m } = await sb.from('membresia').select('rol, cliente_id').eq('persona_id', id);
    expect(m).toEqual([{ rol: 'director', cliente_id: JOHN }]);
    const { data: p } = await sb.from('persona').select('estado').eq('id', id).single();
    expect(p!.estado).toBe('activa');
  });

  it('saul invita a una persona que ya existe: membresía creada al momento', async () => {
    expect((await invitar('ana@prueba.local', 'saul@prueba.local', JOHN, 'usuario')).error).toBeNull();
    const { data } = await clienteServicio()
      .from('membresia')
      .select('id, rol')
      .eq('persona_id', ID.ana)
      .eq('cliente_id', JOHN)
      .single();
    expect(data!.rol).toBe('usuario');
    membresiasCreadas.push(data!.id);
  });

  it('saul (admin) no puede invitar a un admin', async () => {
    const r = await invitar(correo('admin'), 'saul@prueba.local', JOHN, 'admin');
    expect(r.error?.code).toBe('42501');
  });

  it('pacheco (director) no puede invitar a un admin_clippers', async () => {
    const r = await invitar(correo('coord'), 'pacheco@prueba.local', JOHN, 'admin_clippers');
    expect(r.error?.code).toBe('42501');
  });

  it('coord (admin_clippers) invita a un clipper y queda como su responsable', async () => {
    const email = correo('clipper');
    expect((await invitar(email, 'coord@prueba.local', JOHN, 'clipper')).error).toBeNull();
    const id = await crearUsuario(email);
    const { data } = await clienteServicio().from('membresia').select('rol, responsable_id, en_prueba').eq('persona_id', id);
    expect(data).toEqual([{ rol: 'clipper', responsable_id: ID.coord, en_prueba: true }]);
  });

  it('mateo (clipper) no invita a nadie; saul no invita en un cliente ajeno', async () => {
    expect((await invitar(correo('x1'), 'mateo@prueba.local', JOHN, 'clipper')).error?.code).toBe('42501');
    expect((await invitar(correo('x2'), 'saul@prueba.local', CRIS, 'clipper')).error?.code).toBe('42501');
  });

  it('nadie da superadmin, ni el superadmin (no es un rol de membresía)', async () => {
    const r = await invitar(correo('super'), 'cristian@prueba.local', JOHN, 'superadmin');
    expect(r.error).not.toBeNull();
  });

  it('cristian (superadmin) invita a un admin', async () => {
    expect((await invitar(correo('admin2'), 'cristian@prueba.local', JOHN, 'admin')).error).toBeNull();
  });
});

describe('solicitud_acceso y aprobar_solicitud', () => {
  let solicitud = '';
  const email = correo('pide');

  beforeAll(async () => {
    await crearUsuario(email);
  });

  it('se pide acceso sin sesión (anon) con el código del enlace del cliente (DECISIONES 3.8)', async () => {
    const codigo = (await (await entrarComo('saul@prueba.local')).rpc('enlace_pedir_acceso', { cliente: JOHN })).data as string;
    const r = await clienteAnonimo().rpc('pedir_acceso', { codigo, email, nombre: 'Pide' });
    expect(r.error).toBeNull();
    const { data } = await clienteServicio().from('solicitud_acceso').select('id').eq('email', email).eq('estado', 'pendiente').single();
    solicitud = data!.id as string;
  });

  it('anon no inserta a mano: ni pendiente, ni aprobada, ni con cliente y rol', async () => {
    const anon = clienteAnonimo();
    const r0 = await anon.from('solicitud_acceso').insert({ email, nombre: 'Pide' });
    expect(r0.error).not.toBeNull();
    const r1 = await anon.from('solicitud_acceso').insert({ email, nombre: 'Pide', estado: 'aprobada' });
    expect(r1.error).not.toBeNull();
    const r2 = await anon.from('solicitud_acceso').insert({ email, nombre: 'Pide', cliente_id: JOHN, rol: 'admin' });
    expect(r2.error).not.toBeNull();
  });

  it('saul no la aprueba a mano con un update', async () => {
    const saul = await entrarComo('saul@prueba.local');
    await saul.from('solicitud_acceso').update({ estado: 'aprobada' }).eq('id', solicitud);
    const { data } = await clienteServicio().from('solicitud_acceso').select('estado').eq('id', solicitud).single();
    expect(data!.estado).toBe('pendiente');
  });

  it('un clipper que llama a aprobar_solicitud recibe 42501', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const r = await mateo.rpc('aprobar_solicitud', { solicitud, cliente: JOHN, rol: 'clipper' });
    expect(r.error?.code).toBe('42501');
  });

  it('saul la aprueba como clipper: solicitud aprobada, membresía creada y persona activa', async () => {
    const saul = await entrarComo('saul@prueba.local');
    const r = await saul.rpc('aprobar_solicitud', { solicitud, cliente: JOHN, rol: 'clipper' });
    expect(r.error).toBeNull();
    const sb = clienteServicio();
    const { data: s } = await sb.from('solicitud_acceso').select('estado').eq('id', solicitud).single();
    expect(s!.estado).toBe('aprobada');
    const { data: p } = await sb.from('persona').select('id, estado').eq('email', email).single();
    expect(p!.estado).toBe('activa');
    const { data: m } = await sb.from('membresia').select('rol').eq('persona_id', p!.id).eq('cliente_id', JOHN);
    expect(m).toEqual([{ rol: 'clipper' }]);
  });

  it('aprobarla otra vez da error', async () => {
    const saul = await entrarComo('saul@prueba.local');
    const r = await saul.rpc('aprobar_solicitud', { solicitud, cliente: JOHN, rol: 'clipper' });
    expect(r.error).not.toBeNull();
  });
});

describe('guardar_clave_zernio (Vault)', () => {
  it('mateo la guarda y solo service_role la lee en claro', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    expect((await mateo.rpc('guardar_clave_zernio', { clave: 'zk_prueba' })).error).toBeNull();
    const sb = clienteServicio();
    const { data, error } = await sb.rpc('leer_clave_zernio', { persona: ID.mateo });
    expect(error).toBeNull();
    expect(data).toBe('zk_prueba');
  });

  it('rotarla cambia el valor sin crear otro secreto', async () => {
    const sb = clienteServicio();
    const antes = (await sb.from('conexion_zernio').select('secreto_id').eq('persona_id', ID.mateo).single()).data!;
    const mateo = await entrarComo('mateo@prueba.local');
    expect((await mateo.rpc('guardar_clave_zernio', { clave: 'zk_nueva' })).error).toBeNull();
    const despues = (await sb.from('conexion_zernio').select('secreto_id').eq('persona_id', ID.mateo).single()).data!;
    expect(despues.secreto_id).toBe(antes.secreto_id);
    expect((await sb.rpc('leer_clave_zernio', { persona: ID.mateo })).data).toBe('zk_nueva');
  });

  it('con la sesión de mateo, conexion_zernio da 0 filas y leer_clave_zernio no se puede llamar', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const { data } = await mateo.from('conexion_zernio').select('*');
    expect(data ?? []).toEqual([]);
    const r = await mateo.rpc('leer_clave_zernio', { persona: ID.mateo });
    expect(r.error).not.toBeNull();
    expect(r.data).toBeNull();
  });

  it('sin sesión no se guarda ninguna clave', async () => {
    const r = await clienteAnonimo().rpc('guardar_clave_zernio', { clave: 'zk_anon' });
    expect(r.error).not.toBeNull();
  });
});

describe('tomar_encargos', () => {
  let encargo = '';

  beforeAll(async () => {
    await clienteServicio().from('encargo').delete().in('ejecuta', [ID.mateo, ID.lucia]);
  });

  it('pacheco crea un encargo para mateo', async () => {
    const pacheco = await entrarComo('pacheco@prueba.local');
    encargo = `01JENCARGOTOMAR${marca}`.slice(0, 26);
    const r = await pacheco.from('encargo').insert({
      id: encargo,
      cliente_id: JOHN,
      pedido_por: ID.pacheco,
      ejecuta: ID.mateo,
      tipo: 'publicar',
      datos: { version_id: 'v1' },
    });
    expect(r.error).toBeNull();
  });

  it('lucía no lo toma', async () => {
    const lucia = await entrarComo('lucia@prueba.local');
    const { data, error } = await lucia.rpc('tomar_encargos');
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('mateo lo toma una vez y queda en_curso; la segunda llamada no devuelve nada', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const primera = await mateo.rpc('tomar_encargos');
    expect(primera.error).toBeNull();
    expect(primera.data).toHaveLength(1);
    expect(primera.data[0]).toMatchObject({ id: encargo, estado: 'en_curso', tipo: 'publicar' });
    const segunda = await mateo.rpc('tomar_encargos');
    expect(segunda.data).toEqual([]);
    await clienteServicio().from('encargo').delete().eq('id', encargo);
  });
});
