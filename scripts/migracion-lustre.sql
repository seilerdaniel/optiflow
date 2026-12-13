-- ============================================================================
-- OptiFlow · Módulo Lustre
-- ----------------------------------------------------------------------------
-- Migración ADITIVA e idempotente. Agrega columnas e índice para el seguimiento
-- granular de piezas del sector Lustre y garantiza que exista el sector
-- canónico sin duplicar los ya cargados ni tocar la ruta troncal.
-- ============================================================================

BEGIN;

-- 1. Seguimiento de piezas: campos del módulo Lustre.
ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS lustre_terminacion varchar(160);

ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS lustre_acabado varchar(40);

ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS lustre_poro varchar(40);

ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS lustre_producto varchar(60);

ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS lustre_estado varchar(20) NOT NULL DEFAULT 'pendiente';

ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS lustre_fecha_inicio date;

ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS lustre_fecha_fin date;

ALTER TABLE seguimiento_piezas
  ADD COLUMN IF NOT EXISTS lustre_etapas jsonb;

-- 2. Índice del tablero Lustre.
CREATE INDEX IF NOT EXISTS idx_seg_piezas_lustre
  ON seguimiento_piezas (subproceso, lustre_estado);

-- 3. Sector canónico de Lustre (sólo si no existe ninguno con esa clave).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM sectores WHERE clave_especial = 'lustre'
  ) THEN
    INSERT INTO sectores (
      nombre_sector,
      nombre_corto,
      linea_area,
      orden_flujo,
      es_compartido,
      clave_especial,
      umbral_alerta_minutos,
      activo
    )
    VALUES (
      'Lustre y Laqueado',
      'Lustre',
      'Compartido',
      36,
      true,
      'lustre',
      360,
      true
    )
    ON CONFLICT (nombre_sector) DO UPDATE
      SET clave_especial = 'lustre',
          activo = true;
  END IF;
END $$;

COMMIT;
