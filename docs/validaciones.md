# Validación de resultados

Que el dashboard se vea bien no garantiza que diga la verdad. Estas doce
comprobaciones contrastan, con SQL independiente, lo que muestra la pantalla
contra lo que hay realmente en PostgreSQL.

**Script:** `database/03_validaciones.sql`
**Ejecución:**

```bash
docker compose exec -T postgres psql -U bi_user -d bi_database \
    -v ON_ERROR_STOP=1 -P pager=off -f /sql/03_validaciones.sql
```

Salida completa de la ejecución: `docs/validaciones_salida.txt`.

---

## V1 · Los cinco KPI principales del escenario base

**Condición evaluada:** escenario base, sin filtros, umbrales originales
(índice ≥ 70, población ≥ 30 000).

**Resultado esperado:** los mismos valores que muestran las tarjetas.

```
+-----------+--------------+-------------------+-----------------+--------------------+---------------------+
| evaluados | prioritarios | tasa_cumplimiento | indice_promedio | poblacion_cubierta | dias_secos_promedio |
+-----------+--------------+-------------------+-----------------+--------------------+---------------------+
|        30 |           17 |              56.7 |            79.7 |            1710525 |                74.6 |
+-----------+--------------+-------------------+-----------------+--------------------+---------------------+
```

**Resultado observado:** coincide con las seis tarjetas del dashboard
(captura `screenshots/10_kpi.png`): 30 · 17 · 56,7 % · 79,7 · 1 710 525 · 0.
**Veredicto: correcto.**

---

## V2 · La clasificación almacenada reproduce la regla de decisión

**Condición evaluada:** se recalcula la regla sobre las 90 filas y se buscan
discrepancias con la columna `clasificacion`.

**Resultado esperado:** 0 filas. Si apareciera alguna, el dashboard estaría
mostrando una clasificación que no corresponde a los umbrales declarados.

```
+-----------+--------+--------------+-----------+---------------+
| escenario | canton | indice_playa | poblacion | clasificacion |
+-----------+--------+--------------+-----------+---------------+
+-----------+--------+--------------+-----------+---------------+
(0 rows)
```

**Resultado observado:** 0 filas. **Veredicto: correcto.**

---

## V3 · El indicador derivado es reproducible

**Condición evaluada:** `indice_playa` frente a `0,6 × pct_dias_secos + 0,4 ×
confort_termico`, con tolerancia de 0,06 por el redondeo a un decimal.

**Resultado esperado:** 0 filas fuera de tolerancia.

```
(0 rows)
```

**Resultado observado:** 0 filas. La fórmula documentada en
`indicadores.md` es exactamente la que produjo los datos. **Veredicto: correcto.**

---

## V4 · Coherencia de los tres escenarios con el proceso ETL

**Condición evaluada:** conteos por escenario.

**Resultado esperado:** los mismos que reportó el notebook del reto ETL:
base 30/17, prueba_1 30/16, prueba_2 30/17.

```
+-----------+----------+--------------+--------------------+-----------------+
| escenario | cantones | prioritarios | cantones_distintos | indice_promedio |
+-----------+----------+--------------+--------------------+-----------------+
| base      |       30 |           17 |                 30 |            79.7 |
| prueba_1  |       30 |           16 |                 30 |            79.7 |
| prueba_2  |       30 |           17 |                 30 |            79.7 |
+-----------+----------+--------------+--------------------+-----------------+
```

**Resultado observado:** coincide. `cantones_distintos = cantones` en los tres
casos confirma que no hay cantones repetidos dentro de un escenario. El índice
promedio es idéntico en los tres porque ninguna variante tocó datos climáticos.
**Veredicto: correcto.**

---

## V5 · Prueba 1 — el cambio altera la decisión

**Condición evaluada:** diferencias de clasificación entre base y prueba_1.

**Resultado esperado:** solo Manta cambia, de PRIORITARIO puesto 1 a SEGUNDA
LINEA sin puesto, **conservando idéntico su índice** porque únicamente se
modificó su población en el HTML de origen.

