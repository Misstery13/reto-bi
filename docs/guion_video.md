# Guion del video de demostración

**Duración objetivo:** 7 minutos
**Formato:** grabación de pantalla con voz en off
**Herramientas sugeridas:** OBS Studio, Loom o la grabadora de Windows (`Win + G`)

---

## Antes de grabar

- [ ] `docker compose up -d` ejecutado y el contenedor arriba
- [ ] El servidor corriendo: `uvicorn app:aplicacion --port 8000` dentro de `backend/`
- [ ] Navegador en `http://localhost:8000`, pantalla completa, zoom al 100 %
- [ ] Cerrar pestañas, notificaciones y cualquier cosa personal en pantalla
- [ ] Umbrales en los valores originales y filtros sin tocar (pulsar «Restablecer todo»)
- [ ] Una terminal abierta en otra ventana, lista para el minuto 5
- [ ] Vaso de agua y una pasada de lectura en voz alta antes de la toma buena

Si una toma sale mal, no se corta: se vuelve a empezar la sección. Es más rápido
que editar.

---

## 0:00 – 0:40 · Presentación

> «Hola, soy Diana Melena, de la carrera de Ingeniería de Software de la UPSE.
> Esta es **Costa Analítica**, la aplicación de inteligencia de negocios que
> desarrollé para la asignatura.
>
> El problema que resuelve es concreto: una dirección de turismo tiene
> presupuesto para promocionar unos pocos cantones de la costa como destino de
> playa en la temporada seca, y necesita decidir cuáles. Los datos vienen del
> proceso ETL de la actividad anterior, que integró los cantones de tres
> provincias desde Wikipedia con los datos climáticos de Open-Meteo, y que
> dejó cargados en PostgreSQL tres escenarios de prueba.»

**En pantalla:** la vista general del dashboard, sin tocar nada todavía.

---

## 0:40 – 1:30 · La primera pantalla

> «Lo primero que ve quien abre esto: arriba a la derecha, la conexión a
> PostgreSQL está activa y se indica cuándo se cargaron los datos por última
> vez. Nada de lo que vamos a ver está escrito a mano en el código: todo sale
> de consultas a la base.
>
> Los seis indicadores resumen la decisión. De **30 cantones evaluados**, **17
> son prioritarios**, es decir, cumplen las dos condiciones de la regla. Eso es
> una tasa de cumplimiento del **56,7 %**, un índice de playa promedio de
> **79,7 sobre 100**, y una cobertura de **1,7 millones de habitantes**. El
> último indicador está en cero porque todavía no he tocado el simulador.»

**En pantalla:** pasar el cursor despacio por las seis tarjetas, sin hacer clic.

---

## 1:30 – 2:40 · Los gráficos de exploración

> «El ranking de la izquierda ordena los cantones por índice de playa. La línea
> punteada es el umbral. Verde es prioritario, ámbar es segunda línea.
>
> Y aquí aparece lo primero interesante: **el cantón con el mejor índice de
> todos, Jaramijó con 96,3, está en ámbar**. No entra en la campaña.
>
> El gráfico de la derecha explica por qué. Cruza población contra índice, y
> las dos líneas punteadas son los dos umbrales de la regla, así que el plano
> queda dividido en cuatro cuadrantes. Solo el cuadrante de arriba a la derecha
> es prioritario. Jaramijó está arriba, pero a la izquierda de la línea
> vertical: tiene 29 759 habitantes y el umbral son 30 000. **Se queda fuera
> por 241 personas.**»

**En pantalla:** pasar el cursor sobre la barra de Jaramijó para que salga el
tooltip, y después sobre su punto en la dispersión.

---

## 2:40 – 3:30 · Composición y navegación OLAP

> «Abajo a la izquierda, la composición por provincia. Manabí concentra 15 de
> los 17 prioritarios. Y fíjense en Esmeraldas: **la barra no tiene nada de
> verde**. Ninguno de sus seis cantones entra.
>
> Si hago clic en la barra de Manabí, el dashboard entero se filtra por esa
> provincia: esto es un **drill-down**. Puedo volver con Restablecer.
>
> En la tabla de abajo tengo el camino contrario. Este botón agrega todo al
> nivel de provincia, que es un **roll-up**, y si hago clic en una fila vuelvo
> a bajar al detalle. Y haciendo clic en un cantón concreto se abre su ficha,
> con el desglose completo: días secos, lluvia acumulada, confort térmico y la
> comparación con el promedio de su provincia.»

**En pantalla:** clic en la barra de Manabí → Restablecer todo → botón «Por
provincia» → clic en una fila → botón «Por cantón» → clic en Montecristi para
abrir la ficha → Cerrar.

---

## 3:30 – 4:40 · El simulador

