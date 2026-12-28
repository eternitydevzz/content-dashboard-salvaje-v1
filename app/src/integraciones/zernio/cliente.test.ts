import { describe, expect, it } from 'vitest';
import { crearClienteZernio } from './cliente';
import { ErrorIntegracion, type Grabada } from '../comun/http';
import { fetchFalso } from '../comun/fetch-falso';
import presign from './grabadas/presign.json';
import subida from './grabadas/subida.json';
import crearPost from './grabadas/crear-post.json';
import completar from './grabadas/completar-subida.json';
import obtenerPost from './grabadas/obtener-post.json';
import obtenerParcial from './grabadas/obtener-post-parcial.json';
import crearPost409 from './grabadas/crear-post-409.json';
import crearPostCarrusel from './grabadas/crear-post-carrusel.json';
import crearPostTiktok from './grabadas/crear-post-tiktok.json';
import crearPostYoutube from './grabadas/crear-post-youtube.json';
import crearPostFacebook from './grabadas/crear-post-facebook.json';
import crearPostProgramada from './grabadas/crear-post-programada.json';
import reprogramarPost from './grabadas/reprogramar-post.json';
import listarPosts from './grabadas/listar-posts.json';
import analiticas from './grabadas/analiticas.json';
import error401 from './grabadas/error-401.json';
import error500 from './grabadas/error-500.json';

// Clave de mentira solo para comprobar que viaja en la cabecera y que nunca aparece en un error.
const CLAVE = 'clave-de-prueba-no-real-0000';

function cliente(responder: (metodo: string, url: URL) => Grabada) {
  const f = fetchFalso(responder);
  const c = crearClienteZernio({ fetch: f.fetch, simular: false, clave: () => CLAVE });
  return { c, llamadas: f.llamadas };
}

/** Las tres llamadas de una subida v2: pedir la dirección, PUT del archivo y confirmar. */
const subir = (m: string, u: URL): Grabada => (m === 'PUT' ? subida : u.pathname.endsWith('/complete') ? completar : presign);

describe('Zernio · subida de media', () => {
  it('pide la URL firmada con POST /v2/media/uploads, Idempotency-Key y la clave en Authorization', async () => {
    const { c, llamadas } = cliente(() => presign);
    const r = await c.prepararSubida({ nombre: 'clip.mp4', tipo: 'video/mp4' });
    expect(r).toEqual({
      id: presign.cuerpo.id,
      urlSubida: presign.cuerpo.uploadUrl,
      urlPublica: presign.cuerpo.url,
      caducaEnSegundos: 3600,
    });
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0].metodo).toBe('POST');
    expect(llamadas[0].url.href).toBe('https://api.zernio.com/v2/media/uploads');
    expect(llamadas[0].cabeceras['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/);
    expect(llamadas[0].cabeceras.authorization).toBe(`Bearer ${CLAVE}`);
    expect(llamadas[0].cuerpo).toEqual({ filename: 'clip.mp4', contentType: 'video/mp4' });
  });

  it('sube el archivo con PUT a uploadUrl, con el mismo Content-Type y SIN la clave de Zernio, y confirma la subida', async () => {
    const { c, llamadas } = cliente(subir);
    const url = await c.subirVideo({ nombre: 'clip.mp4', tipo: 'video/mp4', datos: new Uint8Array([1, 2, 3]) });
    expect(url).toBe(presign.cuerpo.url);
    const put = llamadas[1];
    expect(put.metodo).toBe('PUT');
    expect(put.url.href).toBe(presign.cuerpo.uploadUrl);
    expect(put.cabeceras['content-type']).toBe('video/mp4');
    expect(put.cabeceras.authorization).toBeUndefined();
    expect(llamadas).toHaveLength(3);
    expect(`${llamadas[2].metodo} ${llamadas[2].url.href}`).toBe(`POST https://api.zernio.com/v2/media/uploads/${presign.cuerpo.id}/complete`);
  });

  it('si Zernio no confirma la subida (404: el archivo no llegó), lanza y no devuelve ninguna dirección', async () => {
    const { c } = cliente((m, u) => (u.pathname.endsWith('/complete') ? { _origen: 'prueba', status: 404, cuerpo: {} } : subir(m, u)));
    await expect(c.subirVideo({ nombre: 'clip.mp4', tipo: 'video/mp4', datos: new Uint8Array([1]) })).rejects.toMatchObject({ status: 404 });
  });
});

