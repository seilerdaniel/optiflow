-- Migración aditiva para el seguimiento de piezas por subproceso y baja lógica.
-- Idempotente: puede ejecutarse varias veces sin efectos colaterales.
-- Aplicar con: psql "$DATABASE_URL" -f scripts/migracion-seguimiento-subproceso.sql
-- o con `npm run db:push` (drizzle-kit) si se prefiere sincronizar el esquema completo.

ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS subproceso varchar(40),
  ADD COLUMN IF NOT EXISTS archivado_en timestamptz,
  ADD COLUMN IF NOT EXISTS archivado_por_usuario_id bigint
    REFERENCES usuarios(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_seg_piezas_archivado
  ON seguimiento_piezas (archivado_en);

ALTER TABLE seguimiento_piezas_historial
  ADD COLUMN IF NOT EXISTS tipo_evento varchar(40);
