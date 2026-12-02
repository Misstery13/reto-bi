"""
Capa de procesamiento analitico.

Todas las agregaciones, indicadores y la regla de decision se resuelven en
PostgreSQL mediante consultas parametrizadas. El modulo no guarda datos en
memoria ni contiene valores escritos a mano: cada respuesta sale de la base.

Los parametros del simulador viajan como parametros de consulta (:umbral_...),
nunca concatenados al SQL, de modo que no alteran los datos almacenados y no
abren la puerta a inyeccion.
"""

from sqlalchemy import text

# Granularidad de la tabla de origen, documentada para la interfaz.
GRANULARIDAD = ("Una fila por canton evaluado dentro de un escenario. "
                "Los tres escenarios son variantes independientes de los mismos "
                "datos, no periodos de tiempo: no deben sumarse entre si.")

UMBRAL_INDICE_ORIGINAL = 70.0
UMBRAL_POBLACION_ORIGINAL = 30000

# Subconsulta base: reclasifica el escenario con los umbrales recibidos y
# aplica los filtros de exploracion. Se reutiliza en casi todos los endpoints.
_BASE = """
WITH clasificado AS (
    SELECT d.provincia,
           d.canton,
           d.cabecera,
           d.poblacion,
           d.superficie_km2,
           d.dias_observados,
           d.dias_secos,
           d.pct_dias_secos,
           d.precip_total_mm,
           d.temp_media_c,
           d.confort_termico,
           d.indice_playa,
           d.clasificacion AS clasificacion_original,
           d.prioridad     AS prioridad_original,
           CASE
             WHEN d.indice_playa >= :umbral_indice
              AND d.poblacion    >= :umbral_poblacion THEN 'PRIORITARIO'
             WHEN d.indice_playa >= :umbral_indice
               OR d.poblacion    >= :umbral_poblacion THEN 'SEGUNDA LINEA'
             ELSE 'DESCARTADO'
           END AS clasificacion
    FROM reto_etl.decision_cantones d
    WHERE d.escenario = :escenario
      AND (:sin_filtro_provincia OR d.provincia = ANY(:provincias))
      AND d.poblacion BETWEEN :poblacion_min AND :poblacion_max
),
rankeado AS (
    SELECT c.*,
           CASE WHEN c.clasificacion = 'PRIORITARIO'
                THEN ROW_NUMBER() OVER (
                       PARTITION BY (c.clasificacion = 'PRIORITARIO')
                       ORDER BY c.indice_playa DESC, c.poblacion DESC)
           END AS prioridad
    FROM clasificado c
)
"""


def _parametros(escenario, provincias, poblacion_min, poblacion_max,
                umbral_indice, umbral_poblacion):
    return {
        "escenario": escenario,
        "provincias": list(provincias) if provincias else [],
        "sin_filtro_provincia": not bool(provincias),
        "poblacion_min": int(poblacion_min),
        "poblacion_max": int(poblacion_max),
        "umbral_indice": float(umbral_indice),
        "umbral_poblacion": int(umbral_poblacion),
    }


# ---------------------------------------------------------------- metadatos
SQL_ESCENARIOS = text("""
    SELECT escenario,
           COUNT(*)      AS cantones,
           MAX(cargado_en) AS actualizado
    FROM reto_etl.decision_cantones
    GROUP BY escenario
    ORDER BY escenario
""")

SQL_PROVINCIAS = text("""
    SELECT DISTINCT provincia
    FROM reto_etl.decision_cantones
    ORDER BY provincia
""")

SQL_RANGOS = text("""
    SELECT MIN(poblacion)    AS poblacion_min,
           MAX(poblacion)    AS poblacion_max,
           MIN(indice_playa) AS indice_min,
           MAX(indice_playa) AS indice_max
    FROM reto_etl.decision_cantones
""")


# ---------------------------------------------------------------- detalle
SQL_DETALLE = text(_BASE + """
    SELECT provincia, canton, cabecera, poblacion, superficie_km2,
           dias_observados, dias_secos, pct_dias_secos, precip_total_mm,
           temp_media_c, confort_termico, indice_playa,
           clasificacion, prioridad,
           clasificacion_original, prioridad_original,
           (clasificacion IS DISTINCT FROM clasificacion_original) AS cambio_simulacion
    FROM rankeado
    ORDER BY (prioridad IS NULL), prioridad, indice_playa DESC
""")


# ---------------------------------------------------------------- KPI
# Los seis indicadores se calculan en una sola pasada sobre el conjunto ya
# filtrado, de modo que siempre son coherentes con la tabla y los graficos.
SQL_KPI = text(_BASE + """
    SELECT COUNT(*)                                                       AS evaluados,
           COUNT(*) FILTER (WHERE clasificacion = 'PRIORITARIO')          AS prioritarios,
           COUNT(*) FILTER (WHERE clasificacion = 'SEGUNDA LINEA')        AS segunda_linea,
           COUNT(*) FILTER (WHERE clasificacion = 'DESCARTADO')           AS descartados,
           COUNT(*) FILTER (WHERE clasificacion_original = 'PRIORITARIO') AS prioritarios_originales,
           ROUND(AVG(indice_playa), 1)                                    AS indice_promedio,
           ROUND(AVG(pct_dias_secos), 1)                                  AS dias_secos_promedio,
           ROUND(AVG(temp_media_c), 1)                                    AS temp_promedio,
           COALESCE(SUM(poblacion) FILTER (WHERE clasificacion = 'PRIORITARIO'), 0) AS poblacion_cubierta,
           COALESCE(SUM(poblacion), 0)                                    AS poblacion_total,
           ROUND(MAX(indice_playa), 1)                                    AS indice_maximo,
           ROUND(MIN(indice_playa), 1)                                    AS indice_minimo
    FROM rankeado
""")


