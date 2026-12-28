// Mejora 1 del informe de R3-11 (docs/INFORME-R3-11.md §4): antes de un Trial Reel, mirar los seguidores. Forma sacada de
// docs.zernio.com/v2/accounts/list-accounts (28-dic): GET /v2/accounts → { data: Account[], pagination }; followersCount y
// followersLastUpdated solo con acceso a analíticas.
import { describe, expect, it } from 'vitest';
import { crearClienteZernio } from './cliente';
import { fetchFalso } from '../comun/fetch-falso';
import type { Grabada } from '../comun/http';

const CLAVE = 'clave-de-prueba-no-real-0000';
const cliente = (responder: (metodo: string, url: URL) => Grabada) => {
  const f = fetchFalso(responder);
  return { c: crearClienteZernio({ fetch: f.fetch, simular: false, clave: () => CLAVE }), llamadas: f.llamadas };
};
const g = (cuerpo: unknown, status = 200): Grabada => ({ _origen: 'prueba', status, cuerpo });
const FIN = { nextCursor: null, hasMore: false };
const CUENTAS = {
  data: [
    { id: 'otra', platform: 'instagram', username: 'otra', followersCount: 5000 },
    { id: 'mia', platform: 'instagram', username: 'coralialabs', followersCount: 87, followersLastUpdated: '2026-12-14T06:00:00Z' },
  ],
  pagination: FIN,
};

describe('Zernio · seguidores de una cuenta', () => {
  it('seguidoresDeCuenta hace GET /v2/accounts?platform=instagram y devuelve los de esa cuenta', async () => {
    const { c, llamadas } = cliente(() => g(CUENTAS));
    expect(await c.seguidoresDeCuenta('mia')).toEqual({ seguidores: 87, actualizado_en: '2026-12-14T06:00:00Z' });
    expect(llamadas[0].metodo).toBe('GET');
    expect(llamadas[0].url.pathname).toBe('/v2/accounts');
    expect(llamadas[0].url.searchParams.get('platform')).toBe('instagram');
  });

  it('sin la cuenta, sin followersCount (sin acceso a analíticas) o con un número raro → null', async () => {
    expect(await cliente(() => g(CUENTAS)).c.seguidoresDeCuenta('no-esta')).toBeNull();
    expect(await cliente(() => g({ data: [{ id: 'mia', platform: 'instagram' }], pagination: FIN })).c.seguidoresDeCuenta('mia')).toBeNull();
    expect(await cliente(() => g({ data: [{ id: 'mia', followersCount: -3 }], pagination: FIN })).c.seguidoresDeCuenta('mia')).toBeNull();
  });

  it('6.4: si la cuenta está en la segunda página, sigue el cursor; una respuesta sin lista o un cursor repetido lanza', async () => {
    const { c, llamadas } = cliente((_m, u) => g(u.searchParams.get('cursor') === 'c2' ? CUENTAS : { data: [], pagination: { nextCursor: 'c2', hasMore: true } }));
    expect((await c.seguidoresDeCuenta('mia'))?.seguidores).toBe(87);
    expect(llamadas).toHaveLength(2);
    await expect(cliente(() => g({})).c.seguidoresDeCuenta('mia')).rejects.toMatchObject({ codigo: 'respuesta_rara' });
    const bucle = cliente(() => g({ data: [], pagination: { nextCursor: 'x', hasMore: true } }));
    await expect(bucle.c.seguidoresDeCuenta('mia')).rejects.toMatchObject({ codigo: 'respuesta_rara' });
    expect(bucle.llamadas).toHaveLength(2);
  });

  it('en simulación responde con la grabada (sin red)', async () => {
    const c = crearClienteZernio({ simular: true });
    expect(await c.seguidoresDeCuenta('66b2e19d8c3f5a7e9d0b1c2d')).toEqual({ seguidores: 1250, actualizado_en: '2026-12-08T06:00:00Z' });
  });
});
