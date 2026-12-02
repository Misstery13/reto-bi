# Costa Analítica

**Dashboard de inteligencia de negocios para priorizar cantones de la costa
ecuatoriana en una campaña de turismo de playa.**

Proyecto de la asignatura **Inteligencia de Negocios** · Carrera de Ingeniería
de Software · Universidad Estatal Península de Santa Elena (UPSE)
Autora: **Diana Lucía Melena Santander**

![Vista general del dashboard](screenshots/01_vista_general.png)

---

## El problema

Una dirección de turismo tiene presupuesto para promocionar unos pocos cantones
de la costa como destino de playa durante la temporada seca, no todos. Hace
falta decidir **cuáles y en qué orden**, con un criterio que se pueda defender
con datos y que no dependa de que alguien ejecute un notebook o escriba SQL.

**Audiencia:** técnicos y directores de las direcciones de turismo de las
prefecturas de Manabí, Santa Elena y Esmeraldas, más la contraparte del
Ministerio de Turismo que aprueba el presupuesto.

**Objetivo de negocio:** repartir el presupuesto de una campaña de temporada
entre territorios, con evidencia y con la posibilidad de ver qué pasaría si se
cambiaran las condiciones de la selección.

**Decisión que apoya:** seleccionar y ordenar los cantones que recibirán la
campaña.

Los datos provienen del **Reto ETL** de la actividad anterior, que integró dos
fuentes públicas —los anexos de cantones de Wikipedia (HTML, por scraping) y el
archivo climático de Open-Meteo (JSON, por API)— y dejó en PostgreSQL tres
escenarios: el base y dos variantes de prueba.

---

## Tecnologías

| Capa | Tecnología |
|---|---|
| Base de datos | PostgreSQL 17 (Docker) |
| Backend | Python 3.10+ · FastAPI · SQLAlchemy · psycopg2 |
| Frontend | HTML, CSS y JavaScript sin framework |
| Gráficos | Apache ECharts 5.5.1 (copia local, sin CDN) |
| Despliegue | Docker Compose |

La justificación de cada elección está en [`docs/diseno.md`](docs/diseno.md).
En resumen: un solo proceso sirve la API y el frontend, no hay build ni
`node_modules`, y toda la lógica analítica vive en SQL para poder validarla por
separado.

---

## Arquitectura

```
┌─────────────────────────────────────────────┐
│ Navegador · frontend/                       │
│ KPI, 4 gráficos, filtros, simulador, tabla  │
└───────────────────┬─────────────────────────┘
                    │  fetch() → JSON
                    │  nunca ve credenciales ni SQL
┌───────────────────▼─────────────────────────┐
│ Servidor · backend/  (FastAPI)              │
│ app.py       endpoints y validación         │
│ consultas.py SQL parametrizado y KPI        │
└───────────────────┬─────────────────────────┘
                    │  SQLAlchemy + psycopg2
                    │  credenciales desde .env
┌───────────────────▼─────────────────────────┐
│ PostgreSQL 17 · esquema reto_etl            │
│ decision_cantones · 90 filas · 3 escenarios │
│ vw_detalle_cantones · fn_clasificar()       │
└─────────────────────────────────────────────┘
```

**Granularidad de los datos:** una fila por **cantón evaluado dentro de un
escenario**. Los tres escenarios son variantes independientes de los mismos
datos, no períodos de tiempo: la aplicación los compara, nunca los suma.

---

## Instalación y ejecución

### Requisitos

- Docker y Docker Compose
- Python 3.10 o superior

### 1. Levantar la base de datos

```bash
docker compose up -d
```

Crea un PostgreSQL 17 en `localhost:5433` con la base `bi_database`.

> Se usa el puerto **5433** y no el 5432 porque es habitual tener otra
> instalación de PostgreSQL ocupando el puerto por defecto. Si el 5433 también
> está ocupado, cámbielo en `docker-compose.yml` y en `.env`.

### 2. Inicializar los datos

```bash
docker compose exec -T postgres psql -U bi_user -d bi_database -f /sql/01_esquema.sql
docker compose exec -T postgres psql -U bi_user -d bi_database -f /sql/02_datos.sql
```