describe('Zernio · crear publicación (Trial Reel)', () => {
  const pedido = {
    cuentaId: '66b2e19d8c3f5a7e9d0b1c2d',
    texto: 'Texto del Trial Reel de prueba',
    videoUrl: presign.cuerpo.url,
    trial: 'MANUAL' as const,
    claveIdempotencia: '4b4986f4-77b5-4c22-a3a7-2c56f7a657e1',
  };

  it('envía POST /v2/posts con trialParams, el vídeo, publishNow e Idempotency-Key', async () => {
    const { c, llamadas } = cliente(() => crearPost);
    const r = await c.crearPublicacion(pedido);
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0].url.href).toBe('https://api.zernio.com/v2/posts');
    expect(llamadas[0].cabeceras['idempotency-key']).toBe(pedido.claveIdempotencia);
    expect(llamadas[0].cuerpo).toEqual({
      content: pedido.texto,
      mediaItems: [{ type: 'video', url: pedido.videoUrl }],
      platforms: [
        {
          platform: 'instagram',
          accountId: pedido.cuentaId,
          platformOptions: { trialParams: { graduationStrategy: 'MANUAL' } },
        },
      ],
      publishNow: true,
      externalId: pedido.claveIdempotencia,
    });
    // 202: Zernio la acepta y aún no ha salido. La cierra la consulta de estado.
    expect(r).toMatchObject({ postId: '65f1c0a9e2b5af0012ab34cd', estado: 'pendiente', duplicado: false, url: null, status: 202 });
  });

  it('programada: manda scheduledFor y timezone en vez de publishNow', async () => {
    const { c, llamadas } = cliente(() => crearPost);
    await c.crearPublicacion({ ...pedido, trial: 'SS_PERFORMANCE', programadaPara: '2026-12-09T10:00:00', zonaHoraria: 'America/Mexico_City' });
    const cuerpo = llamadas[0].cuerpo as Record<string, unknown>;
    expect(cuerpo.publishNow).toBeUndefined();
    expect(cuerpo.scheduledFor).toBe('2026-12-09T10:00:00');
    expect(cuerpo.timezone).toBe('America/Mexico_City');
    expect(JSON.stringify(cuerpo)).toContain('SS_PERFORMANCE');
  });

  it('sin trial: no manda trialParams', async () => {
    const { c, llamadas } = cliente(() => crearPost);
    await c.crearPublicacion({ ...pedido, trial: null });
    expect(JSON.stringify(llamadas[0].cuerpo)).not.toContain('trialParams');
  });

  it('exige clave de idempotencia (para no duplicar si alguien reenvía)', async () => {
    const { c, llamadas } = cliente(() => crearPost);
    await expect(c.crearPublicacion({ ...pedido, claveIdempotencia: '' })).rejects.toThrow(ErrorIntegracion);
    expect(llamadas).toHaveLength(0);
  });

  it('programada: un 201 «scheduled» queda pendiente', async () => {
    const { c } = cliente(() => crearPostProgramada);
    expect(await c.crearPublicacion({ ...pedido, programadaPara: '2026-12-31T18:00:00Z' })).toMatchObject({ estado: 'pendiente', postId: crearPostProgramada.cuerpo.id, status: 201 });
  });

  it('si la respuesta ya trae una red fallida («partial»), cuenta como fallida, con su motivo', async () => {
    const { c } = cliente(() => obtenerParcial);
    const r = await c.crearPublicacion(pedido);
    expect(r.estado).toBe('fallida');
    expect(r.errores).toEqual(['instagram: Media processing failed: video too short for Reels']);
  });

  /** POST /posts responde `crear`; GET /posts/{id}, `existente`. */
  const con409 = (crear: Grabada, existente: Grabada) => cliente((m) => (m === 'POST' ? crear : existente));
  const existente = (status: string): Grabada => ({ ...obtenerPost, cuerpo: { ...obtenerPost.cuerpo, status } });

  it('409 duplicate_content cuya publicación existente está publicada: ya publicada, con su id y su enlace', async () => {
    const { c, llamadas } = con409(crearPost409, obtenerPost);
    const r = await c.crearPublicacion(pedido);
    expect(r).toMatchObject({ duplicado: true, estado: 'publicada', postId: '65f1c0a9e2b5af0012ab34cd', url: 'https://www.instagram.com/reel/ABC123xyz/', publicadaEn: '2026-12-08T18:00:05Z' });
    expect(llamadas.map((l) => `${l.metodo} ${l.url.pathname}`)).toEqual(['POST /v2/posts', 'GET /v2/posts/65f1c0a9e2b5af0012ab34cd']);
  });

  it.each(['scheduled', 'publishing', 'failed', 'partial', 'cancelled'])('409 duplicate_content cuya publicación existente está «%s»: NO es publicada, es un fallo', async (status) => {
    await expect(con409(crearPost409, existente(status)).c.crearPublicacion(pedido)).rejects.toMatchObject({ codigo: 'duplicado', status: 409 });
  });

  it('409 duplicate_content sin poder mirar la existente (500 o sin id): tampoco es publicada', async () => {
    await expect(con409(crearPost409, error500).c.crearPublicacion(pedido)).rejects.toMatchObject({ codigo: 'duplicado' });
    const sinId = { ...crearPost409, cuerpo: { error: { ...crearPost409.cuerpo.error, details: {} } } };
    await expect(con409(sinId, obtenerPost).c.crearPublicacion(pedido)).rejects.toMatchObject({ codigo: 'duplicado' });
  });

  it.each([
    [409, 'idempotency_conflict', 'en_proceso'],
    [409, 'account_parked', 'cuenta_desconectada'],
    [409, 'account_reconnect_required', 'cuenta_desconectada'],
    [409, 'invalid_resource_state', 'error_servicio'],
    [422, 'idempotency_key_reused', 'clave_repetida'],
  ])('un %i %s NO es «ya publicada»: lanza %s y no mira ni envía nada más', async (status, code, codigo) => {
    const { c, llamadas } = con409({ _origen: 'prueba', status, cuerpo: { error: { code, message: 'x', details: { existingPostId: '65f1c0a9e2b5af0012ab34cd' } } } }, obtenerPost);
    await expect(c.crearPublicacion(pedido)).rejects.toMatchObject({ codigo, status });
    expect(llamadas).toHaveLength(1);
  });

  it('nunca reintenta solo: un 500 hace UNA llamada y lanza un error en español', async () => {
    const { c, llamadas } = cliente(() => error500);
    const e = await c.crearPublicacion(pedido).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorIntegracion);
    expect(e.codigo).toBe('servicio_caido');
    expect(e.message).toMatch(/Zernio/);
    expect(llamadas).toHaveLength(1);
  });

  it('un 401 da «clave_invalida» y el error nunca contiene la clave', async () => {
    const { c } = cliente(() => error401);
    const e = await c.crearPublicacion(pedido).catch((x) => x);
    expect(e.codigo).toBe('clave_invalida');
    expect(JSON.stringify({ m: e.message, d: e.detalle })).not.toContain(CLAVE);
  });
});