```
+--------+----------------+-------------------+-------------+----------------+-------------+---------------+-------------+----------------+
| canton | poblacion_base | poblacion_prueba1 | indice_base | indice_prueba1 | clase_base  | clase_prueba1 | puesto_base | puesto_prueba1 |
+--------+----------------+-------------------+-------------+----------------+-------------+---------------+-------------+----------------+
| Manta  |         271145 |              9000 |        94.3 |           94.3 | PRIORITARIO | SEGUNDA LINEA |           1 |                |
+--------+----------------+-------------------+-------------+----------------+-------------+---------------+-------------+----------------+
```

**Resultado observado:** exactamente lo predicho. El índice se mantiene en 94,3
y lo que cambia es el cumplimiento del umbral de población.
El gráfico de comparación lo muestra como la única línea roja que cae a «fuera»
(captura `screenshots/06_comparacion_prueba1.png`), y los otros 16 prioritarios
ascienden un puesto al quedar la plaza libre. **Veredicto: correcto.**

---

## V6 · Prueba 2 — el cambio conserva la decisión

**Condición evaluada:** diferencias de índice, clasificación o puesto entre base
y prueba_2, donde se duplicó una fila real del HTML de origen.

**Resultado esperado:** 0 filas. La deduplicación del ETL debió absorber el
registro repetido sin efecto alguno.

```
+--------+------------+---------------+-------------+----------------+
| canton | clase_base | clase_prueba2 | puesto_base | puesto_prueba2 |
+--------+------------+---------------+-------------+----------------+
+--------+------------+---------------+-------------+----------------+
(0 rows)
```

**Resultado observado:** 0 filas. El dashboard lo refleja con el mensaje
«Ningún cantón cambió» (captura `screenshots/07_comparacion_prueba2.png`).
**Veredicto: correcto.**

---

## V7 · El simulador coincide con una consulta SQL equivalente

**Condición evaluada:** umbrales movidos a índice ≥ 85 y población ≥ 50 000,
sobre el escenario base.

**Resultado esperado:** los mismos números que muestra el simulador en pantalla.

```
+------------------------+-------------------------+-----------------------+----------------------+
| prioritarios_simulados | prioritarios_originales | descartados_simulados | cantones_que_cambian |
+------------------------+-------------------------+-----------------------+----------------------+
|                      6 |                      17 |                     8 |                   16 |
+------------------------+-------------------------+-----------------------+----------------------+
```

**Resultado observado:** la API devuelve `prioritarios: 6`, `originales: 17`,
`descartados: 8` y 16 cantones marcados como cambiados, y el panel del
simulador muestra «Selección original 17 · Selección simulada 6»
(captura `screenshots/08_simulador.png`). Coincidencia exacta.
**Veredicto: correcto.**

Comprobación adicional: tras pulsar «Restablecer umbrales originales», la
variación vuelve a 0 y los prioritarios a 17, de modo que **la simulación no
dejó ningún rastro en la tabla**.

---

## V8 · Filtro por provincia (operación dice)

**Condición evaluada:** agregados por provincia en el escenario base.

**Resultado esperado:** coincidir con el dashboard al pulsar el chip de cada
provincia y con el gráfico de barras apiladas.

```
+-------------+----------+--------------+-----------------+
|  provincia  | cantones | prioritarios | indice_promedio |
+-------------+----------+--------------+-----------------+
| Manabí      |       22 |           15 |            85.2 |
| Santa Elena |        2 |            2 |            86.7 |
| Esmeraldas  |        6 |            0 |            57.3 |
+-------------+----------+--------------+-----------------+
```

**Resultado observado:** al pulsar «Santa Elena» el KPI de evaluados pasa a 2 y
el de prioritarios a 2. El roll-up de la tabla devuelve estas mismas tres filas
(captura `screenshots/12_rollup_provincia.png`). **Veredicto: correcto.**

---

## V9 · Selección que no produce resultados

**Condición evaluada:** población entre 280 000 y 300 000 en el escenario base.

**Resultado esperado:** 0 cantones, y el dashboard debe decirlo en lugar de
mostrar una tabla vacía sin explicación.

```
+----------------------+
| cantones_en_el_tramo |
+----------------------+
|                    0 |
+----------------------+
```

**Resultado observado:** la aplicación muestra «Ningún cantón cumple los
filtros seleccionados. Pruebe a ampliar el rango de población o a añadir
provincias.» (captura `screenshots/13_estado_vacio.png`). Los gráficos quedan
vacíos sin romperse y «Restablecer todo» devuelve los 30 cantones.
**Veredicto: correcto.**