El primero crea el esquema, la tabla, la vista y la función de simulación. El
segundo carga las 90 filas de los tres escenarios y muestra un conteo de
comprobación:

```
 escenario | cantones | prioritarios
-----------+----------+--------------
 base      |       30 |           17
 prueba_1  |       30 |           16
 prueba_2  |       30 |           17
```

### 3. Configurar las credenciales

```bash
cp .env.example .env
```

Los valores por defecto ya coinciden con el `docker-compose.yml`, así que no
hace falta editar nada para ejecutarlo en local. **`.env` está en `.gitignore`
y nunca se publica.**

### 4. Instalar dependencias y arrancar

```bash
python -m venv .venv
source .venv/bin/activate        # en Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt

cd backend
uvicorn app:aplicacion --reload --port 8000
```

Abrir **http://localhost:8000**

La documentación interactiva de la API queda en
**http://localhost:8000/docs**.

### 5. Validar (opcional pero recomendado)

```bash
docker compose exec -T postgres psql -U bi_user -d bi_database \
    -P pager=off -f /sql/03_validaciones.sql
```

Diez comprobaciones que contrastan el dashboard contra consultas SQL
independientes. Resultados comentados en [`docs/validaciones.md`](docs/validaciones.md).

### Apagar

```bash
docker compose down        # los datos persisten en el volumen
docker compose down -v     # borra también los datos
```

---

## Funcionalidades

### Seis indicadores

![Indicadores](screenshots/10_kpi.png)

Cantones evaluados · Cantones prioritarios · Tasa de cumplimiento · Índice de
playa promedio · Población cubierta · Variación frente a la clasificación
original. Definición completa de cada uno, con fórmula, unidad, referencia,
dirección esperada, responsable y acción que orienta, en
[`docs/indicadores.md`](docs/indicadores.md).

### Cuatro visualizaciones

| Gráfico | Necesidad analítica | Pregunta que responde |
|---|---|---|
| Barras ordenadas | Comparar entidades | ¿Qué cantones tienen las mejores condiciones? |
| Dispersión con umbrales | Relacionar dos variables | ¿Dónde coinciden buen clima y capacidad? |
| Barras apiladas | Analizar composición | ¿En qué provincia concentrar el esfuerzo? |
| Gráfico de pendiente | Comparar escenarios | ¿Quién entra, sale o cambia de puesto? |

**No hay gráficos de tendencia temporal**, y es deliberado: el dato climático
está agregado en un único período de 92 días, así que no existe una dimensión
temporal válida y dibujar una línea de tiempo sería inventarla.

![Dispersión con los umbrales de la regla](screenshots/04_dispersion.png)

La dispersión merece una nota: las dos líneas punteadas son los dos umbrales de
la regla, de modo que el plano queda dividido en cuatro cuadrantes y **la regla
de decisión se vuelve visible**. Solo el cuadrante superior derecho es
prioritario.

### Interactividad y operaciones OLAP

| Operación | Cómo se usa |
|---|---|
| **Slice** | Selector de escenario: base, prueba_1 o prueba_2 |
| **Dice** | Chips de provincia (multiselección) y rango de población |
| **Drill-down** | Clic en una barra de provincia → clic en una fila → ficha del cantón |
| **Roll-up** | Botón «Por provincia» en la tabla |

Todo se actualiza en conjunto, y «Restablecer todo» devuelve la vista general.

![Ficha de un cantón](screenshots/11_ficha_canton.png)

### Comparación de escenarios

![Comparación con prueba_1](screenshots/06_comparacion_prueba1.png)

En **prueba_1** (cambio que altera la decisión), Manta cae del puesto 1 a fuera
del ranking y los otros dieciséis ascienden un puesto. Su índice sigue siendo
94,3: lo que cambió fue el cumplimiento del umbral de población.

![Comparación con prueba_2](screenshots/07_comparacion_prueba2.png)

En **prueba_2** (cambio que conserva la decisión), la duplicación de un
registro no alteró nada: la limpieza del ETL la absorbió.

### Simulador de la regla

![Simulador](screenshots/08_simulador.png)