describe('Zernio · modo simulado', () => {
  it('una publicación programada (scheduledFor) sale «scheduled» → pendiente, no publicada; sin fecha, también pendiente (202) y publicada al consultarla', async () => {
    const c = crearClienteZernio({ simular: true });
    const base = { cuentaId: '66b2e19d8c3f5a7e9d0b1c2d', texto: 't', videoUrl: 'u', trial: 'MANUAL' as const, claveIdempotencia: 'k' };
    const programada = await c.crearPublicacion({ ...base, programadaPara: '2026-12-31T18:00:00.000Z' });
    expect(programada).toMatchObject({ estado: 'pendiente', duplicado: false });
    expect(programada.postId).toBeTruthy();
    const ya = await c.crearPublicacion(base);
    expect(ya.estado).toBe('pendiente');
    expect((await c.obtenerPublicacion(ya.postId!))?.status).toBe('published');
  });

  // Un post de Zernio, una publicación viva (índice único del central): en simulación cada post creado tiene su propio
  // id, como en Zernio de verdad. Empieza por el id de su grabada, así lo simulado que busca por id lo reconoce.
  describe('cada post creado tiene su propio id', () => {
    const base = { cuentaId: '66b2e19d8c3f5a7e9d0b1c2d', texto: 't', videoUrl: 'u', trial: null, claveIdempotencia: 'k' };
    const variantes: [string, Record<string, unknown>, string][] = [
      ['instagram', {}, crearPost.cuerpo.id],
      ['carrusel', { videoUrl: undefined, imagenes: ['https://x/1.jpg'] }, crearPostCarrusel.cuerpo.id],
      ['tiktok', { plataforma: 'tiktok' }, crearPostTiktok.cuerpo.id],
      ['youtube', { plataforma: 'youtube', titulo: 'T' }, crearPostYoutube.cuerpo.id],
      ['facebook', { plataforma: 'facebook' }, crearPostFacebook.cuerpo.id],
      ['programada', { programadaPara: '2026-12-31T18:00:00.000Z' }, crearPostProgramada.cuerpo.id],
    ];
    it.each(variantes)('%s: dos posts, dos ids distintos que empiezan por el de su grabada', async (_n, extra, grabado) => {
      const c = crearClienteZernio({ simular: true });
      const a = await c.crearPublicacion({ ...base, ...extra } as Parameters<typeof c.crearPublicacion>[0]);
      const b = await c.crearPublicacion({ ...base, ...extra } as Parameters<typeof c.crearPublicacion>[0]);
      expect(a.postId).not.toBe(b.postId);
      for (const r of [a, b]) {
        expect(r.postId!.startsWith(grabado)).toBe(true);
        expect(r.postId).not.toBe(grabado);
      }
    });

    it('GET /v2/posts/:id responde con ese mismo id', async () => {
      const c = crearClienteZernio({ simular: true });
      const { postId } = await c.crearPublicacion(base);
      expect((await c.obtenerPublicacion(postId!))?.id).toBe(postId);
    });

    it('buscarPublicaciones lo encuentra con su id (y sigue dando el de la grabada tal cual)', async () => {
      const c = crearClienteZernio({ simular: true });
      const a = (await c.crearPublicacion(base)).postId!;
      const b = (await c.crearPublicacion(base)).postId!;
      const posts = await c.buscarPublicaciones({ ids: [a, b, crearPost.cuerpo.id, 'NO'] });
      expect(posts.map((p) => p.id).sort()).toEqual([a, b, crearPost.cuerpo.id].sort());
      expect(posts.every((p) => p.status === 'published')).toBe(true);
    });

    it('leerAnaliticas da a cada id pedido las cifras grabadas; sin ids, solo la grabada', async () => {
      const c = crearClienteZernio({ simular: true });
      const a = (await c.crearPublicacion(base)).postId!;
      const b = (await c.crearPublicacion(base)).postId!;
      const carrusel = (await c.crearPublicacion({ ...base, videoUrl: undefined, imagenes: ['https://x/1.jpg'] })).postId!;
      const pedir = { plataforma: 'instagram', desde: '2026-12-01', hasta: '2026-12-08' };
      const { posts: r } = await c.leerAnaliticas({ ...pedir, ids: [a, b, carrusel] });
      for (const id of [a, b]) expect(r.find((x) => x.postId === id)).toMatchObject({ vistas: 14800, likes: 342, comentarios: 28, compartidos: 12, guardados: 45 });
      // La grabada de analíticas no trae el carrusel: como antes, sin datos.
      expect(r.find((x) => x.postId === carrusel)).toBeUndefined();
      expect(r.find((x) => x.postId === analiticas.cuerpo.data[0].externalPostId)?.vistas).toBe(14800);
      expect((await c.leerAnaliticas(pedir)).posts.map((x) => x.postId)).toEqual([analiticas.cuerpo.data[0].externalPostId]);
    });
  });
});

