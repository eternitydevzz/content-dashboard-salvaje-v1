import { describe, expect, it } from 'vitest';
import { clienteServicio, entrarComo, JOHN } from './ayuda.ts';

async function rolEn(email: string, cliente: string): Promise<string | null> {
  const sb = await entrarComo(email);
  const { data, error } = await sb.rpc('rol_en', { cliente });
  if (error) throw new Error(error.message);
  return data as string | null;
}

describe('esquema base y funciones de rol', () => {
  it('rol_en da director a pacheco en John', async () => {
    expect(await rolEn('pacheco@prueba.local', JOHN)).toBe('director');
  });

  it('rol_en da superadmin a cristian en John', async () => {
    expect(await rolEn('cristian@prueba.local', JOHN)).toBe('superadmin');
  });

  it('rol_en da null a ana en John (es de Cristian)', async () => {
    expect(await rolEn('ana@prueba.local', JOHN)).toBeNull();
  });

  it('es_superadmin solo es cierto para cristian', async () => {
    const cris = await entrarComo('cristian@prueba.local');
    const saul = await entrarComo('saul@prueba.local');
    expect((await cris.rpc('es_superadmin')).data).toBe(true);
    expect((await saul.rpc('es_superadmin')).data).toBe(false);
  });

  it('la semilla deja a las 8 personas activas y solo cristian superadmin', async () => {
    const semilla = ['cristian', 'saul', 'pacheco', 'coord', 'mateo', 'lucia', 'ana', 'john'].map((n) => `${n}@prueba.local`);
    const { data, error } = await clienteServicio()
      .from('persona')
      .select('email, estado, es_superadmin')
      .in('email', semilla);
    expect(error).toBeNull();
    expect(data).toHaveLength(8);
    expect(data!.every((p) => p.estado === 'activa')).toBe(true);
    expect(data!.filter((p) => p.es_superadmin).map((p) => p.email)).toEqual(['cristian@prueba.local']);
  });

  it('un usuario nuevo de auth crea su persona pendiente', async () => {
    const sb = clienteServicio();
    const email = `nuevo-${Date.now()}@prueba.local`;
    const { data, error } = await sb.auth.admin.createUser({ email, password: 'prueba-1234', email_confirm: true });
    expect(error).toBeNull();
    const { data: persona } = await sb.from('persona').select('estado, email').eq('id', data.user!.id).single();
    expect(persona).toEqual({ estado: 'pendiente', email });
    await sb.auth.admin.deleteUser(data.user!.id);
  });

  it('subir dos veces la misma publicacion (mismo id) deja una fila', async () => {
    const sb = clienteServicio();
    const { data: cuenta } = await sb
      .from('cuenta_social')
      .select('id')
      .eq('cliente_id', JOHN)
      .limit(1)
      .single();
    const { data: mateo } = await sb.from('persona').select('id').eq('email', 'mateo@prueba.local').single();
    const fila = {
      id: '01JPUBLICACIONESQUEMA000001',
      cliente_id: JOHN,
      cuenta_social_id: cuenta!.id,
      persona_id: mateo!.id,
      version_id: '01JVERSIONESQUEMA0000000001',
      huella_dhash: 'ffff0000ffff0000',
      tipo: 'feed',
      estado: 'publicada',
    };
    expect((await sb.from('publicacion').upsert(fila)).error).toBeNull();
    expect((await sb.from('publicacion').upsert({ ...fila, estado: 'publicada' })).error).toBeNull();
    const { count } = await sb.from('publicacion').select('id', { count: 'exact', head: true }).eq('id', fila.id);
    expect(count).toBe(1);
    await sb.from('publicacion').delete().eq('id', fila.id);
  });

  it('membresia no admite superadmin como rol', async () => {
    const sb = clienteServicio();
    const { data: ana } = await sb.from('persona').select('id').eq('email', 'ana@prueba.local').single();
    const { error } = await sb
      .from('membresia')
      .insert({ id: '01JMEMBRESIAMALA0000000000', persona_id: ana!.id, cliente_id: JOHN, rol: 'superadmin' });
    expect(error?.code).toBe('23514');
  });

  it('ajuste_global tiene la fila global con los valores por defecto', async () => {
    const { data } = await clienteServicio().from('ajuste_global').select('*').eq('id', 'global').single();
    expect(data).toMatchObject({
      tarifa_por_mil: 1,
      umbral_pegando: 10000,
      meta_clips_dia: 5,
      meta_trials_dia: 10,
      ubicacion_modo: 'por_cuenta',
      trials_cuentan_pago: true,
    });
  });
});
