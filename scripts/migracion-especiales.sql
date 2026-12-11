-- ============================================================================
-- OptiFlow · Módulo Especiales + encargados de sector
-- ----------------------------------------------------------------------------
-- Migración ADITIVA e idempotente. Sólo agrega columnas/índices; no renombra
-- ni borra nada existente. Se puede ejecutar más de una vez sin efectos.
-- ============================================================================

BEGIN;

-- 1. Operarios: marca de encargado de sector habitual.
ALTER TABLE operarios
  ADD COLUMN IF NOT EXISTS es_encargado boolean NOT NULL DEFAULT false;

-- 2. Seguimiento de piezas: campos del módulo Especiales.
ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS linea_area linea_area;

ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS ot_cliente varchar(60);

ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS detalles text;

ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS especificaciones text;

ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS operario_responsable_id bigint;

ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS estado_especial varchar(20) NOT NULL DEFAULT 'pendiente';

ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS fecha_real date;

ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS etapas_especiales jsonb;

-- 3. FK del responsable (se agrega sólo si no existe).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'seg_piezas_operario_responsable_fk'
  ) THEN
    ALTER TABLE seguimiento_piezas
      ADD CONSTRAINT seg_piezas_operario_responsable_fk
      FOREIGN KEY (operario_responsable_id)
      REFERENCES operarios(id)
      ON DELETE SET NULL;
  END IF;
END $$;

-- 4. Índice de consulta del tablero Especiales.
CREATE INDEX IF NOT EXISTS idx_seg_piezas_especial
  ON seguimiento_piezas (subproceso, estado_especial);

COMMIT;