describe('Zernio · listar publicaciones y evitar duplicados', () => {
  it('lista con GET /v2/posts: cursor, limit, sort y accountId; nunca page', async () => {
    const { c, llamadas } = cliente(() => listarPosts);
    const r = await c.listarPublicaciones({ cursor: 'c1', limite: 100, cuentaId: 'Z1' });
    expect(llamadas[0].url.pathname).toBe('/v2/posts');
    expect(Object.fromEntries(llamadas[0].url.searchParams)).toEqual({ sort: 'created-desc', limit: '100', accountId: 'Z1', cursor: 'c1' });
    expect(r.posts).toHaveLength(2);
    expect(r.cursor).toBeNull();
  });

  it('encuentra un duplicado por cuenta + texto y no cuenta los fallidos', async () => {
    const { c } = cliente(() => listarPosts);
    const desde = '2026-12-08T17:59:00Z';
    const ya = await c.buscarDuplicado({
      cuentaId: '66b2e19d8c3f5a7e9d0b1c2d',
      texto: 'Texto del Trial Reel de prueba',
      desde,
    });
    expect(ya?.id).toBe('65f1c0a9e2b5af0012ab34cd');
    const fallido = await c.buscarDuplicado({ cuentaId: '66b2e19d8c3f5a7e9d0b1c2d', texto: 'Otro texto', desde: '2026-12-01T00:00:00Z' });
    expect(fallido).toBeNull();
    const otraCuenta = await c.buscarDuplicado({ cuentaId: 'otra', texto: 'Texto del Trial Reel de prueba', desde });
    expect(otraCuenta).toBeNull();
  });

  it('FR-028b: solo vale un post creado después de la publicación (con 2 min de margen); uno anterior o sin fecha es AJENO', async () => {
    const CUENTA = '66b2e19d8c3f5a7e9d0b1c2d';
    const post = (id: string, content: string, createdAt?: string) => ({
      id, content, status: 'published', ...(createdAt ? { createdAt } : {}),
      platforms: [{ platform: 'instagram', accountId: CUENTA, status: 'published' }],
    });
    const lista = (posts: unknown[]): Grabada => ({ _origen: 'prueba', status: 200, cuerpo: { data: posts, pagination: { nextCursor: null, hasMore: false } } });
    const desde = '2026-12-10T12:00:00Z';
    // La misma descripción de hace días (o texto vacío) en la misma cuenta: no es esta publicación.
    const viejo = cliente(() => lista([post('VIEJO', 'Mismo texto', '2026-12-06T12:00:00Z'), post('VACIO', '', '2026-12-09T12:00:00Z')]));
    expect(await viejo.c.buscarDuplicado({ cuentaId: CUENTA, texto: 'Mismo texto', desde })).toBeNull();
    expect(await viejo.c.buscarDuplicado({ cuentaId: CUENTA, texto: '', desde })).toBeNull();
    // Sin fecha legible no se puede saber de quién es: falla CERRADO (no null), para que nadie la reenvíe.
    const sinFecha = cliente(() => lista([post('SINFECHA', 'Mismo texto'), { ...post('RARA', 'Mismo texto'), createdAt: 'ayer' }]));
    await expect(sinFecha.c.buscarDuplicado({ cuentaId: CUENTA, texto: 'Mismo texto', desde })).rejects.toMatchObject({ codigo: 'fecha_ilegible' });
    // Pero un candidato sin fecha de OTRA cuenta u otro texto no cuenta.
    expect(await sinFecha.c.buscarDuplicado({ cuentaId: CUENTA, texto: 'Otro', desde })).toBeNull();
    // created_at en vez de createdAt, y epoch en segundos o en milisegundos.
    const t = Date.parse('2026-12-10T12:05:00Z');
    for (const fecha of [{ created_at: '2026-12-10T12:05:00Z' }, { createdAt: t }, { createdAt: Math.floor(t / 1000) }, { created_at: String(t) }]) {
      const c = cliente(() => lista([{ ...post('OTRA', 'Mismo texto'), ...fecha }]));
      expect((await c.c.buscarDuplicado({ cuentaId: CUENTA, texto: 'Mismo texto', desde }))?.id, JSON.stringify(fecha)).toBe('OTRA');
    }
    const epochViejo = cliente(() => lista([{ ...post('VIEJA', 'Mismo texto'), createdAt: Math.floor(Date.parse('2026-12-06T12:00:00Z') / 1000) }]));
    expect(await epochViejo.c.buscarDuplicado({ cuentaId: CUENTA, texto: 'Mismo texto', desde })).toBeNull();
    // Dentro del margen (reloj algo desfasado) y después: sí.
    const margen = cliente(() => lista([post('VIEJO', 'Mismo texto', '2026-12-06T12:00:00Z'), post('JUSTO', 'Mismo texto', '2026-12-10T11:59:00Z')]));
    expect((await margen.c.buscarDuplicado({ cuentaId: CUENTA, texto: 'Mismo texto', desde }))?.id).toBe('JUSTO');
    const fuera = cliente(() => lista([post('ANTES', 'Mismo texto', '2026-12-10T11:57:00Z')]));
    expect(await fuera.c.buscarDuplicado({ cuentaId: CUENTA, texto: 'Mismo texto', desde })).toBeNull();
  });
});

