# Diseño de la solución

Documento previo a la implementación. Define a quién sirve el dashboard, qué
decisión apoya y por qué cada componente está en la pantalla.

---

## 1. Definiciones de partida

| Elemento | Definición |
|---|---|
| **Audiencia** | Técnicos y directores de las direcciones de turismo de las prefecturas de Manabí, Santa Elena y Esmeraldas, y la contraparte del Ministerio de Turismo que aprueba el presupuesto de la campaña. Perfil no técnico: leen indicadores, no SQL. |
| **Decisión** | Seleccionar y ordenar los cantones de la costa que recibirán la campaña de promoción de turismo de playa de la temporada seca, con un presupuesto que no alcanza para todos. |
| **Alcance** | **Táctico.** No define la estrategia turística nacional (estratégico) ni gestiona la operación diaria de una oficina (operativo): reparte un presupuesto de campaña entre territorios para una temporada concreta. |
| **Frecuencia** | Consulta concentrada en la fase de planificación de la campaña (una o dos sesiones de trabajo antes de aprobar el plan de medios) y una revisión al cierre de la temporada para contrastar lo decidido. No es un tablero de monitoreo diario. |

### Preguntas de negocio

1. **¿Qué cantones ofrecen las mejores condiciones de playa en la temporada seca y cuáles cumplen las dos condiciones de la regla de selección?**
   → tarjetas de KPI, gráfico de ranking y tabla de detalle.
2. **¿Dónde coinciden buen clima y capacidad suficiente para recibir visitantes, y cuál de las dos condiciones recorta más la lista?**
   → gráfico de dispersión con los umbrales dibujados.
3. **¿En qué provincia conviene concentrar el esfuerzo logístico de la campaña?**
   → barras apiladas por provincia y roll-up de la tabla.
4. **¿Qué tan sensible es la selección a un cambio en los datos de entrada o en las condiciones de la regla?**
   → comparación de escenarios y simulador.

### Principio aplicado

Ningún componente entró a la pantalla sin responder una de esas cuatro
preguntas. Quedaron fuera, por ejemplo, un mapa (bonito pero no decide nada que
no diga ya la tabla, y no había geometrías cantonales en el ETL) y cualquier
serie temporal: **el dato climático está agregado en un único período de 92
días, así que no existe una dimensión temporal válida y dibujar una tendencia
sería inventarla.**

---

## 2. Organización de la pantalla

Ver `wireframe.png`. De arriba abajo:

1. **Cabecera** — identidad, pregunta de negocio, estado de la conexión y fecha de la última carga de datos.
2. **Barra de filtros fija** — escenario, provincias, rango de población y restablecer. Debajo, las etiquetas de lo que está activo en ese momento.
3. **Seis tarjetas de KPI** — el estado de la decisión en una línea.
4. **Dos gráficos de exploración** — ranking y dispersión.
5. **Dos gráficos de contexto** — composición por provincia y comparación de escenarios.
6. **Simulador** — los dos umbrales de la regla y el efecto inmediato.
7. **Tabla de detalle** — con conmutador cantón / provincia y apertura de ficha.
8. **Ficha del cantón** — último nivel del drill-down.
9. **Hallazgos y acción recomendada** — redactados con las cifras activas.

### Prueba de los cinco segundos

| Pregunta | Dónde se responde |
|---|---|
| ¿Qué situación está ocurriendo? | Tarjeta «Cantones prioritarios»: 17 de 30 cantones cumplen la regla. |
| ¿Qué requiere atención? | Tarjeta «Tasa de cumplimiento» (56,7 %) y la barra de Esmeraldas, visiblemente sin verde. |
| ¿Dónde seguir explorando? | Los filtros arriba y la invitación explícita «clic en una fila» bajo la tabla. |

---

## 3. Stack tecnológico y justificación

| Capa | Elección |
|---|---|
| Base de datos | PostgreSQL 17 en Docker (obligatorio por el reto) |
| Backend | Python 3 + FastAPI + SQLAlchemy |
| Frontend | HTML, CSS y JavaScript sin framework, servido por el propio backend |
| Gráficos | Apache ECharts 5.5.1, copia local en `frontend/vendor/` |
| Despliegue | Docker Compose para la base; el servidor se levanta con un comando |

