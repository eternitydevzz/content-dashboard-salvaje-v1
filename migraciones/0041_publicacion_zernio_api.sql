-- Migración 0041 · tarea 6.3: con qué versión de la API de Zernio se envió cada publicación y cada fijado. La clave contra
-- duplicados no vale de una versión a otra: lo que quedó en duda en v1 no se reenvía por v2 (saldría dos veces).
-- Las publicaciones que ya hay, y las que se escriban sin decirlo, son v1. Un fijado solo generado queda en NULL.
-- Para deshacerla: ALTER TABLE publicacion DROP COLUMN zernio_api; ALTER TABLE fijado DROP COLUMN zernio_api;
ALTER TABLE publicacion ADD COLUMN zernio_api TEXT DEFAULT 'v1' CHECK (zernio_api IN ('v1', 'v2'));
ALTER TABLE fijado ADD COLUMN zernio_api TEXT CHECK (zernio_api IN ('v1', 'v2'));
UPDATE fijado SET zernio_api = 'v1' WHERE zernio_post_id IS NOT NULL OR estado IN ('en_zernio', 'dudoso', 'publicada', 'fallida');