# ---------------------------------------------------------------- roll-up
# Composicion por provincia: alimenta el grafico de barras apiladas y
# corresponde a la operacion OLAP de roll-up (canton -> provincia).
SQL_POR_PROVINCIA = text(_BASE + """
    SELECT provincia,
           COUNT(*)                                               AS cantones,
           COUNT(*) FILTER (WHERE clasificacion = 'PRIORITARIO')   AS prioritarios,
           COUNT(*) FILTER (WHERE clasificacion = 'SEGUNDA LINEA') AS segunda_linea,
           COUNT(*) FILTER (WHERE clasificacion = 'DESCARTADO')    AS descartados,
           ROUND(AVG(indice_playa), 1)                            AS indice_promedio,
           SUM(poblacion)                                         AS poblacion
    FROM rankeado
    GROUP BY provincia
    ORDER BY prioritarios DESC, indice_promedio DESC
""")


# ---------------------------------------------------------------- comparacion
# Cruza el escenario base con una variante para identificar que cantones
# entran, salen o cambian de posicion. Usa los umbrales originales del ETL,
# porque el proposito es comparar escenarios y no simular.
SQL_COMPARACION = text("""
    WITH b AS (
        SELECT provincia, canton, poblacion, indice_playa,
               clasificacion, prioridad
        FROM reto_etl.decision_cantones
        WHERE escenario = 'base'
    ),
    v AS (
        SELECT provincia, canton, poblacion, indice_playa,
               clasificacion, prioridad
        FROM reto_etl.decision_cantones
        WHERE escenario = :variante
    )
    SELECT COALESCE(b.provincia, v.provincia)        AS provincia,
           COALESCE(b.canton, v.canton)              AS canton,
           b.poblacion                               AS poblacion_base,
           v.poblacion                               AS poblacion_variante,
           b.indice_playa                            AS indice_base,
           v.indice_playa                            AS indice_variante,
           b.clasificacion                           AS clasificacion_base,
           v.clasificacion                           AS clasificacion_variante,
           b.prioridad                               AS prioridad_base,
           v.prioridad                               AS prioridad_variante,
           CASE
             WHEN b.canton IS NULL                                        THEN 'APARECE'
             WHEN v.canton IS NULL                                        THEN 'DESAPARECE'
             WHEN b.clasificacion IS DISTINCT FROM v.clasificacion        THEN 'CAMBIA CLASIFICACION'
             WHEN b.prioridad     IS DISTINCT FROM v.prioridad            THEN 'CAMBIA POSICION'
             ELSE 'SIN CAMBIO'
           END AS efecto
    FROM b FULL OUTER JOIN v USING (provincia, canton)
    ORDER BY (CASE
                WHEN b.clasificacion IS DISTINCT FROM v.clasificacion THEN 0
                WHEN b.prioridad     IS DISTINCT FROM v.prioridad     THEN 1
                ELSE 2 END),
             COALESCE(b.indice_playa, v.indice_playa) DESC
""")


# ---------------------------------------------------------------- drill-down
# Ficha individual de un canton: el ultimo nivel de la navegacion.
SQL_FICHA = text("""
    SELECT d.*,
           (SELECT ROUND(AVG(x.indice_playa), 1)
            FROM reto_etl.decision_cantones x
            WHERE x.escenario = d.escenario AND x.provincia = d.provincia)
             AS indice_promedio_provincia,
           (SELECT COUNT(*)
            FROM reto_etl.decision_cantones x
            WHERE x.escenario = d.escenario AND x.indice_playa > d.indice_playa)
             AS cantones_por_encima
    FROM reto_etl.decision_cantones d
    WHERE d.escenario = :escenario
      AND d.provincia = :provincia
      AND d.canton    = :canton
""")


def filas(conexion, sql, **kwargs):
    """Ejecuta una consulta y devuelve una lista de diccionarios."""
    resultado = conexion.execute(sql, kwargs)
    columnas = list(resultado.keys())
    return [dict(zip(columnas, fila)) for fila in resultado.fetchall()]


def analisis(conexion, escenario, provincias, poblacion_min, poblacion_max,
             umbral_indice, umbral_poblacion):
    """Devuelve KPI, detalle y composicion por provincia en una sola llamada."""
    p = _parametros(escenario, provincias, poblacion_min, poblacion_max,
                    umbral_indice, umbral_poblacion)
    kpi = filas(conexion, SQL_KPI, **p)[0]
    detalle = filas(conexion, SQL_DETALLE, **p)
    provincia = filas(conexion, SQL_POR_PROVINCIA, **p)

    evaluados = int(kpi["evaluados"] or 0)
    prioritarios = int(kpi["prioritarios"] or 0)
    originales = int(kpi["prioritarios_originales"] or 0)

    kpi["tasa_cumplimiento"] = round(100.0 * prioritarios / evaluados, 1) if evaluados else 0.0
    kpi["variacion_vs_original"] = prioritarios - originales
    kpi["simulacion_activa"] = (
        float(umbral_indice) != UMBRAL_INDICE_ORIGINAL
        or int(umbral_poblacion) != UMBRAL_POBLACION_ORIGINAL)

    return {"kpi": kpi, "detalle": detalle, "por_provincia": provincia,
            "granularidad": GRANULARIDAD}