describe('Zernio · buscarDuplicado mira toda la lista (6.2)', () => {
  const a = { cuentaId: 'Z1', texto: 'Hola', desde: '2026-12-10T12:00:00Z' };
  const lista = (data: unknown[], nextCursor: string | null): Grabada => ({ _origen: 'prueba', status: 200, cuerpo: { data, pagination: { nextCursor, hasMore: nextCursor !== null } } });
  const mio = { id: 'MIO', content: 'Hola', status: 'scheduled', createdAt: '2026-12-10T12:01:00Z', platforms: [{ platform: 'instagram', accountId: 'Z1', status: 'pending' }] };

  it('una página vacía con hasMore: true NO es el final: sigue con el cursor y la encuentra', async () => {
    const { c, llamadas } = cliente((_m, u) => (u.searchParams.get('cursor') === 'c2' ? lista([mio], null) : lista([], u.searchParams.has('cursor') ? 'c2' : 'c1')));
    expect((await c.buscarDuplicado(a))?.id).toBe('MIO');
    expect(llamadas.map((l) => l.url.searchParams.get('cursor'))).toEqual([null, 'c1', 'c2']);
    expect(llamadas.every((l) => l.url.searchParams.get('limit') === '100' && l.url.searchParams.get('accountId') === 'Z1')).toBe(true);
  });

  it('si llega al tope (50 páginas) sin acabar la lista, lanza: no se sabe si está', async () => {
    const { c, llamadas } = cliente((_m, u) => lista([], `c${Number(u.searchParams.get('cursor')?.slice(1) ?? 0) + 1}`));
    await expect(c.buscarDuplicado(a)).rejects.toMatchObject({ codigo: 'busqueda_incompleta' });
    expect(llamadas).toHaveLength(50);
  });

  it('6.4: un cursor repetido no deja un bucle sin fin: lanza a la segunda y no se lee como «no está»', async () => {
    const { c, llamadas } = cliente(() => lista([], 'otra'));
    await expect(c.buscarDuplicado(a)).rejects.toMatchObject({ codigo: 'respuesta_rara' });
    expect(llamadas).toHaveLength(2);
  });

  it.each([{}, { data: [] }, { posts: [], pagination: { page: 1, pages: 1 } }, { data: [], pagination: { nextCursor: null, hasMore: true } }])('una respuesta sin lista o sin paginación legible (%j) lanza: no se lee como «no está»', async (cuerpo) => {
    const { c } = cliente(() => ({ _origen: 'prueba', status: 200, cuerpo }));
    await expect(c.buscarDuplicado(a)).rejects.toMatchObject({ codigo: 'respuesta_rara' });
  });

  describe('externalId: nuestro id, primero', () => {
    const suyo = { ...mio, id: 'POR-ID', externalId: 'PUB1', content: 'Zernio cambió el texto', createdAt: undefined };

    it('la encuentra aunque no coincidan el texto ni la fecha, y no mira la lista entera', async () => {
      const { c, llamadas } = cliente((_m, u) => lista(u.searchParams.get('externalId') === 'PUB1' ? [suyo] : [], null));
      expect((await c.buscarDuplicado({ ...a, externalId: 'PUB1' }))?.id).toBe('POR-ID');
      expect(llamadas).toHaveLength(1);
    });

    it('si no está (o la que está falló, o es de otro id), sigue con la búsqueda por texto y fecha', async () => {
      const { c, llamadas } = cliente((_m, u) => lista(u.searchParams.has('externalId') ? [{ ...suyo, status: 'failed' }, { ...suyo, id: 'AJENA', externalId: 'OTRO' }] : [mio], null));
      expect((await c.buscarDuplicado({ ...a, externalId: 'PUB1' }))?.id).toBe('MIO');
      expect(llamadas).toHaveLength(2);
    });

    it('si esa búsqueda falla, lanza: no se lee como «no está»', async () => {
      const { c } = cliente((_m, u) => (u.searchParams.has('externalId') ? error500 : lista([], null)));
      await expect(c.buscarDuplicado({ ...a, externalId: 'PUB1' })).rejects.toMatchObject({ status: 500 });
    });
  });

  it('las canceladas no cuentan', async () => {
    const { c } = cliente(() => lista([{ ...mio, status: 'cancelled' }], null));
    expect(await c.buscarDuplicado(a)).toBeNull();
  });
});

