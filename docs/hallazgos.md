# Hallazgos analíticos y acción recomendada

Obtenidos explorando el dashboard. Cada hallazgo indica el escenario y los
filtros con los que se observó, el componente que lo sustenta y las cifras
exactas, para que cualquiera pueda reproducirlo.

---

## Hallazgo 1 · Esmeraldas queda completamente fuera de la campaña

**Situación observada.** De los seis cantones de Esmeraldas que entraron al
análisis, **ninguno** alcanza la clasificación de prioritario. No es que les
falte población: es el clima. El índice promedio de la provincia es **57,3**,
frente a **85,2** de Manabí y **86,7** de Santa Elena, una diferencia de casi
treinta puntos.

**Componente que lo sustenta.** Gráfico de barras apiladas «Composición de la
decisión por provincia»: la barra de Esmeraldas no tiene ningún tramo verde.
Se confirma con el roll-up de la tabla y con la validación V8.

**Cifras que lo respaldan.**

| Cantón | Días secos | Lluvia acumulada | Índice | Clasificación |
|---|---:|---:|---:|---|
| Atacames | 48,9 % | 205,0 mm | 68,1 | SEGUNDA LINEA |
| Rioverde | 45,7 % | 293,3 mm | 66,2 | SEGUNDA LINEA |
| Esmeraldas | 38,0 % | 298,7 mm | 60,8 | SEGUNDA LINEA |
| Muisne | 33,7 % | 191,5 mm | 54,6 | SEGUNDA LINEA |
| Quinindé | 26,1 % | 309,1 mm | 54,5 | SEGUNDA LINEA |
| Eloy Alfaro | 2,2 % | 946,6 mm | 39,7 | SEGUNDA LINEA |

Atacames, el balneario más conocido de la provincia, se queda a 1,9 puntos del
umbral: llueve prácticamente uno de cada dos días del período. En el extremo,
Eloy Alfaro registra 946,6 mm y solo dos días secos de 92.

**Escenario y filtros.** Escenario base · todas las provincias · umbrales
originales 70 / 30 000.

**Limitaciones.** El período analizado es julio–septiembre de 2025, la
temporada seca del sur de la costa. El norte de Esmeraldas tiene un régimen de
lluvias distinto, así que este resultado dice que **Esmeraldas no es el destino
de playa de esos tres meses**, no que sea mal destino todo el año. Un análisis
de otra ventana temporal podría invertir la conclusión.

---

## Hallazgo 2 · Jaramijó, el mejor clima de toda la costa analizada, queda fuera por 241 habitantes

**Situación observada.** Jaramijó tiene el **índice más alto del conjunto:
96,3 puntos**, con 97,8 % de días secos. Aun así queda clasificado como segunda
línea porque su población, **29 759 habitantes, está 241 por debajo** del
umbral de 30 000. Es el caso extremo de un patrón más amplio: siete cantones
superan el umbral climático y caen únicamente por tamaño, frente a seis que
fallan solo por clima. **La restricción que más recorta la lista es la
capacidad de servicios, no el tiempo.**

**Componente que lo sustenta.** Gráfico de dispersión «Condiciones de playa
frente a tamaño del cantón»: Jaramijó aparece en el extremo superior del
cuadrante izquierdo, pegado a la línea vertical del umbral de población.
También se ve en la tabla de detalle, como la primera fila sin número de
puesto pese a encabezar el índice.

**Cifras que lo respaldan.** Cantones con buen clima que caen solo por tamaño:

| Cantón | Población | Le faltan | Índice |
|---|---:|---:|---:|
| Jaramijó | 29 759 | **241** | 96,3 |
| Flavio Alfaro | 26 415 | 3 585 | 74,3 |
| Puerto López | 25 630 | 4 370 | 83,7 |
| San Vicente | 24 997 | 5 003 | 87,2 |

Comprobación con el simulador: bajando el umbral de población a 29 000 y
dejando el del índice en 70, la selección pasa de 17 a **18 cantones** y el
único que entra es Jaramijó.

