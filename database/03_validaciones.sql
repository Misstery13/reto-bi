-- =====================================================================
-- RETO BI - CONSULTAS DE VALIDACION
--
-- Cada bloque comprueba, con SQL independiente, que lo que muestra el
-- dashboard coincide con lo que hay realmente en PostgreSQL. Las
-- condiciones replican las que aplica la aplicacion.
--
-- Ejecutar:
--   docker compose exec -T postgres psql -U bi_user -d bi_database \
--       -v ON_ERROR_STOP=1 -f /sql/03_validaciones.sql
-- =====================================================================
\pset border 2
SET search_path TO reto_etl;

\echo '=== V1. KPI del escenario base con los umbrales originales ==========='
-- Esperado (pantalla "Vista general", sin filtros):
--   evaluados 30 | prioritarios 17 | cumplimiento 56.7 % | indice medio 79.7
--   poblacion cubierta 1 710 525
SELECT COUNT(*)                                                AS evaluados,
       COUNT(*) FILTER (WHERE indice_playa >= 70
                          AND poblacion    >= 30000)           AS prioritarios,
       ROUND(100.0 * COUNT(*) FILTER (WHERE indice_playa >= 70
                                        AND poblacion    >= 30000) / COUNT(*), 1)
                                                               AS tasa_cumplimiento,
       ROUND(AVG(indice_playa), 1)                             AS indice_promedio,
       SUM(poblacion) FILTER (WHERE indice_playa >= 70
                                AND poblacion    >= 30000)     AS poblacion_cubierta,
       ROUND(AVG(pct_dias_secos), 1)                           AS dias_secos_promedio
FROM decision_cantones
WHERE escenario = 'base';

\echo ''
\echo '=== V2. La clasificacion almacenada reproduce la regla de decision ==='
-- Esperado: 0 filas. Si alguna aparece, la columna clasificacion no
-- corresponde con los umbrales originales y el dashboard estaria mintiendo.
SELECT escenario, canton, indice_playa, poblacion, clasificacion
FROM decision_cantones
WHERE clasificacion <> CASE
        WHEN indice_playa >= 70 AND poblacion >= 30000 THEN 'PRIORITARIO'
        WHEN indice_playa >= 70 OR  poblacion >= 30000 THEN 'SEGUNDA LINEA'
        ELSE 'DESCARTADO' END;

\echo ''
\echo '=== V3. El indicador derivado es reproducible ========================'
-- indice_playa = 0.6 * pct_dias_secos + 0.4 * confort_termico
-- Esperado: 0 filas fuera de la tolerancia de redondeo.
SELECT escenario, canton, indice_playa,
       ROUND(0.6 * pct_dias_secos + 0.4 * confort_termico, 1) AS recalculado
FROM decision_cantones
WHERE ABS(indice_playa - (0.6 * pct_dias_secos + 0.4 * confort_termico)) > 0.06;

\echo ''
\echo '=== V4. Coherencia de los tres escenarios con el proceso ETL ========='
-- Esperado: base 30/17, prueba_1 30/16, prueba_2 30/17.
SELECT escenario,
       COUNT(*)                                              AS cantones,
       COUNT(*) FILTER (WHERE clasificacion = 'PRIORITARIO') AS prioritarios,
       COUNT(DISTINCT canton)                                AS cantones_distintos,
       ROUND(AVG(indice_playa), 1)                           AS indice_promedio
FROM decision_cantones
GROUP BY escenario
ORDER BY escenario;

\echo ''
\echo '=== V5. Prueba 1 - el cambio altera la decision ======================'
-- Esperado: Manta pasa de PRIORITARIO puesto 1 a SEGUNDA LINEA sin puesto,
-- conservando identico su indice_playa, porque solo cambio la poblacion.
SELECT b.canton,
       b.poblacion    AS poblacion_base,  v.poblacion    AS poblacion_prueba1,
       b.indice_playa AS indice_base,     v.indice_playa AS indice_prueba1,
       b.clasificacion AS clase_base,     v.clasificacion AS clase_prueba1,
       b.prioridad     AS puesto_base,    v.prioridad     AS puesto_prueba1
