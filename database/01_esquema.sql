-- =====================================================================
-- RETO BI - ESQUEMA ANALITICO
-- Proyecto: Costa Analitica - priorizacion de cantones para turismo de playa
-- Motor: PostgreSQL 17 (contenedor Docker, ver docker-compose.yml)
--
-- Esta tabla es la salida del proceso ETL de la actividad anterior
-- (Reto ETL: dos fuentes, una decision). Granularidad:
--   UNA FILA = UN CANTON EVALUADO DENTRO DE UN ESCENARIO.
-- Los tres escenarios son variantes independientes de los mismos datos,
-- no periodos de tiempo: nunca deben sumarse entre si.
-- =====================================================================

CREATE SCHEMA IF NOT EXISTS reto_etl;
SET search_path TO reto_etl;

DROP TABLE IF EXISTS reto_etl.decision_cantones;

CREATE TABLE reto_etl.decision_cantones (
    escenario        TEXT      NOT NULL,
    provincia        TEXT      NOT NULL,
    canton           TEXT      NOT NULL,
    cabecera         TEXT,
    poblacion        INTEGER   NOT NULL CHECK (poblacion >= 0),
    superficie_km2   NUMERIC,
    dias_observados  INTEGER   NOT NULL CHECK (dias_observados > 0),
    dias_secos       INTEGER   NOT NULL CHECK (dias_secos >= 0),
    pct_dias_secos   NUMERIC   NOT NULL CHECK (pct_dias_secos BETWEEN 0 AND 100),
    precip_total_mm  NUMERIC   NOT NULL CHECK (precip_total_mm >= 0),
    temp_media_c     NUMERIC   NOT NULL,
    confort_termico  NUMERIC   NOT NULL CHECK (confort_termico BETWEEN 0 AND 100),
    indice_playa     NUMERIC   NOT NULL CHECK (indice_playa BETWEEN 0 AND 100),
    clasificacion    TEXT      NOT NULL
                     CHECK (clasificacion IN ('PRIORITARIO', 'SEGUNDA LINEA', 'DESCARTADO')),
    prioridad        INTEGER,
    cargado_en       TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Un canton no puede aparecer dos veces dentro del mismo escenario.
    -- Es la red de seguridad frente a duplicados en la fuente.
    PRIMARY KEY (escenario, provincia, canton)
);

CREATE INDEX idx_dc_escenario  ON reto_etl.decision_cantones (escenario);
CREATE INDEX idx_dc_provincia  ON reto_etl.decision_cantones (escenario, provincia);
CREATE INDEX idx_dc_indice     ON reto_etl.decision_cantones (escenario, indice_playa DESC);

COMMENT ON TABLE  reto_etl.decision_cantones IS
    'Un registro por canton evaluado dentro de un escenario del proceso ETL.';
COMMENT ON COLUMN reto_etl.decision_cantones.indice_playa IS
    'Indicador derivado 0-100: 0.6 * pct_dias_secos + 0.4 * confort_termico.';
COMMENT ON COLUMN reto_etl.decision_cantones.clasificacion IS
    'Resultado de la regla de decision con los umbrales originales (indice >= 70 y poblacion >= 30000).';
COMMENT ON COLUMN reto_etl.decision_cantones.prioridad IS
    'Posicion en el ranking entre los PRIORITARIO; NULL para el resto.';

-- ---------------------------------------------------------------------
-- VISTA DE CONSUMO
-- Expone el detalle con los umbrales originales ya aplicados. La
-- aplicacion la usa para la vista por defecto; para el simulador vuelve
-- a clasificar con los umbrales que envia el usuario, sin escribir nada.
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW reto_etl.vw_detalle_cantones AS
SELECT escenario,
       provincia,
       canton,
       cabecera,
       poblacion,
       superficie_km2,
       dias_observados,
       dias_secos,
       pct_dias_secos,
       precip_total_mm,
       temp_media_c,
       confort_termico,
       indice_playa,
       clasificacion   AS clasificacion_original,
       prioridad       AS prioridad_original,
       cargado_en
FROM reto_etl.decision_cantones;

-- ---------------------------------------------------------------------
-- FUNCION DE SIMULACION
-- Reclasifica los cantones con los umbrales recibidos como parametros.
-- Es de solo lectura: no modifica ni una fila de la tabla original.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION reto_etl.fn_clasificar(
    p_escenario        TEXT,
    p_umbral_indice    NUMERIC DEFAULT 70,
    p_umbral_poblacion INTEGER DEFAULT 30000)
RETURNS TABLE (
    provincia              TEXT,
    canton                 TEXT,
    poblacion              INTEGER,
    indice_playa           NUMERIC,
    pct_dias_secos         NUMERIC,
    temp_media_c           NUMERIC,
    clasificacion_simulada TEXT,
    prioridad_simulada     BIGINT,
    clasificacion_original TEXT,
    prioridad_original     INTEGER)
LANGUAGE sql STABLE AS $$
    WITH calculado AS (
        SELECT d.provincia, d.canton, d.poblacion, d.indice_playa,
               d.pct_dias_secos, d.temp_media_c,
               CASE
                 WHEN d.indice_playa >= p_umbral_indice
                  AND d.poblacion    >= p_umbral_poblacion THEN 'PRIORITARIO'
                 WHEN d.indice_playa >= p_umbral_indice
                   OR d.poblacion    >= p_umbral_poblacion THEN 'SEGUNDA LINEA'
                 ELSE 'DESCARTADO'
               END AS clasificacion_simulada,
               d.clasificacion AS clasificacion_original,
               d.prioridad     AS prioridad_original
        FROM reto_etl.decision_cantones d
        WHERE d.escenario = p_escenario
    )
    SELECT c.provincia, c.canton, c.poblacion, c.indice_playa,
           c.pct_dias_secos, c.temp_media_c,
           c.clasificacion_simulada,
           CASE WHEN c.clasificacion_simulada = 'PRIORITARIO'
                THEN ROW_NUMBER() OVER (
                       PARTITION BY (c.clasificacion_simulada = 'PRIORITARIO')
                       ORDER BY c.indice_playa DESC, c.poblacion DESC)
           END AS prioridad_simulada,
           c.clasificacion_original,
           c.prioridad_original
    FROM calculado c;
$$;

COMMENT ON FUNCTION reto_etl.fn_clasificar IS
    'Reclasifica un escenario con umbrales parametricos. Solo lectura: el simulador nunca altera los datos del ETL.';