Los dos umbrales de la regla son deslizadores. Al moverlos, la clasificación se
recalcula en PostgreSQL, los indicadores y los gráficos se actualizan, y la
lista de la derecha indica qué cantones entran y cuáles salen, con su índice y
su población.

**Las simulaciones no modifican los datos almacenados.** Los umbrales viajan
como parámetros de la consulta a la función `fn_clasificar()`, que es de solo
lectura. El botón «Restablecer umbrales originales» vuelve a 70 / 30 000.

### Estados de carga, error y vacío

![Estado vacío](screenshots/13_estado_vacio.png)

Si un filtro no devuelve nada, la aplicación lo explica y sugiere qué hacer. Si
PostgreSQL no responde, la cabecera lo indica en rojo y aparece un aviso con la
instrucción para levantar el contenedor, en lugar de una traza de error o de
datos antiguos.

### Diseño responsive

![Vista móvil](screenshots/16_movil.png)

---

## Hallazgos principales

1. **Esmeraldas queda completamente fuera de la campaña.** Ninguno de sus seis
   cantones es prioritario. Su índice promedio es 57,3 frente al 85,2 de
   Manabí. En Eloy Alfaro llovieron 946,6 mm y hubo 2 días secos de 92.
2. **Jaramijó, el mejor índice de todo el conjunto (96,3), queda fuera por 241
   habitantes.** Siete cantones caen solo por tamaño frente a seis que caen
   solo por clima: la restricción que más recorta la lista es la capacidad de
   servicios, no el tiempo.
3. **La decisión resiste los errores de forma pero es frágil ante un solo dato
   de entrada.** Duplicar un registro no cambia nada; cambiar un número saca al
   primero del ranking.

Desarrollo completo, con cifras, escenarios, filtros, acción recomendada y
limitaciones, en [`docs/hallazgos.md`](docs/hallazgos.md).

---

## Estructura del repositorio

```
reto-bi/
├── backend/
│   ├── app.py                 API FastAPI y servidor de estáticos
│   ├── consultas.py           SQL parametrizado, KPI y regla de decisión
│   └── requirements.txt
├── frontend/
│   ├── index.html
│   ├── estilos.css
│   ├── app.js
│   └── vendor/echarts.min.js  copia local de Apache ECharts
├── database/
│   ├── 01_esquema.sql         tabla, vista y función de simulación
│   ├── 02_datos.sql           los tres escenarios del ETL
│   └── 03_validaciones.sql    diez comprobaciones
├── docs/
│   ├── diseno.md              audiencia, decisión, stack y OLAP
│   ├── wireframe.png
│   ├── indicadores.md         diccionario de los seis KPI
│   ├── validaciones.md        evidencia de las comprobaciones
│   ├── validaciones_salida.txt
│   ├── hallazgos.md
│   ├── guion_video.md
│   └── Entrega_RetoBI_Melena.pdf  informe de entrega
├── screenshots/
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

---

## Documentación

| Documento | Contenido |
|---|---|
| [`docs/diseno.md`](docs/diseno.md) | Audiencia, decisión, alcance, frecuencia, preguntas de negocio, wireframe, justificación del stack y operaciones OLAP |
| [`docs/indicadores.md`](docs/indicadores.md) | Diccionario de los seis KPI |
| [`docs/validaciones.md`](docs/validaciones.md) | Las diez comprobaciones con resultado esperado, observado y veredicto |
| [`docs/hallazgos.md`](docs/hallazgos.md) | Tres hallazgos, acción recomendada y limitaciones |
| [`docs/guion_video.md`](docs/guion_video.md) | Guion de la demostración |
| [`docs/Entrega_RetoBI_Melena.pdf`](docs/Entrega_RetoBI_Melena.pdf) | Informe de entrega en PDF |

---

## Video de demostración

🎥 **[Ver el video de demostración](https://drive.google.com/file/d/1MEdBMP3jjtoq37phGhgspHiCHm5Y3dhI/view?usp=sharing)**

---

## Nota sobre las fuentes

Los datos de población provienen de Wikipedia en español (licencia CC BY-SA) y
los climáticos de Open-Meteo, que permite el uso no comercial sin clave de API.
Este trabajo es académico. League of Legends, mencionado en actividades
anteriores de la asignatura, no interviene en este proyecto.
