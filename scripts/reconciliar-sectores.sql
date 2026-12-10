-- ============================================================================
-- Reconciliación del maestro de sectores (hallazgo C-1)
--
-- Objetivo: dejar un único catálogo canónico por línea (4 etapas troncales),
-- 3 compartidas (Herrajes/Calidad/Embalaje) y 4 especiales, sin borrar filas.
-- Los sectores heredados se DESACTIVAN: conservan su id, su historial y las
-- foreign keys de registros_tiempos, no_conformidades y maquinas_tpm.
--
-- Idempotente: se puede ejecutar más de una vez sin efectos adicionales.
-- Ejecutar en el SQL Editor de Neon. Después correr `npm run db:seed`.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. PREVIEW (ejecutar antes de la transacción para ver el estado actual)
-- ----------------------------------------------------------------------------
-- Etapas troncales superpuestas por línea:
SELECT linea_area, orden_flujo, count(*) AS activos
FROM sectores
WHERE activo AND clave_especial IS NULL
GROUP BY linea_area, orden_flujo
HAVING count(*) > 1
ORDER BY linea_area, orden_flujo;

-- Especiales duplicados por clave:
SELECT clave_especial, count(*) AS activos
FROM sectores
WHERE activo AND clave_especial IS NOT NULL
GROUP BY clave_especial
HAVING count(*) > 1;

-- ----------------------------------------------------------------------------
-- 1. APLICAR
-- ----------------------------------------------------------------------------
BEGIN;

-- 1.1 Mover el historial de la etapa heredada "Seccionadora A" al Corte canónico.
UPDATE registros_tiempos
SET sector_id = (SELECT id FROM sectores WHERE nombre_sector = 'Corte Placares')
WHERE sector_id = (SELECT id FROM sectores WHERE nombre_sector = 'Seccionadora A')
  AND EXISTS (SELECT 1 FROM sectores WHERE nombre_sector = 'Corte Placares');

-- 1.2 Reparar la clasificación de los compartidos canónicos.
UPDATE sectores
SET linea_area = 'Compartido', orden_flujo = 50, es_compartido = true
WHERE nombre_sector = 'Colocación de Herrajes';

UPDATE sectores
SET linea_area = 'Compartido', orden_flujo = 60, es_compartido = true
WHERE nombre_sector = 'Control de Calidad';

UPDATE sectores
SET linea_area = 'Compartido', orden_flujo = 70, es_compartido = true
WHERE nombre_sector = 'Embalaje Final';

-- 1.3 Desactivar duplicados heredados (sin borrar: preservan historial y FKs).
UPDATE sectores
SET activo = false
WHERE nombre_sector IN (
  -- Placares: modelo viejo por máquina
  'Seccionadora A',
  'Seccionadora / Corte',
  'Enfiladora',
  'Pantógrafo CNC / Mecanizado',
  'Armado de Cajoneras',

  -- Cocinas: modelo viejo por máquina
  'Seccionadora B / Corte Módulos',
  'Seccionadora B',
  'Enfilado de Cantos Cocina',
  'Mecanizado de Puertas de Cocina',
  'Armado de Módulos de Cocina',
  'Secuenciado y Distribución de Piezas',

  -- Compartidos de máquina (no son etapas de proceso)
  'Enfiladora A',
  'Enfiladora B',
  'Pantógrafo Nanxing',
  'Pantógrafo / Mecanizado',
  'Mecanizado',

  -- Especiales duplicados
  'Puertas de Vidrio',
  'Lustre',
  'Especiales'
);

-- 1.4 Abortar si quedó alguna superposición (protege la transacción).
DO $$
DECLARE
  duplicadas int;
  especiales int;
BEGIN
  SELECT count(*) INTO duplicadas
  FROM (
    SELECT linea_area, orden_flujo
    FROM sectores
    WHERE activo AND clave_especial IS NULL
    GROUP BY linea_area, orden_flujo
    HAVING count(*) > 1
  ) d;

  SELECT count(*) INTO especiales
  FROM (
    SELECT clave_especial
    FROM sectores
    WHERE activo AND clave_especial IS NOT NULL
    GROUP BY clave_especial
    HAVING count(*) > 1
  ) e;

  IF duplicadas > 0 OR especiales > 0 THEN
    RAISE EXCEPTION
      'Reconciliación incompleta: % etapas superpuestas, % especiales duplicados',
      duplicadas, especiales;
  END IF;
END $$;

COMMIT;

-- ----------------------------------------------------------------------------
-- 2. VERIFICACIÓN (esperado: 7 troncales por línea, 4 especiales, 3 compartidas)
-- ----------------------------------------------------------------------------
SELECT id, nombre_sector, nombre_corto, linea_area, orden_flujo,
       es_compartido, clave_especial, activo
FROM sectores
ORDER BY activo DESC, linea_area, orden_flujo, id;

-- Huérfanos: ningún registro debe quedar apuntando a un sector inactivo.
SELECT r.id, r.sector_id, s.nombre_sector, s.activo
FROM registros_tiempos r
JOIN sectores s ON s.id = r.sector_id
WHERE s.activo = false;
