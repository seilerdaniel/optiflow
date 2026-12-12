-- ============================================================================
-- OptiFlow · Configuración de planta (Tanda 1)
-- ----------------------------------------------------------------------------
-- Migración ADITIVA e idempotente. Crea la tabla de parámetros operativos y
-- asegura la fila única (id = 1). Se puede ejecutar más de una vez.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS configuracion_planta (
  id smallint PRIMARY KEY DEFAULT 1,
  nombre_planta varchar(120) NOT NULL DEFAULT 'De Otro Tiempo',
  zona_horaria varchar(60) NOT NULL DEFAULT 'America/Argentina/Buenos_Aires',
  leyenda_hoja_ruta text NOT NULL DEFAULT 'Hoja de ruta generada por OptiFlow · De Otro Tiempo · Uso interno de planta.',
  destino_qr varchar(60) NOT NULL DEFAULT '/terminal',
  umbral_alerta_default_minutos integer NOT NULL DEFAULT 240,
  politica_etapa_concurrente varchar(30) NOT NULL DEFAULT 'permitir_con_aviso',
  autocerrar_ot boolean NOT NULL DEFAULT true,
  accion_nc_qms varchar(30) NOT NULL DEFAULT 'alertar',
  actualizado_por varchar(120),
  fecha_actualizacion timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT configuracion_planta_fila_unica CHECK (id = 1)
);

INSERT INTO configuracion_planta (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;

COMMIT;