describe('Zernio · buscar publicaciones por id (regla 37)', () => {
  /** Una página de GET /v2/posts con los ids dados (misma forma supuesta que listar-posts.json). */
  const pagina = (ids: string[], nextCursor: string | null): Grabada => ({
    _origen: 'prueba',
    status: 200,
    cuerpo: { data: ids.map((id) => ({ id, status: 'scheduled' })), pagination: { nextCursor, hasMore: nextCursor !== null } },
  });

  it('pagina hasta encontrar todos los ids y para ahí', async () => {
    const { c, llamadas } = cliente((_m, url) => {
      const p = url.searchParams.get('cursor');
      return pagina(p === null ? ['A', 'X'] : p === 'p2' ? ['B'] : ['C'], p === null ? 'p2' : 'p3');
    });
    const r = await c.buscarPublicaciones({ ids: ['A', 'B'] });
    expect(r.map((p) => p.id).sort()).toEqual(['A', 'B']);
    expect(llamadas).toHaveLength(2);
    expect(llamadas.every((l) => l.url.pathname === '/v2/posts' && l.url.searchParams.get('limit') === '100')).toBe(true);
  });

  it('con un tope de páginas (5 por defecto): lo que no aparece no se busca más', async () => {
    const { c, llamadas } = cliente((_m, u) => pagina(['otro'], `c${Number(u.searchParams.get('cursor')?.slice(1) ?? 0) + 1}`));
    expect(await c.buscarPublicaciones({ ids: ['NO'] })).toEqual([]);
    expect(llamadas).toHaveLength(5);
  });

  it('sin ids no llama a Zernio; si Zernio dice que no hay más páginas, para', async () => {
    const { c, llamadas } = cliente(() => listarPosts);
    expect(await c.buscarPublicaciones({ ids: [] })).toEqual([]);
    expect(llamadas).toHaveLength(0);
    expect((await c.buscarPublicaciones({ ids: ['65f1c0a9e2b5af0012ab34cd', 'NO'] })).map((p) => p.id)).toEqual(['65f1c0a9e2b5af0012ab34cd']);
    expect(llamadas).toHaveLength(1);
  });
});

describe('Zernio · analíticas', () => {
  it('llama a GET /v2/metrics/posts con syncStatus, platform, fromDate y toDate y traduce a la Métrica de la app', async () => {
    const { c, llamadas } = cliente(() => analiticas);
    const { posts: r, cursor } = await c.leerAnaliticas({ plataforma: 'instagram', desde: '2026-12-01', hasta: '2026-12-08' });
    expect(cursor).toBeNull();
    const q = llamadas[0].url.searchParams;
    expect(llamadas[0].url.pathname).toBe('/v2/metrics/posts');
    expect(q.get('syncStatus')).toBe('synced');
    expect([q.get('platform'), q.get('fromDate'), q.get('toDate')]).toEqual(['instagram', '2026-12-01', '2026-12-08']);
    expect(r[0]).toEqual({
      postId: '65f1c0a9e2b5af0012ab34cd',
      latePostId: '65f1c0a9e2b5af0012ab34ab',
      url: 'https://www.instagram.com/reel/ABC123xyz/',
      vistas: 14800,
      likes: 342,
      comentarios: 28,
      compartidos: 12,
      guardados: 45,
      alcance: 12000,
      impresiones: 15420,
      retencion: null,
      actualizada_en: '2026-12-08T20:30:00Z',
    });
  });

  it('un campo que Zernio no manda llega como null (la interfaz muestra «no disponible»)', async () => {
    const sinGuardados = structuredClone(analiticas);
    delete (sinGuardados.cuerpo.data[0].metrics as Record<string, unknown>).saves;
    const { c } = cliente(() => sinGuardados);
    const { posts: [m] } = await c.leerAnaliticas({ plataforma: 'instagram', desde: '2026-12-01', hasta: '2026-12-08' });
    expect(m.guardados).toBeNull();
  });
});

