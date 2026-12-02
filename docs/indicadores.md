# Diccionario de indicadores (KPI)

Seis indicadores, todos calculados en PostgreSQL sobre el conjunto ya filtrado,
en una sola consulta (`SQL_KPI` en `backend/consultas.py`), de modo que siempre
son coherentes entre sí y con los gráficos y la tabla.

**Granularidad común:** un cantón evaluado dentro de un escenario.
**Filtros aplicables a todos:** escenario, provincia, rango de población y los
dos umbrales del simulador.

Los valores de ejemplo corresponden al **escenario base, sin filtros, con los
umbrales originales** (índice ≥ 70 y población ≥ 30 000).

---

## KPI 1 · Cantones evaluados

| | |
|---|---|
| **Significado** | Cuántos cantones entran en el análisis con los filtros activos. Es el denominador de todo lo demás. |
| **Fórmula** | `COUNT(*)` sobre los cantones del escenario que pasan los filtros |
| **Unidad** | Cantones (número entero) |
| **Referencia** | 30 cantones en el universo completo de las tres provincias |
| **Dirección esperada** | Ninguna. No es un indicador a maximizar: describe el tamaño del universo. Si baja mucho al filtrar, las demás cifras pierden representatividad. |
| **Valor de ejemplo** | **30** |
| **Interpretación** | Dos de los 32 cantones de las tres provincias quedaron sin datos climáticos en el ETL por no encontrar coincidencia en el geocodificador, y no se inventó su valor. |
| **Responsable** | Analista de la dirección de turismo |
| **Acción que orienta** | Avisa de cuándo un filtro dejó la muestra demasiado pequeña para concluir algo. |

## KPI 2 · Cantones prioritarios

| | |
|---|---|
| **Significado** | Cantones que cumplen **las dos** condiciones de la regla de decisión. Son los destinatarios de la campaña. |
| **Fórmula** | `COUNT(*) FILTER (WHERE indice_playa >= umbral_indice AND poblacion >= umbral_poblacion)` |
| **Unidad** | Cantones (número entero) |
| **Referencia** | 17 con los umbrales originales |
| **Dirección esperada** | Sin dirección propia: debe caber en el presupuesto. Demasiados significa que la regla no discrimina; muy pocos, que deja fuera destinos válidos. |
| **Valor de ejemplo** | **17** |
| **Interpretación** | Con la regla original, algo más de la mitad del universo entra en la campaña. Es una lista todavía larga para un presupuesto acotado: el simulador sirve para ajustarla. |
| **Responsable** | Director de turismo provincial |
| **Acción que orienta** | Es la lista que se lleva a la mesa de aprobación del plan de medios. |

## KPI 3 · Tasa de cumplimiento

| | |
|---|---|
| **Significado** | Qué proporción del universo evaluado supera la regla. Mide lo exigente que es la regla, no lo bueno que es el territorio. |
| **Fórmula** | `100 × prioritarios / evaluados` |
| **Unidad** | Porcentaje, un decimal |
| **Referencia** | 56,7 % con los umbrales originales y sin filtros |
| **Dirección esperada** | Hacia una banda intermedia (del 20 % al 60 %). Cerca del 100 % la regla no filtra; cerca del 0 % es inaplicable. |
| **Valor de ejemplo** | **56,7 %** |
| **Interpretación** | La regla está en el límite alto de lo útil: deja pasar a más de la mitad. Endurecer el umbral del índice a 85 la baja al 20 %. |
| **Responsable** | Analista |
| **Acción que orienta** | Decide si hay que endurecer la regla antes de repartir el presupuesto. |

## KPI 4 · Índice de playa promedio