**Escenario y filtros.** Escenario base · todas las provincias · umbrales
originales, y después umbral de población a 29 000 en el simulador.

**Limitaciones.** La población es un sustituto imperfecto de la capacidad
turística real. Puerto López, por ejemplo, es un destino de playa consolidado
con oferta hotelera muy superior a lo que sugieren sus 25 630 habitantes,
mientras que un cantón grande del interior puede no tener ninguna. El umbral de
30 000 es una convención operativa, no un dato medido.

---

## Hallazgo 3 · La decisión resiste los errores de forma, pero es frágil ante un solo dato de entrada

**Situación observada.** Las dos variantes del ETL se comportan de forma
opuesta. En **prueba_2**, donde se duplicó una fila real en el HTML de origen,
**ningún cantón cambia**: ni índice, ni clasificación, ni puesto. En
**prueba_1**, cambiar **un solo número** (la población de Manta) saca al primer
cantón del ranking y desplaza un puesto a los otros dieciséis.

**Componente que lo sustenta.** Panel «Comparación de escenarios». Con
prueba_1, la línea roja de Manta cae desde el puesto 1 hasta «fuera». Con
prueba_2, el panel muestra «Ningún cantón cambió».

**Cifras que lo respaldan.** Manta conserva su índice intacto en 94,3 —el clima
no se tocó— y su población pasa de 271 145 a 9 000, con lo que deja de cumplir
el umbral. Prioritarios: 17 en base, 16 en prueba_1, 17 en prueba_2.

**Escenario y filtros.** Comparación base contra cada variante, umbrales
originales.

**Limitaciones.** La duplicación es un error de forma que la limpieza detecta
por diseño. Un valor equivocado pero plausible, en cambio, atraviesa todo el
proceso sin que nada lo señale. El dato de población viene de Wikipedia y no se
contrasta contra una segunda fuente.

---

## Acción recomendada

**Qué se propone.** Concentrar la primera ola de la campaña en los **17
cantones prioritarios**, que suman **1 710 525 habitantes** (72,1 % de la
población evaluada), con el grueso de la pauta en **Manabí**, donde están 15 de
los 17 y cuyo índice promedio es 85,2. Esto permite cubrir casi toda la
selección con un solo despliegue logístico.

Tres ajustes concretos:

1. **Bajar el umbral de población de 30 000 a 29 000** para incorporar a
   Jaramijó. El dato está verificado en el simulador: el cambio añade un solo
   cantón, y es el de mejor clima de todo el conjunto. Dejar fuera al primero
   del ranking por 241 habitantes no se sostiene ante nadie que pregunte.
2. **Sacar a Esmeraldas de la campaña de temporada seca** y tratarla aparte.
   Promocionar playa donde llueve uno de cada dos días desperdicia presupuesto
   y daña la credibilidad del destino.
3. **Agrupar los cantones de buen clima y poca población** (Puerto López, San
   Vicente) como destinos satélite del cantón grande más cercano, en vez de
   darles pauta propia.

**Quién podría ejecutarla.** La dirección de turismo de la Prefectura de Manabí
coordina la ola principal; la contraparte del Ministerio de Turismo aprueba el
ajuste del umbral, que es una decisión de política, no técnica.

**Qué evidencia la sustenta.** Los diez bloques de validación del archivo
`validaciones.md`, en particular V1 (los KPI reproducen la consulta directa),
V7 (el simulador coincide con SQL independiente) y V8 (los agregados por
provincia).

**Advertencia sobre la interpretación.** Todo el análisis es descriptivo. El
índice de playa resume únicamente lluvia y temperatura de un período de 92
días; no mide oferta hotelera, accesibilidad vial, seguridad ni atractivo
turístico. **Nada aquí demuestra que promocionar un cantón con índice alto
produzca más visitantes**: solo indica dónde las condiciones climáticas de esos
meses fueron más favorables. Además, dos de los 32 cantones de las tres
provincias quedaron fuera del análisis por no encontrar coincidencia en el
geocodificador, y no se les asignó un valor estimado.