---

## V10 · Integridad de la tabla

**Condición evaluada:** duplicados de clave, nulos en columnas críticas,
índices fuera del rango 0–100 y prioritarios sin puesto asignado.

**Resultado esperado:** cuatro ceros.

```
+-------------------+----------------+------------------------+-------------------------+
| claves_duplicadas | nulos_criticos | indices_fuera_de_rango | prioritarios_sin_puesto |
+-------------------+----------------+------------------------+-------------------------+
|                 0 |              0 |                      0 |                       0 |
+-------------------+----------------+------------------------+-------------------------+
```

**Resultado observado:** cuatro ceros. **Veredicto: correcto.**

---

## V11 · El simulador no escribe en la base de datos

**Condición evaluada:** se calcula una huella MD5 de toda la tabla, se lanzan
dieciséis combinaciones de umbrales contra la API más una comparación de
escenarios, y se vuelve a calcular la huella.

```sql
SELECT md5(string_agg(t::text, '|' ORDER BY t::text))
FROM reto_etl.decision_cantones t;
```

**Resultado esperado:** la misma huella antes y después. Los umbrales son
parámetros de consulta, no una escritura.

```
huella antes:   55a68fe2540cc5cb0f6edd242ad68135
huella después: 55a68fe2540cc5cb0f6edd242ad68135
```

**Resultado observado:** idénticas. Ninguna de las dieciséis simulaciones
modificó un solo byte de la tabla. **Veredicto: correcto.**

---

## V12 · Reproducibilidad desde cero

**Condición evaluada:** crear una base vacía, ejecutar `01_esquema.sql` y
`02_datos.sql`, apuntar la aplicación a ella y repetir las pruebas de interfaz.

**Resultado esperado:** los mismos 30/17, 30/16 y 30/17, y el dashboard
funcionando igual.

**Resultado observado:** la carga reportó los tres escenarios correctos y las
quince comprobaciones de interfaz (KPI iniciales, simulador, filtros,
roll-up, drill-down, ficha, estado vacío, restablecer, cambio de escenario y
comparación) pasaron sin errores de consola. **Veredicto: correcto.**

---

## Resumen

| # | Comprobación | Esperado | Observado | Veredicto |
|---|---|---|---|---|
| V1 | KPI del escenario base | 30 · 17 · 56,7 % · 79,7 · 1 710 525 | igual | correcto |
| V2 | Clasificación reproduce la regla | 0 discrepancias | 0 | correcto |
| V3 | Índice reproducible por fórmula | 0 fuera de tolerancia | 0 | correcto |
| V4 | Escenarios coherentes con el ETL | 30/17, 30/16, 30/17 | igual | correcto |
| V5 | Prueba 1 altera la decisión | solo Manta, índice intacto | igual | correcto |
| V6 | Prueba 2 conserva la decisión | 0 cambios | 0 | correcto |
| V7 | Simulador 85 / 50 000 | 6 prioritarios, 16 cambios | igual | correcto |
| V8 | Filtro por provincia | 22/15, 2/2, 6/0 | igual | correcto |
| V9 | Selección sin resultados | 0 y mensaje en pantalla | igual | correcto |
| V10 | Integridad de la tabla | cuatro ceros | cuatro ceros | correcto |
| V11 | El simulador no escribe | misma huella MD5 | idéntica | correcto |
| V12 | Reproducible desde cero | 30/17, 30/16, 30/17 | igual | correcto |

### Comportamiento ante fallos

| Situación | Comportamiento comprobado |
|---|---|
| PostgreSQL apagado | La cabecera muestra el punto rojo «Sin conexión con PostgreSQL» y aparece un aviso que indica levantar el contenedor. No se muestran datos antiguos ni una traza de error. |
| Filtro sin resultados | Mensaje explicativo en la tabla y gráficos vacíos sin romperse (V9). |
| Mínimo de población mayor que el máximo | Mensaje específico: «El mínimo de población es mayor que el máximo». La aplicación no reordena en silencio lo que escribió el usuario. |
| Carga en curso | Los paneles se atenúan mientras llega la respuesta. |