describe('Zernio · modo simulado (MCLIPS_SIMULAR=1)', () => {
  it('responde con las grabadas sin clave y sin tocar la red', async () => {
    const c = crearClienteZernio(); // lee MCLIPS_SIMULAR=1 del entorno de pruebas; el fetch global está bloqueado
    expect((await c.prepararSubida({ nombre: 'a.mp4', tipo: 'video/mp4' })).urlPublica).toBe(presign.cuerpo.url);
    expect((await c.subirVideo({ nombre: 'a.mp4', tipo: 'video/mp4', datos: new Uint8Array([1]) }))).toBe(presign.cuerpo.url);
    expect((await c.crearPublicacion({
      cuentaId: 'x', texto: 't', videoUrl: 'u', trial: 'MANUAL', claveIdempotencia: 'k',
    })).estado).toBe('pendiente');
    expect((await c.listarPublicaciones({})).posts.length).toBeGreaterThan(0);
    expect((await c.leerAnaliticas({ plataforma: 'instagram', desde: '2026-12-01', hasta: '2026-12-08' })).posts[0].vistas).toBe(14800);
  });

  it('sin simular y sin clave, no llama y avisa en español', async () => {
    const f = fetchFalso(() => presign);
    const c = crearClienteZernio({ fetch: f.fetch, simular: false, clave: () => '' });
    await expect(c.prepararSubida({ nombre: 'a.mp4', tipo: 'video/mp4' })).rejects.toMatchObject({ codigo: 'sin_clave' });
    expect(f.llamadas).toHaveLength(0);
  });
});

describe('Zernio · carrusel de imágenes (C7)', () => {
  const IMAGENES = ['https://media.zernio.com/temp/1234567890_abc123_1.jpg', 'https://media.zernio.com/temp/1234567890_abc123_2.jpg'];
  const pedido = { cuentaId: '66b2e19d8c3f5a7e9d0b1c2d', texto: 'Descripción del carrusel de prueba', imagenes: IMAGENES, trial: null, claveIdempotencia: 'k-carrusel' };

  it('sube cada imagen con Content-Type image/jpeg, sin la clave en el PUT', async () => {
    const { c, llamadas } = cliente(subir);
    const url = await c.subirImagen({ nombre: '1.jpg', tipo: 'image/jpeg', datos: new Uint8Array([0xff, 0xd8]) });
    expect(url).toBe(presign.cuerpo.url);
    expect(llamadas[0].cuerpo).toEqual({ filename: '1.jpg', contentType: 'image/jpeg' });
    expect(llamadas[1].cabeceras['content-type']).toBe('image/jpeg');
    expect(llamadas[1].cabeceras.authorization).toBeUndefined();
  });

  it('manda mediaItems de tipo image en el mismo orden, sin vídeo ni trialParams', async () => {
    const { c, llamadas } = cliente(() => crearPostCarrusel);
    const r = await c.crearPublicacion(pedido);
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0].cabeceras['idempotency-key']).toBe('k-carrusel');
    expect(llamadas[0].cuerpo).toEqual({
      content: pedido.texto,
      mediaItems: [{ type: 'image', url: IMAGENES[0] }, { type: 'image', url: IMAGENES[1] }],
      platforms: [{ platform: 'instagram', accountId: pedido.cuentaId }],
      publishNow: true,
      externalId: pedido.claveIdempotencia,
    });
    expect(r).toMatchObject({ postId: '65f1c0a9e2b5af0012ab77ef', estado: 'pendiente' });
  });

  it('no deja un Trial con imágenes, ni vídeo e imágenes a la vez, ni ninguno, ni más de 20: no llama a Zernio', async () => {
    const { c, llamadas } = cliente(() => crearPostCarrusel);
    const fallos = [
      { ...pedido, trial: 'MANUAL' as const },
      { ...pedido, videoUrl: 'https://media.zernio.com/v.mp4' },
      { ...pedido, imagenes: [] },
      { ...pedido, imagenes: Array.from({ length: 21 }, (_, i) => `https://media.zernio.com/${i}.jpg`) },
    ];
    for (const p of fallos) await expect(c.crearPublicacion(p)).rejects.toBeInstanceOf(ErrorIntegracion);
    await expect(c.crearPublicacion({ ...pedido, trial: 'MANUAL' })).rejects.toMatchObject({ codigo: 'trial_no_carrusel' });
    expect(llamadas).toHaveLength(0);
  });

  it('modo simulado: responde con la grabada del carrusel', async () => {
    const c = crearClienteZernio({ simular: true });
    const r = await c.crearPublicacion(pedido);
    expect(r).toMatchObject({ estado: 'pendiente' });
    // Su propio id (cada post simulado tiene el suyo), que empieza por el de la grabada del carrusel.
    expect(r.postId!.startsWith(crearPostCarrusel.cuerpo.id)).toBe(true);
  });

  it('buscarDuplicado también reconoce un carrusel', async () => {
    const post = { ...crearPostCarrusel.cuerpo, createdAt: '2026-12-14T10:00:00Z' };
    const { c } = cliente(() => ({ _origen: 'prueba', status: 200, cuerpo: { data: [post], pagination: { nextCursor: null, hasMore: false } } }));
    const base = { cuentaId: '66b2e19d8c3f5a7e9d0b1c2d', texto: post.content, desde: '2026-12-14T09:59:00Z' };
    expect((await c.buscarDuplicado(base))?.id).toBe(post.id);
  });
});