| | |
|---|---|
| **Significado** | Calidad climática media del conjunto filtrado, en la escala del indicador derivado del ETL. |
| **Fórmula** | `AVG(indice_playa)`, donde `indice_playa = 0,6 × pct_dias_secos + 0,4 × confort_termico` |
| **Unidad** | Puntos sobre 100, un decimal |
| **Referencia** | 79,7 en el universo completo. Por provincia: Santa Elena 86,7 · Manabí 85,2 · Esmeraldas 57,3 |
| **Dirección esperada** | Hacia arriba. Más puntos equivalen a más días secos y a una temperatura más cercana a los 26 °C. |
| **Valor de ejemplo** | **79,7** |
| **Interpretación** | La media general es alta, pero esconde una diferencia enorme entre provincias: el promedio de Esmeraldas está 28 puntos por debajo del de Manabí. |
| **Responsable** | Analista |
| **Acción que orienta** | Comparar provincias y detectar que el promedio global no representa a todas por igual. |

## KPI 5 · Población cubierta

| | |
|---|---|
| **Significado** | Habitantes que suman los cantones prioritarios. Sustituto del alcance potencial de la campaña y de la capacidad instalada de servicios. |
| **Fórmula** | `SUM(poblacion) FILTER (WHERE clasificacion = 'PRIORITARIO')` |
| **Unidad** | Habitantes |
| **Referencia** | 2 371 838 habitantes en el universo evaluado |
| **Dirección esperada** | Hacia arriba, a igualdad de número de cantones: más alcance por el mismo esfuerzo. |
| **Valor de ejemplo** | **1 710 525** (72,1 % de la población evaluada) |
| **Interpretación** | Los 17 cantones prioritarios concentran casi las tres cuartas partes de la población de la zona analizada. |
| **Responsable** | Responsable del plan de medios |
| **Acción que orienta** | Dimensionar la pauta publicitaria y la logística de la campaña. |

## KPI 6 · Variación frente a la clasificación original

| | |
|---|---|
| **Significado** | Cuántos cantones prioritarios gana o pierde la selección al mover los umbrales respecto de la regla original del ETL. Es el indicador propio del simulador. |
| **Fórmula** | `prioritarios_simulados − prioritarios_originales`, ambos sobre el mismo conjunto filtrado |
| **Unidad** | Cantones (entero con signo) |
| **Referencia** | 0 cuando los umbrales son los originales (70 y 30 000) |
| **Dirección esperada** | Ninguna: es un indicador de sensibilidad. Lo relevante es su magnitud, no su signo. |
| **Valor de ejemplo** | **0** sin simulación · **−11** con umbrales 85 / 50 000 |
| **Interpretación** | Un salto grande ante un movimiento pequeño del umbral indica que hay muchos cantones apiñados justo en la frontera, y que la lista final es frágil. |
| **Responsable** | Analista junto al director que aprueba la regla |
| **Acción que orienta** | Justificar por qué se eligieron esos umbrales y no otros, mostrando cuánto cambia la respuesta. |

---

## Indicador derivado que sostiene los KPI

```
pct_dias_secos  = 100 × días con menos de 1 mm de lluvia / días observados
confort_termico = máx(0, 100 − 10 × |temperatura_media − 26 °C|)
indice_playa    = 0,6 × pct_dias_secos + 0,4 × confort_termico
```

La lluvia pesa más que la temperatura porque en la costa ecuatoriana lo que
arruina una campaña de playa es la precipitación, no unos grados de diferencia.
La escala es fija de 0 a 100 y no depende del conjunto evaluado: el valor de un
cantón no cambia porque entren o salgan otros del filtro.

La validación **V3** en `database/03_validaciones.sql` recalcula la fórmula
sobre las 90 filas y comprueba que coincide con lo almacenado.

## Regla de decisión

| Condición | Clasificación |
|---|---|
| `indice_playa ≥ umbral_indice` **y** `poblacion ≥ umbral_poblacion` | PRIORITARIO |
| Solo una de las dos | SEGUNDA LINEA |
| Ninguna | DESCARTADO |

Umbrales originales: **índice 70** (deja fuera los cantones donde llueve más de
un día de cada cinco) y **población 30 000** (descarta los que no tienen
capacidad hotelera ni servicios para absorber visitantes). Ambos son parámetros
del simulador; cambiarlos **no modifica la tabla almacenada**.

El ranking de los prioritarios se ordena por índice descendente y, en caso de
empate, por población descendente.
