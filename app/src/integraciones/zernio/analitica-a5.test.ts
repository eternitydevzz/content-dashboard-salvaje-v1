// A5 (plan 2026-12-20-integracion-repos): mejores horas y panel con el periodo anterior. Formas sacadas de
// docs.zernio.com (v2, 28-dic-2026); respuestas de ejemplo, sin llamar a la API real.
import { describe, expect, it } from 'vitest';
import { crearClienteZernio } from './cliente';
import { fetchFalso } from '../comun/fetch-falso';
import { ErrorIntegracion, type Grabada } from '../comun/http';

const CLAVE = 'clave-de-prueba-no-real-0000';
const cliente = (responder: (metodo: string, url: URL) => Grabada) => {
  const f = fetchFalso(responder);
  return { c: crearClienteZernio({ fetch: f.fetch, simular: false, clave: () => CLAVE }), llamadas: f.llamadas };
};
const g = (cuerpo: unknown, status = 200): Grabada => ({ _origen: 'prueba', status, cuerpo });

const lista = (data: unknown[]) => g({ data, pagination: { nextCursor: null, hasMore: false } });

describe('Zernio · mejores horas (GET /v2/metrics/posts?groupBy=dayOfWeek,hour)', () => {
  it('pide las de Instagram y devuelve día (0 = lunes), hora UTC, interacción media y publicaciones; fuera las raras', async () => {
    const { c, llamadas } = cliente(() =>
      lista([
        { dayOfWeek: 3, hour: 18, postCount: 15, metrics: { engagement: 7654.5 } },
        { dayOfWeek: 1, hour: 9, postCount: 12, metrics: { engagement: 4110 } }, // lunes: 1 en v2, 0 en la app
        { dayOfWeek: 7, hour: 0, postCount: 1, metrics: { engagement: 4 } }, // domingo
        { dayOfWeek: 0, hour: 3, postCount: 1, metrics: { engagement: 1 } },
        { dayOfWeek: 2, hour: 3, postCount: 0, metrics: { engagement: 0 } },
        { dayOfWeek: 2, hour: 4, postCount: 2, metrics: { engagement: null } },
        { hour: 4 },
      ]),
    );
    expect(await c.mejoresHoras()).toEqual([
      { dia: 2, hora: 18, interaccion: 510.3, publicaciones: 15 },
      { dia: 0, hora: 9, interaccion: 342.5, publicaciones: 12 },
      { dia: 6, hora: 0, interaccion: 4, publicaciones: 1 },
    ]);
    expect(llamadas[0].url.pathname).toBe('/v2/metrics/posts');
    expect(Object.fromEntries(llamadas[0].url.searchParams)).toEqual({ groupBy: 'dayOfWeek,hour', metrics: 'engagement', platform: 'instagram' });
  });

  it('un 403 (sin el add-on de analíticas) sale como ErrorIntegracion con su status', async () => {
    const e = await cliente(() => g({ error: { code: 'feature_not_available', message: 'x' } }, 403)).c.mejoresHoras().catch((x) => x);
    expect(e).toBeInstanceOf(ErrorIntegracion);
    expect(e.status).toBe(403);
  });

  it('en simulación da las mismas cifras que daba la grabada de v1', async () => {
    expect(await crearClienteZernio({ simular: true }).mejoresHoras()).toEqual([
      { dia: 2, hora: 18, interaccion: 510.3, publicaciones: 15 },
      { dia: 0, hora: 9, interaccion: 342.5, publicaciones: 12 },
      { dia: 4, hora: 12, interaccion: 289.1, publicaciones: 8 },
    ]);
  });
});

describe('Zernio · panel con el periodo anterior (GET /v2/metrics/accounts)', () => {
  const fila = (date: string, followers: number | null, followersGrowth: number | null) => ({ date, metrics: { followers, followersGrowth } });
  const responder = (q: URLSearchParams) =>
    q.get('granularity') === 'day'
      ? lista([fila('2026-12-07', 1235, -2), fila('2026-12-08', null, null)])
      : q.get('fromDate') === '2026-12-06' ? lista([fila('2026-12-06', 1250, 18)]) : lista([fila('2026-12-03', 1232, 12)]);

  it('una llamada por ventana y otra por días: seguidores por día, los de la ventana y los de la anterior (misma duración, acaba el día antes)', async () => {
    const { c, llamadas } = cliente((_m, u) => responder(u.searchParams));
    expect(await c.panelAnaliticas({ desde: '2026-12-06', hasta: '2026-12-08' })).toEqual({
      // El 6 falta y el 8 llega vacío: a 0, como en v1, para que el gráfico tenga todos los días.
      dias: [{ dia: '2026-12-06', ganados: 0 }, { dia: '2026-12-07', ganados: -2 }, { dia: '2026-12-08', ganados: 0 }],
      seguidores: { actual: 1250, ganados: 18 },
      antes: { actual: 1232, ganados: 12 },
    });
    expect(llamadas.every((l) => l.url.pathname === '/v2/metrics/accounts' && l.url.searchParams.get('platform') === 'instagram' && l.url.searchParams.get('groupBy') === 'none')).toBe(true);
    expect(llamadas.map(({ url: { searchParams: q } }) => [q.get('granularity'), q.get('fromDate'), q.get('toDate')].join(' '))).toEqual(['day 2026-12-06 2026-12-08', 'total 2026-12-06 2026-12-08', 'total 2026-12-03 2026-12-05']);
  });

  it('sin filas → null (no se inventan ceros)', async () => {
    expect(await cliente(() => lista([])).c.panelAnaliticas({ desde: '2026-12-06', hasta: '2026-12-08' })).toEqual({ dias: [], seguidores: null, antes: null });
  });

  it('en simulación da las mismas cifras que daba la grabada de v1', async () => {
    expect(await crearClienteZernio({ simular: true }).panelAnaliticas({ desde: '2026-12-06', hasta: '2026-12-08' })).toEqual({
      dias: [{ dia: '2026-12-06', ganados: 5 }, { dia: '2026-12-07', ganados: -2 }, { dia: '2026-12-08', ganados: 15 }],
      seguidores: { actual: 1250, ganados: 18 },
      antes: { actual: 1232, ganados: 12 },
    });
  });
});

describe('Zernio · errores por error.code (6.4)', () => {
  it.each([
    [401, 'invalid_credentials', 'clave_invalida'],
    [403, 'insufficient_permissions', 'sin_permiso'],
    [403, 'payment_required', 'sin_pago'],
    [402, 'analytics_addon_required', 'sin_pago'],
    [429, 'rate_limited', 'demasiadas_peticiones'],
    [404, 'account_not_found', 'cuenta_desconectada'],
    [500, 'internal_error', 'servicio_caido'],
  ])('%i %s → %s', async (status, code, codigo) => {
    await expect(cliente(() => g({ error: { code, message: 'x' } }, status)).c.mejoresHoras()).rejects.toMatchObject({ codigo, status });
  });
});