FROM decision_cantones b
JOIN decision_cantones v USING (provincia, canton)
WHERE b.escenario = 'base' AND v.escenario = 'prueba_1'
  AND (b.clasificacion IS DISTINCT FROM v.clasificacion);

\echo ''
\echo '=== V6. Prueba 2 - el cambio conserva la decision ===================='
-- Esperado: 0 filas. Ningun canton cambia de indice, clasificacion ni puesto.
SELECT b.canton, b.clasificacion AS clase_base, v.clasificacion AS clase_prueba2,
       b.prioridad AS puesto_base, v.prioridad AS puesto_prueba2
FROM decision_cantones b
JOIN decision_cantones v USING (provincia, canton)
WHERE b.escenario = 'base' AND v.escenario = 'prueba_2'
  AND (b.clasificacion IS DISTINCT FROM v.clasificacion
    OR b.prioridad     IS DISTINCT FROM v.prioridad
    OR b.indice_playa  IS DISTINCT FROM v.indice_playa);

\echo ''
\echo '=== V7. Simulacion con umbrales 85 / 50000 ==========================='
-- Debe coincidir con lo que muestra el simulador al mover los deslizadores.
SELECT COUNT(*) FILTER (WHERE clasificacion_simulada = 'PRIORITARIO')   AS prioritarios_simulados,
       COUNT(*) FILTER (WHERE clasificacion_original = 'PRIORITARIO')   AS prioritarios_originales,
       COUNT(*) FILTER (WHERE clasificacion_simulada = 'DESCARTADO')    AS descartados_simulados,
       COUNT(*) FILTER (WHERE clasificacion_simulada
                           IS DISTINCT FROM clasificacion_original)     AS cantones_que_cambian
FROM reto_etl.fn_clasificar('base', 85, 50000);

\echo ''
\echo '=== V8. Filtro por provincia (operacion dice) ========================'
-- Debe coincidir con el dashboard tras pulsar el chip de cada provincia.
SELECT provincia,
       COUNT(*)                                              AS cantones,
       COUNT(*) FILTER (WHERE clasificacion = 'PRIORITARIO') AS prioritarios,
       ROUND(AVG(indice_playa), 1)                           AS indice_promedio
FROM decision_cantones
WHERE escenario = 'base'
GROUP BY provincia
ORDER BY prioritarios DESC;

\echo ''
\echo '=== V9. Seleccion sin resultados ====================================='
-- Poblacion entre 280 000 y 300 000: no hay ningun canton en ese tramo.
-- Esperado: 0. El dashboard debe mostrar el mensaje de estado vacio.
SELECT COUNT(*) AS cantones_en_el_tramo
FROM decision_cantones
WHERE escenario = 'base' AND poblacion BETWEEN 280000 AND 300000;

\echo ''
\echo '=== V10. Integridad de la tabla ======================================'
-- Esperado: sin duplicados, sin nulos en las columnas que usan los KPI y
-- todos los indices dentro del rango 0-100.
SELECT (SELECT COUNT(*) FROM (
          SELECT escenario, provincia, canton
          FROM decision_cantones
          GROUP BY 1,2,3 HAVING COUNT(*) > 1) d)                AS claves_duplicadas,
       (SELECT COUNT(*) FROM decision_cantones
         WHERE indice_playa IS NULL OR poblacion IS NULL
            OR clasificacion IS NULL)                           AS nulos_criticos,
       (SELECT COUNT(*) FROM decision_cantones
         WHERE indice_playa < 0 OR indice_playa > 100)          AS indices_fuera_de_rango,
       (SELECT COUNT(*) FROM decision_cantones
         WHERE clasificacion = 'PRIORITARIO' AND prioridad IS NULL) AS prioritarios_sin_puesto;
