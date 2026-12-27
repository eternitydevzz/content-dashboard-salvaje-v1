-- Migración 0040 · vista rápida (fase 5.4): una edición se puede montar sin renderizar para verla antes de gastar los
-- minutos del render. `compuesta_en` = cuándo quedó montada. Con fecha y sin clip_id, la edición espera el sí de la
-- persona («Renderizar») o que la descarte; no ocupa la cola ni bloquea otros clips.
-- Para deshacerla: ALTER TABLE edicion DROP COLUMN compuesta_en;
ALTER TABLE edicion ADD COLUMN compuesta_en TEXT;
