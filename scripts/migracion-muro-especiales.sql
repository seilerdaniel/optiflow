-- ============================================================================
-- OptiFlow · Muro y Control de Calidad · Especiales
-- ----------------------------------------------------------------------------
-- Migración ADITIVA e idempotente. Crea el tablero de ítems, las etapas no
-- secuenciales de máquinas, el control de reprocesos y la Cruz de Seguridad.
-- No modifica la ruta troncal de OTs ni el módulo Especiales existente.
-- ============================================================================

BEGIN;

-- 1. Ítems del Muro de Especiales.
CREATE TABLE IF NOT EXISTS muro_especiales_items (
  id bigserial PRIMARY KEY,
  ot_id bigint REFERENCES ordenes_trabajo(id) ON DELETE SET NULL,
  numero_ot varchar(60),
  ot_cliente varchar(60),
  cliente_nombre varchar(160) NOT NULL,
  linea varchar(20) NOT NULL DEFAULT 'Placares',
  fecha_ingreso_especiales date NOT NULL DEFAULT CURRENT_DATE,
  fecha_limite_entrega date,
  fecha_real_entrega date,
  tipo_pieza varchar(160) NOT NULL,
  cantidad integer NOT NULL DEFAULT 1,
  detalles text,
  medidas varchar(160),
  especificaciones text,
  lleva_lustre boolean NOT NULL DEFAULT false,
  tipo_lustre varchar(20) NOT NULL DEFAULT 'Ninguno',
  lleva_led boolean NOT NULL DEFAULT false,
  detalle_led varchar(200),
  enchapado_origen varchar(20) NOT NULL DEFAULT 'Fabrica',
  enchapador_nombre varchar(120),
  estado_muro varchar(20) NOT NULL DEFAULT 'Pendiente',
  encargado_id bigint REFERENCES operarios(id) ON DELETE SET NULL,
  operario_responsable_id bigint REFERENCES operarios(id) ON DELETE SET NULL,
  activo boolean NOT NULL DEFAULT true,
  creado_por_usuario_id bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  archivado_por_usuario_id bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  archivado_en timestamptz
);

CREATE INDEX IF NOT EXISTS idx_muro_items_linea_estado
  ON muro_especiales_items (linea, estado_muro);
CREATE INDEX IF NOT EXISTS idx_muro_items_ot
  ON muro_especiales_items (numero_ot);
CREATE INDEX IF NOT EXISTS idx_muro_items_activo
  ON muro_especiales_items (activo, archivado_en);
CREATE INDEX IF NOT EXISTS idx_muro_items_entrega
  ON muro_especiales_items (fecha_limite_entrega);

-- 2. Etapas no secuenciales por ítem.
CREATE TABLE IF NOT EXISTS muro_especiales_etapas (
  id bigserial PRIMARY KEY,
  item_id bigint NOT NULL REFERENCES muro_especiales_items(id) ON DELETE CASCADE,
  etapa varchar(40) NOT NULL,
  aplicada boolean NOT NULL DEFAULT false,
  completada boolean NOT NULL DEFAULT false,
  fecha_inicio date,
  fecha_fin date,
  fecha_real date,
  operario_id bigint REFERENCES operarios(id) ON DELETE SET NULL,
  observacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_muro_item_etapa
  ON muro_especiales_etapas (item_id, etapa);
CREATE INDEX IF NOT EXISTS idx_muro_etapas_item
  ON muro_especiales_etapas (item_id);

-- 3. Control de reprocesos.
CREATE TABLE IF NOT EXISTS muro_especiales_reprocesos (
  id bigserial PRIMARY KEY,
  item_id bigint REFERENCES muro_especiales_items(id) ON DELETE SET NULL,
  ot_id bigint REFERENCES ordenes_trabajo(id) ON DELETE SET NULL,
  numero_ot varchar(60),
  cliente_nombre varchar(160),
  pieza_afectada varchar(160) NOT NULL,
  cantidad_afectada integer NOT NULL DEFAULT 1,
  motivo varchar(40) NOT NULL,
  detalle_motivo text,
  estado_resolucion varchar(20) NOT NULL DEFAULT 'Abierto',
  fecha_registro date NOT NULL DEFAULT CURRENT_DATE,
  fecha_resolucion date,
  creado_por_usuario_id bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_muro_reprocesos_estado
  ON muro_especiales_reprocesos (estado_resolucion, fecha_registro);
CREATE INDEX IF NOT EXISTS idx_muro_reprocesos_item
  ON muro_especiales_reprocesos (item_id);

-- 4. Cruz de Seguridad del sector.
CREATE TABLE IF NOT EXISTS muro_especiales_seguridad (
  id bigserial PRIMARY KEY,
  sector_nombre varchar(60) NOT NULL,
  dias_sin_accidentes integer NOT NULL DEFAULT 0,
  fecha_inicio_racha date,
  ultimo_incidente_fecha date,
  maquinas_riesgo text,
  notas_seguridad text,
  actualizado_por varchar(120),
  fecha_actualizacion timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_muro_seguridad_sector
  ON muro_especiales_seguridad (sector_nombre);

-- 5. Fila única de seguridad. No pisa datos existentes.
INSERT INTO muro_especiales_seguridad (
  sector_nombre,
  dias_sin_accidentes,
  maquinas_riesgo,
  notas_seguridad
)
VALUES (
  'Especiales',
  0,
  'Sierra Garlopa, Cepillo, Escuadradora, Tupí, Pantógrafo, Lijado, Armado, Pegado',
  'Cruz de Seguridad del sector Especiales. Registrar incidentes y mantener actualizada la racha.'
)
ON CONFLICT (sector_nombre) DO NOTHING;

COMMIT;