> «Esta es la parte que convierte el tablero en una herramienta de decisión.
> La regla tiene dos umbrales y aquí se pueden mover.
>
> Subo el índice mínimo a 85 y la población mínima a 50 000. Miren: la
> selección pasa de **17 a 6 cantones**, el indicador de variación marca
> **−11**, y la lista de la derecha dice exactamente quién sale y por qué.
>
> Importante: **esto no modifica la base de datos**. Los umbrales viajan como
> parámetros de la consulta. Pulso Restablecer y vuelvo a los 17 originales.
>
> Y ahora la prueba del hallazgo. Dejo el índice en 70 y bajo la población a
> 29 000. La selección pasa a **18** y el único que entra es **Jaramijó**. Con
> un ajuste de mil habitantes en el umbral, recupero el cantón de mejor clima
> de toda la costa analizada.»

**En pantalla:** mover los dos deslizadores despacio para que se vea el
recálculo, Restablecer, y después bajar solo el de población a 29 000.

---

## 4:40 – 5:30 · Comparación de escenarios

> «Aquí comparo el escenario base con las dos variantes que generé en el reto
> ETL.
>
> **Prueba 1** fue el cambio que debía alterar la decisión: modifiqué la
> población de Manta en el HTML de origen. La línea roja muestra a Manta
> cayendo del puesto uno a fuera del ranking, y los otros dieciséis ascienden
> un puesto. Lo importante: **su índice de playa sigue siendo 94,3**, porque el
> clima no se tocó. Lo que cambió fue el cumplimiento del umbral de población.
>
> **Prueba 2** fue el cambio que debía conservarla: dupliqué una fila real.
> El dashboard lo resume en tres palabras: **ningún cantón cambió**. La
> deduplicación del ETL absorbió el registro repetido sin efecto alguno.»

**En pantalla:** el panel de comparación, cambiando el selector de prueba_1 a
prueba_2.

---

## 5:30 – 6:20 · Validación

> «Que un dashboard se vea bien no significa que diga la verdad. Validé los
> indicadores con consultas SQL independientes.»

**Cambiar a la terminal** y ejecutar:

```bash
docker compose exec -T postgres psql -U bi_user -d bi_database -P pager=off \
    -f /sql/03_validaciones.sql
```

> «Son diez comprobaciones. La primera devuelve los mismos 30, 17 y 56,7 % que
> muestran las tarjetas. La séptima reproduce el simulador con umbrales 85 y
> 50 000 y da los mismos 6 cantones. La quinta confirma que en prueba 1 solo
> cambia Manta, con el índice intacto. Y la sexta devuelve cero filas para
> prueba 2, que es justo lo que se esperaba.
>
> También probé qué pasa cuando no hay resultados.»

**Volver al navegador** y poner población desde 280 000 hasta 300 000.

> «No se rompe: dice que ningún cantón cumple y sugiere qué hacer.»

---

## 6:20 – 7:00 · Hallazgos y cierre

> «Y la conclusión de todo esto, que está al pie del dashboard.
>
> **Primero:** Esmeraldas queda fuera por completo de la campaña de temporada
> seca. Su índice promedio es 57,3 frente al 85,2 de Manabí. En Eloy Alfaro
> llovieron 946 milímetros y hubo dos días secos de 92. Promocionar playa ahí
> en esos meses es tirar el presupuesto.
>
> **Segundo:** la restricción que más recorta la lista no es el clima, es el
> tamaño del cantón. Siete cantones tienen buen clima y caen solo por
> población, frente a seis que fallan solo por clima.
>
> **La recomendación** es concentrar la campaña en Manabí, bajar el umbral de
> población a 29 000 para incorporar a Jaramijó, y sacar a Esmeraldas de la
> temporada seca.
>
> Con una advertencia: esto es análisis descriptivo. El índice solo mide lluvia
> y temperatura de 92 días. No mide hoteles, ni carreteras, ni seguridad. Y no
> demuestra que promocionar un cantón produzca más visitantes: solo dice dónde
> el clima acompañó.
>
> El código está en el repositorio enlazado en la descripción. Gracias.»

**En pantalla:** el panel de hallazgos, y al final la vista general completa.

---

## Checklist de lo que el video debe mostrar

Para que no falte nada de lo que pide la rúbrica:

- [ ] Conexión real a PostgreSQL (el indicador de la cabecera)
- [ ] Los seis indicadores
- [ ] Los cuatro gráficos
- [ ] La tabla de detalle
- [ ] Selector de escenario
- [ ] Al menos dos filtros adicionales (provincia y rango de población)
- [ ] Actualización dinámica al filtrar
- [ ] Drill-down (clic en provincia y en fila) y roll-up (botón por provincia)
- [ ] Restablecer filtros
- [ ] Comparación de los tres escenarios
- [ ] Simulador: mover los dos umbrales, ver el cambio, restablecer
- [ ] Mención explícita de que la simulación no modifica la base
- [ ] Validación con SQL en terminal
- [ ] Comportamiento ante una selección sin resultados
- [ ] Dos hallazgos con cifras y una acción recomendada
- [ ] Mención de las limitaciones

---

## Después de grabar

1. Subir a YouTube **como «no listado»** (no privado: un video privado no se
   puede abrir desde el enlace y la entrega quedaría inaccesible).
2. Copiar el enlace y pegarlo en el PDF de entrega y en el README.
3. **Abrir el enlace en una ventana de incógnito** para confirmar que se ve sin
   iniciar sesión.