**Conectividad.** SQLAlchemy con `psycopg2` es el camino más directo y estable a
PostgreSQL desde Python, y es el mismo par que ya se usó en el notebook del
reto ETL anterior: la continuidad evita reaprender una capa de acceso a datos.

**Facilidad de desarrollo.** FastAPI genera documentación interactiva sola
(`/docs`), valida los parámetros de consulta sin código extra —los umbrales
llegan acotados a su rango— y sirve los archivos estáticos, de modo que toda la
aplicación es **un solo proceso**. No hay build de frontend, ni `node_modules`,
ni dos servidores que coordinar: menos piezas que puedan fallar al reproducir el
proyecto en otra máquina.

**Personalización.** El reto prohíbe Power BI, Metabase y equivalentes
precisamente para que la aplicación se construya. Escribir el frontend a mano
permite exactamente lo que el problema pide y nada más: un gráfico de pendiente
para comparar puestos entre escenarios, los umbrales dibujados como líneas sobre
la dispersión, una ficha de cantón a medida. ECharts aporta el motor de dibujo
sin imponer una plantilla de dashboard.

**Mantenibilidad.** La frontera está clara: `consultas.py` contiene todo el SQL,
`app.py` solo expone endpoints y `app.js` solo pinta. Añadir un KPI es añadir
una columna a una consulta y una tarjeta a una lista. Además, **toda la lógica
analítica vive en SQL**, no repartida entre Python y JavaScript, así que las
consultas de validación pueden comprobarla de forma independiente.

**Despliegue.** La base va en Docker Compose, igual que en la actividad
anterior. ECharts se guarda en el repositorio en vez de enlazarse a un CDN para
que la aplicación funcione sin internet y para que el proyecto siga siendo
reproducible aunque un servicio externo cambie o desaparezca.

### Arquitectura

```
┌─────────────────────────────────────────────┐
│ Navegador · frontend/                       │
│ index.html · estilos.css · app.js · ECharts │
│ KPI, 4 gráficos, filtros, simulador, tabla  │
└───────────────────┬─────────────────────────┘
                    │  fetch() → JSON
                    │  (nunca ve credenciales ni SQL)
┌───────────────────▼─────────────────────────┐
│ Servidor · backend/                         │
│ app.py       endpoints y validación         │
│ consultas.py SQL parametrizado, KPI y regla │
└───────────────────┬─────────────────────────┘
                    │  SQLAlchemy + psycopg2
                    │  credenciales desde .env
┌───────────────────▼─────────────────────────┐
│ PostgreSQL 17 · esquema reto_etl            │
│ decision_cantones  (90 filas, 3 escenarios) │
│ vw_detalle_cantones · fn_clasificar()       │
└─────────────────────────────────────────────┘
```

**Seguridad básica.** Las credenciales viven en `.env`, que está en
`.gitignore`; el repositorio solo publica `.env.example`. El navegador nunca
recibe la cadena de conexión y no envía SQL: solo parámetros con rango
validado, que el servidor pasa como parámetros ligados a la consulta.

---

## 4. Operaciones OLAP implementadas

| Operación | Dónde | Qué hace |
|---|---|---|
| **Slice** | Selector de escenario | Corta el cubo por una variante del ETL: base, prueba_1 o prueba_2. |
| **Dice** | Chips de provincia + rango de población | Subcubo acotado por dos dimensiones a la vez. |
| **Drill-down** | Clic en una barra de provincia → clic en una fila de la tabla | Provincia → cantones de esa provincia → ficha de un cantón. |
| **Roll-up** | Botón «Por provincia» | Agrega el detalle de cantón al nivel de provincia. |

La granularidad del hecho es **un cantón evaluado dentro de un escenario**. Los
tres escenarios son variantes independientes de los mismos datos, no períodos:
la aplicación nunca los suma, solo los compara.