describe('Zernio · solo v2 (6.5)', () => {
  it('todas las lecturas y los envíos van a https://api.zernio.com/v2 (el archivo, a su almacén, sin la clave)', async () => {
    const { c, llamadas } = cliente((m, u) => (u.pathname.includes('/media/') || m === 'PUT' ? subir(m, u) : m === 'POST' ? crearPost : { _origen: 'prueba', status: 200, cuerpo: { data: [], pagination: { nextCursor: null, hasMore: false } } }));
    const pedido = { cuentaId: 'Z1', texto: 't', videoUrl: 'https://x/v.mp4', trial: null, claveIdempotencia: 'k' };
    await c.subirVideo({ nombre: 'a.mp4', tipo: 'video/mp4', datos: new Uint8Array([1]) });
    await c.validarPublicacion(pedido);
    await c.crearPublicacion(pedido);
    await c.obtenerPublicacion('P');
    await c.buscarPublicaciones({ ids: ['P'] });
    await c.buscarDuplicado({ cuentaId: 'Z1', texto: 't', desde: '2026-12-10T12:00:00Z' });
    await c.seguidoresDeCuenta('Z1');
    await c.leerAnaliticas({ plataforma: 'instagram', desde: '2026-12-01', hasta: '2026-12-08' });
    await c.mejoresHoras();
    await c.panelAnaliticas({ desde: '2026-12-01', hasta: '2026-12-08' });
    const deZernio = llamadas.filter((l) => l.metodo !== 'PUT');
    expect(deZernio).toHaveLength(13); // 2 de la subida, 8 sueltas y 3 del panel
    expect(deZernio.filter((l) => !l.url.href.startsWith('https://api.zernio.com/v2/'))).toEqual([]);
  });
});

describe('Zernio · modo simulado: el enlace es el de su red', () => {
  const base = { cuentaId: 'Z1', texto: 't', videoUrl: 'u', trial: null, claveIdempotencia: 'k' };
  it.each([
    ['instagram', /instagram\.com\/reel/],
    ['tiktok', /tiktok\.com/],
    ['youtube', /youtube\.com/],
    ['facebook', /facebook\.com/],
  ] as const)('%s, publicada ya o programada', async (plataforma, enlace) => {
    const c = crearClienteZernio({ simular: true });
    for (const programadaPara of [undefined, '2026-12-01T10:00:00.000Z']) {
      const { postId } = await c.crearPublicacion({ ...base, plataforma, programadaPara });
      expect((await c.obtenerPublicacion(postId!))?.platforms).toMatchObject([{ platform: plataforma, platformPostUrl: expect.stringMatching(enlace) }]);
    }
  });

  it('un carrusel, el de una publicación (/p/)', async () => {
    const c = crearClienteZernio({ simular: true });
    const { postId } = await c.crearPublicacion({ ...base, videoUrl: undefined, imagenes: ['https://x/1.jpg'] });
    expect((await c.obtenerPublicacion(postId!))?.platforms?.[0].platformPostUrl).toMatch(/instagram\.com\/p\//);
  });
});

describe('Zernio · cambiar la hora de una programada (D.4)', () => {
  const hora = reprogramarPost.cuerpo.scheduledFor;
  it('una sola llamada, PATCH /v2/posts/{postId}, solo con scheduledFor (nunca publishNow)', async () => {
    const { c, llamadas } = cliente(() => reprogramarPost);
    await expect(c.reprogramarPublicacion({ postId: 'P/1', programadaPara: hora })).resolves.toBeUndefined();
    expect(llamadas.map((l) => `${l.metodo} ${l.url.href}`)).toEqual(['PATCH https://api.zernio.com/v2/posts/P%2F1']);
    expect(llamadas[0].cuerpo).toEqual({ scheduledFor: hora });
  });
  it('si Zernio dice que no, lanza con su motivo; no lo reintenta', async () => {
    const { c, llamadas } = cliente(() => ({ _origen: 'prueba', status: 400, cuerpo: { error: { code: 'invalid_resource_state', message: 'The post is publishing.' } } }));
    await expect(c.reprogramarPublicacion({ postId: 'P1', programadaPara: hora })).rejects.toMatchObject({ status: 400, message: expect.stringContaining('The post is publishing.') });
    expect(llamadas).toHaveLength(1);
  });
  it('si responde 200 con otra hora, no se da por cambiada', async () => {
    const { c } = cliente(() => reprogramarPost);
    await expect(c.reprogramarPublicacion({ postId: 'P1', programadaPara: '2027-01-01T10:00:00.000Z' })).rejects.toMatchObject({ codigo: 'respuesta_rara', status: null });
  });
  it('en simulación no sale a internet', async () => {
    await expect(crearClienteZernio({ simular: true }).reprogramarPublicacion({ postId: 'P1', programadaPara: '2027-01-01T10:00:00.000Z' })).resolves.toBeUndefined();
  });
});
