/* =====================================================================
   Costa Analitica - logica de la interfaz

   El navegador no contiene datos ni credenciales: todo lo pide a la API,
   que a su vez consulta PostgreSQL. Los umbrales del simulador viajan como
   parametros de la peticion, nunca modifican la base.
   ===================================================================== */

"use strict";

// ---------------------------------------------------------------- colores
const COLOR = {
  PRIORITARIO:     "#0f8a63",
  "SEGUNDA LINEA": "#c8831a",
  DESCARTADO:      "#7b8893",
  mar:             "#12657f",
  turquesa:        "#0e9aa7",
  arena:           "#e8b84b",
  borde:           "#dfe5e9",
  texto:           "#16242c",
  textoMedio:      "#5a6b75",
  alerta:          "#b4452f",
};

const ORIGINAL = { indice: 70, poblacion: 30000 };

// ------------------------------------------------------------ estado
const estado = {
  escenario: "base",
  provincias: [],          // vacio = todas
  pobMin: 0,
  pobMax: 1000000,
  rangoPob: [0, 1000000],  // limites reales del conjunto, para restablecer
  umbralIndice: ORIGINAL.indice,
  umbralPoblacion: ORIGINAL.poblacion,
  nivel: "canton",         // canton | provincia  (drill-down / roll-up)
  orden: { col: "prioridad", dir: 1 },
  seleccion: null,
  datos: null,
  variante: "prueba_1",
};

const graficos = {};
const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------ utilidades
const nf = new Intl.NumberFormat("es-EC");
const num = (v, dec = 0) =>
  v === null || v === undefined || v === "" || Number.isNaN(Number(v))
    ? "—"
    : new Intl.NumberFormat("es-EC", {
        minimumFractionDigits: dec, maximumFractionDigits: dec,
      }).format(Number(v));

function retrasar(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

function mostrarError(mensaje) {
  $("zona-error").innerHTML =
    `<div class="aviso-error"><strong>No se pudieron cargar los datos.</strong><br>${mensaje}</div>`;
}
function limpiarError() { $("zona-error").innerHTML = ""; }

async function pedir(ruta) {
  const r = await fetch(ruta);
  if (!r.ok) {
    let detalle = `El servidor respondió ${r.status}.`;
    try { const j = await r.json(); detalle = j.detalle || j.detail || detalle; } catch (e) {}
    throw new Error(detalle);
  }
  return r.json();
}

// =====================================================================
// 1. ARRANQUE
// =====================================================================
async function iniciar() {
  try {
    const salud = await pedir("/api/salud");
    $("estado-conexion").innerHTML =
      `<span class="punto"></span>PostgreSQL · ${salud.base} · ${nf.format(salud.filas)} registros`;
    if (salud.actualizado) {
      const f = new Date(salud.actualizado);
      $("estado-actualizacion").textContent =
        "Última actualización de los datos: " +
        f.toLocaleString("es-EC", { dateStyle: "medium", timeStyle: "short" });
    }
  } catch (e) {
    $("estado-conexion").innerHTML = `<span class="punto mal"></span>Sin conexión con PostgreSQL`;
    mostrarError(e.message + " Levante el contenedor con <code>docker compose up -d</code> y recargue.");
    return;
  }

  let meta;
  try { meta = await pedir("/api/metadatos"); }
  catch (e) { mostrarError(e.message); return; }

  // Escenarios
  const sel = $("sel-escenario");
  sel.innerHTML = meta.escenarios.map((e) => {
    const nombre = { base: "Base · fuentes originales",
                     prueba_1: "Prueba 1 · cambio que altera la decisión",
                     prueba_2: "Prueba 2 · cambio que conserva la decisión" }[e.escenario] || e.escenario;
    return `<option value="${e.escenario}">${nombre}</option>`;
  }).join("");

  // Provincias como chips multiselección
  $("chips-provincia").innerHTML = meta.provincias.map((p) =>
    `<button class="chip" type="button" data-prov="${p}" aria-pressed="false">${p}</button>`).join("");

  // Rangos de población
  estado.rangoPob = [Number(meta.rangos.poblacion_min), Number(meta.rangos.poblacion_max)];
  estado.pobMin = estado.rangoPob[0];
  estado.pobMax = estado.rangoPob[1];
  $("pob-min").value = estado.pobMin;
  $("pob-max").value = estado.pobMax;
  $("pob-min").min = estado.rangoPob[0];
  $("pob-max").max = estado.rangoPob[1];
  $("sl-poblacion").max = Math.ceil(estado.rangoPob[1] / 1000) * 1000;

  prepararEventos();
  crearGraficos();
  await refrescar();
  await cargarComparacion();
}

// =====================================================================
// 2. EVENTOS
// =====================================================================
function prepararEventos() {
  $("sel-escenario").addEventListener("change", (e) => {
    estado.escenario = e.target.value;      // operacion OLAP: slice
    estado.seleccion = null;
    cerrarFicha();
    refrescar();
  });

  $("chips-provincia").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    const p = b.dataset.prov;
    const i = estado.provincias.indexOf(p);
    if (i >= 0) estado.provincias.splice(i, 1); else estado.provincias.push(p);
    b.setAttribute("aria-pressed", i >= 0 ? "false" : "true");
    refrescar();                            // operacion OLAP: dice
  });

  const cambioPob = retrasar(() => {
    estado.pobMin = Number($("pob-min").value || estado.rangoPob[0]);
    estado.pobMax = Number($("pob-max").value || estado.rangoPob[1]);
    // No se reordenan los valores: si el minimo supera al maximo la consulta
    // no devuelve nada y la tabla lo explica, en vez de cambiar en silencio
    // lo que el usuario escribio.
    refrescar();
  }, 420);
  $("pob-min").addEventListener("input", cambioPob);
  $("pob-max").addEventListener("input", cambioPob);

  // ---- simulador
  const cambioUmbral = retrasar(refrescar, 180);
  $("sl-indice").addEventListener("input", (e) => {
    estado.umbralIndice = Number(e.target.value);
    $("eti-indice").textContent = estado.umbralIndice;
    cambioUmbral();
  });
  $("sl-poblacion").addEventListener("input", (e) => {
    estado.umbralPoblacion = Number(e.target.value);
    $("eti-poblacion").textContent = nf.format(estado.umbralPoblacion);
    cambioUmbral();
  });
  $("btn-umbrales").addEventListener("click", () => {
    estado.umbralIndice = ORIGINAL.indice;
    estado.umbralPoblacion = ORIGINAL.poblacion;
    $("sl-indice").value = ORIGINAL.indice;
    $("sl-poblacion").value = ORIGINAL.poblacion;
    $("eti-indice").textContent = ORIGINAL.indice;
    $("eti-poblacion").textContent = nf.format(ORIGINAL.poblacion);
    refrescar();
  });

  // ---- restablecer todo
  $("btn-restablecer").addEventListener("click", () => {
    estado.provincias = [];
    estado.pobMin = estado.rangoPob[0];
    estado.pobMax = estado.rangoPob[1];
    estado.umbralIndice = ORIGINAL.indice;
    estado.umbralPoblacion = ORIGINAL.poblacion;
    estado.nivel = "canton";
    estado.seleccion = null;
    estado.orden = { col: "prioridad", dir: 1 };
    $("pob-min").value = estado.pobMin;
    $("pob-max").value = estado.pobMax;
    $("sl-indice").value = ORIGINAL.indice;
    $("sl-poblacion").value = ORIGINAL.poblacion;
    $("eti-indice").textContent = ORIGINAL.indice;
    $("eti-poblacion").textContent = nf.format(ORIGINAL.poblacion);
    document.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", "false"));
    marcarNivel();
    cerrarFicha();
    refrescar();
  });

  // ---- nivel de agregacion: drill-down / roll-up
  $("btn-canton").addEventListener("click", () => { estado.nivel = "canton"; marcarNivel(); pintarTabla(); });
  $("btn-provincia").addEventListener("click", () => { estado.nivel = "provincia"; marcarNivel(); pintarTabla(); });

  $("btn-cerrar-ficha").addEventListener("click", cerrarFicha);

  $("sel-variante").addEventListener("change", (e) => {
    estado.variante = e.target.value;
    cargarComparacion();
  });

  window.addEventListener("resize", retrasar(() => {
    Object.values(graficos).forEach((g) => g && g.resize());
  }, 160));
}

function marcarNivel() {
  $("btn-canton").setAttribute("aria-pressed", estado.nivel === "canton");
  $("btn-provincia").setAttribute("aria-pressed", estado.nivel === "provincia");
}

// =====================================================================
// 3. CARGA Y PINTADO
// =====================================================================
async function refrescar() {
  const url = "/api/analisis?" + new URLSearchParams({
    escenario: estado.escenario,
    provincias: estado.provincias.join(","),
    poblacion_min: estado.pobMin,
    poblacion_max: estado.pobMax,
    umbral_indice: estado.umbralIndice,
    umbral_poblacion: estado.umbralPoblacion,
  });

  document.querySelectorAll(".panel").forEach((p) => p.classList.add("cargando"));
  try {
    estado.datos = await pedir(url);
    limpiarError();
  } catch (e) {
    mostrarError(e.message);
    return;
  } finally {
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("cargando"));
  }

  pintarResumenFiltros();
  pintarKPI();
  pintarRanking();
  pintarDispersion();
  pintarProvincias();
  pintarSimulador();
  pintarTabla();
  pintarHallazgos();
}

// ------------------------------------------------------- resumen filtros
function pintarResumenFiltros() {
  const f = estado.datos.filtros;
  const partes = [`<span>Mostrando:</span>`,
    `<span class="etiqueta-activa">escenario ${f.escenario}</span>`];
  partes.push(`<span class="etiqueta-activa">${f.provincias.length ? f.provincias.join(" + ") : "todas las provincias"}</span>`);
  if (f.poblacion_min > estado.rangoPob[0] || f.poblacion_max < estado.rangoPob[1]) {
    partes.push(`<span class="etiqueta-activa">población ${nf.format(f.poblacion_min)} – ${nf.format(f.poblacion_max)}</span>`);
  }
  if (estado.datos.kpi.simulacion_activa) {
    partes.push(`<span class="etiqueta-activa simulada">simulación: índice ≥ ${f.umbral_indice} y población ≥ ${nf.format(f.umbral_poblacion)}</span>`);
  } else {
    partes.push(`<span class="etiqueta-activa">umbrales originales del ETL</span>`);
  }
  $("resumen-filtros").innerHTML = partes.join("");
}

// -------------------------------------------------------------- KPI (6)
function pintarKPI() {
  const k = estado.datos.kpi;
  const v = Number(k.variacion_vs_original);
  const tarjetas = [
    { t: "Cantones evaluados", v: num(k.evaluados),
      n: `${num(k.segunda_linea)} en segunda línea · ${num(k.descartados)} descartados` },
    { t: "Cantones prioritarios", v: num(k.prioritarios), clase: "verde",
      n: "Cumplen las dos condiciones de la regla" },
    { t: "Tasa de cumplimiento", v: num(k.tasa_cumplimiento, 1) + " %",
      n: "Prioritarios sobre el total evaluado" },
    { t: "Índice de playa promedio", v: num(k.indice_promedio, 1),
      n: `Rango ${num(k.indice_minimo, 1)} – ${num(k.indice_maximo, 1)} sobre 100` },
    { t: "Población cubierta", v: num(k.poblacion_cubierta),
      n: `${k.poblacion_total > 0 ? num(100 * k.poblacion_cubierta / k.poblacion_total, 1) : "0"} % de la población evaluada` },
    { t: "Variación vs. clasificación original", clase: "ambar",
      v: (v > 0 ? "+" : "") + num(v),
      n: k.simulacion_activa
           ? `Original: ${num(k.prioritarios_originales)} prioritarios`
           : "Umbrales originales: sin variación",
      nclase: v > 0 ? "sube" : (v < 0 ? "baja" : "") },
  ];

  $("rejilla-kpi").innerHTML = tarjetas.map((c) => `
    <article class="kpi ${c.clase || ""}">
      <div class="titulo">${c.t}</div>
      <div class="valor cifra">${c.v}</div>
      <div class="nota ${c.nclase || ""}">${c.n}</div>
    </article>`).join("");
}

// =====================================================================
// 4. GRÁFICOS
// =====================================================================
function crearGraficos() {
  ["g-ranking", "g-dispersion", "g-provincias", "g-comparacion"].forEach((id) => {
    graficos[id] = echarts.init($(id), null, { renderer: "canvas" });
  });

  // Drill-down: al pulsar una provincia en el apilado, se filtra por ella
  graficos["g-provincias"].on("click", (p) => {
    const prov = p.name;
    if (!prov) return;
    estado.provincias = [prov];
    document.querySelectorAll(".chip").forEach((c) =>
      c.setAttribute("aria-pressed", String(c.dataset.prov === prov)));
    refrescar();
  });
}

const BASE_GRAFICO = {
  textStyle: { fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif", color: COLOR.textoMedio },
  grid: { left: 8, right: 18, top: 28, bottom: 8, containLabel: true },
  tooltip: {
    backgroundColor: "rgba(11,58,79,.95)", borderWidth: 0,
    textStyle: { color: "#fff", fontSize: 12 },
  },
};

/* --- 1. Barras ordenadas: comparar entidades -------------------------- */
function pintarRanking() {
  const filas = [...estado.datos.detalle]
    .sort((a, b) => b.indice_playa - a.indice_playa)
    .slice(0, 14)
    .reverse();

  graficos["g-ranking"].setOption({
    ...BASE_GRAFICO,
    tooltip: { ...BASE_GRAFICO.tooltip, trigger: "item",
      formatter: (p) => {
        const d = filas[p.dataIndex];
        return `<b>${d.canton}</b> · ${d.provincia}<br>` +
               `Índice de playa: <b>${num(d.indice_playa, 1)}</b><br>` +
               `Días secos: ${num(d.pct_dias_secos, 1)} %<br>` +
               `Población: ${nf.format(d.poblacion)}<br>` +
               `Clasificación: ${d.clasificacion}`;
      } },
    xAxis: { type: "value", max: 100, splitLine: { lineStyle: { color: "#eef2f4" } },
             axisLabel: { fontSize: 11 } },
    yAxis: { type: "category", data: filas.map((f) => f.canton),
             axisLabel: { fontSize: 11.5, color: COLOR.texto },
             axisLine: { show: false }, axisTick: { show: false } },
    series: [{
      type: "bar", barMaxWidth: 17,
      data: filas.map((f) => ({
        value: Number(f.indice_playa),
        itemStyle: { color: COLOR[f.clasificacion] || COLOR.DESCARTADO, borderRadius: [0, 4, 4, 0] },
      })),
      label: { show: true, position: "right", fontSize: 11,
               formatter: (p) => num(p.value, 1), color: COLOR.textoMedio },
      markLine: {
        silent: true, symbol: "none",
        lineStyle: { color: COLOR.arena, type: "dashed", width: 1.5 },
        label: { formatter: "umbral " + estado.umbralIndice, fontSize: 10,
                 color: "#8a5a06", position: "end" },
        data: [{ xAxis: estado.umbralIndice }],
      },
    }],
  }, true);
}

/* --- 2. Dispersión: relacionar dos variables y ver la regla ----------- */
function pintarDispersion() {
  const porClase = {};
  estado.datos.detalle.forEach((d) => {
    (porClase[d.clasificacion] = porClase[d.clasificacion] || []).push({
      value: [Number(d.poblacion), Number(d.indice_playa)], fila: d,
    });
  });

  graficos["g-dispersion"].setOption({
    ...BASE_GRAFICO,
    legend: { top: 0, right: 0, itemWidth: 9, itemHeight: 9, textStyle: { fontSize: 11 } },
    tooltip: { ...BASE_GRAFICO.tooltip, trigger: "item",
      formatter: (p) => {
        const d = p.data.fila;
        return `<b>${d.canton}</b> · ${d.provincia}<br>` +
               `Población: ${nf.format(d.poblacion)}<br>` +
               `Índice: <b>${num(d.indice_playa, 1)}</b><br>` +
               `Temperatura media: ${num(d.temp_media_c, 1)} °C`;
      } },
    grid: { left: 8, right: 22, top: 46, bottom: 34, containLabel: true },
    xAxis: { type: "log", name: "Población (escala logarítmica)", nameLocation: "middle",
             nameGap: 28, nameTextStyle: { fontSize: 11, color: COLOR.textoMedio },
             splitLine: { lineStyle: { color: "#eef2f4" } }, axisLabel: { fontSize: 10,
             formatter: (v) => v >= 1000 ? (v / 1000) + "k" : v } },
    yAxis: { type: "value", name: "Índice de playa", nameLocation: "end",
             nameGap: 15, nameTextStyle: { fontSize: 11, align: "left", color: COLOR.textoMedio },
             min: 40, max: 100, splitLine: { lineStyle: { color: "#eef2f4" } },
             axisLabel: { fontSize: 10 } },
    series: Object.entries(porClase).map(([clase, datos], i) => ({
      name: clase, type: "scatter", data: datos,
      symbolSize: 11, itemStyle: { color: COLOR[clase], opacity: .82 },
      markLine: i === 0 ? {
        silent: true, symbol: "none",
        lineStyle: { color: COLOR.arena, type: "dashed", width: 1.5 },
        label: { fontSize: 10, color: "#8a5a06", backgroundColor: "rgba(255,255,255,.85)",
                 padding: [2, 4], borderRadius: 3 },
        data: [
          { yAxis: estado.umbralIndice,
            label: { formatter: "índice ≥ " + estado.umbralIndice, position: "insideStartTop" } },
          { xAxis: Math.max(estado.umbralPoblacion, 1),
            label: { formatter: "pobl. ≥ " + nf.format(estado.umbralPoblacion),
                     position: "insideEndBottom", rotate: 0 } },
        ],
      } : undefined,
    })),
  }, true);
}

/* --- 3. Barras apiladas: composición por provincia (roll-up) ---------- */
function pintarProvincias() {
  const filas = estado.datos.por_provincia;
  const clases = ["PRIORITARIO", "SEGUNDA LINEA", "DESCARTADO"];
  const campo = { "PRIORITARIO": "prioritarios", "SEGUNDA LINEA": "segunda_linea", "DESCARTADO": "descartados" };

  graficos["g-provincias"].setOption({
    ...BASE_GRAFICO,
    legend: { top: 0, right: 0, itemWidth: 9, itemHeight: 9, textStyle: { fontSize: 11 } },
    tooltip: { ...BASE_GRAFICO.tooltip, trigger: "axis", axisPointer: { type: "shadow" } },
    xAxis: { type: "category", data: filas.map((f) => f.provincia),
             axisLabel: { fontSize: 11.5, color: COLOR.texto },
             axisTick: { show: false } },
    yAxis: { type: "value", splitLine: { lineStyle: { color: "#eef2f4" } },
             axisLabel: { fontSize: 10 }, minInterval: 1 },
    series: clases.map((c, i) => ({
      name: c, type: "bar", stack: "total", barMaxWidth: 54,
      itemStyle: { color: COLOR[c], borderRadius: i === 0 ? [0, 0, 0, 0] : [0, 0, 0, 0] },
      emphasis: { focus: "series" },
      label: { show: true, fontSize: 11, color: "#fff",
               formatter: (p) => p.value > 0 ? p.value : "" },
      data: filas.map((f) => Number(f[campo[c]])),
    })),
  }, true);
}

/* --- 4. Comparación de escenarios ------------------------------------ */
async function cargarComparacion() {
  let datos;
  try { datos = await pedir("/api/comparacion?variante=" + estado.variante); }
  catch (e) { $("resumen-comparacion").textContent = e.message; return; }

  const afectados = datos.afectados;
  const resumen = datos.resumen || {};
  const sinCambio = resumen["SIN CAMBIO"] || 0;

  if (!afectados.length) {
    graficos["g-comparacion"].clear();
    graficos["g-comparacion"].setOption({
      ...BASE_GRAFICO,
      title: {
        text: "Ningún cantón cambió",
        subtext: `Los ${sinCambio} cantones conservan índice, clasificación y posición.\nEl registro duplicado fue detectado y eliminado durante la limpieza.`,
        left: "center", top: "center",
        textStyle: { fontSize: 16, color: COLOR.PRIORITARIO, fontWeight: 600 },
        subtextStyle: { fontSize: 12, color: COLOR.textoMedio, lineHeight: 19, align: "center" },
      },
    }, true);
  } else {
    /* Grafico de pendiente: el efecto de la variante esta en el PUESTO, no en
       el indice, que no cambia. Cada linea une la posicion en el escenario
       base con la posicion en la variante; quien sale del ranking cae al
       nivel "fuera". Se muestran los que cambian de clasificacion y los
       primeros puestos, para que el grafico siga siendo legible. */
    // Solo los que cambian de clasificacion y los primeros puestos: con una
    // linea por canton el grafico se vuelve ilegible y el patron ya se ve.
    const visibles = afectados
      .filter((a) => a.clasificacion_base !== a.clasificacion_variante
                  || (a.prioridad_base && a.prioridad_base <= 5))
      .slice(0, 7);

    // El nivel "fuera del ranking" se coloca justo debajo del ultimo puesto
    // mostrado, para no dejar el eje lleno de posiciones vacias.
    const puestosVisibles = visibles.flatMap((a) =>
      [a.prioridad_base, a.prioridad_variante].filter((x) => x != null).map(Number));
    const fuera = Math.max(...puestosVisibles, 1) + 2;
    const pos = (p) => (p === null || p === undefined ? fuera : Number(p));

    graficos["g-comparacion"].setOption({
      ...BASE_GRAFICO,
      grid: { left: 8, right: 108, top: 46, bottom: 26, containLabel: true },
      tooltip: { ...BASE_GRAFICO.tooltip, trigger: "item",
        formatter: (p) => {
          const a = p.data.fila;
          return `<b>${a.canton}</b> · ${a.provincia}<br>` +
            `Base: ${a.clasificacion_base || "no estaba"}` +
            (a.prioridad_base ? ` · puesto ${a.prioridad_base}` : " · fuera del ranking") + "<br>" +
            `${estado.variante}: ${a.clasificacion_variante || "no está"}` +
            (a.prioridad_variante ? ` · puesto ${a.prioridad_variante}` : " · fuera del ranking") + "<br>" +
            `Población: ${nf.format(a.poblacion_base || 0)} → ${nf.format(a.poblacion_variante || 0)}<br>` +
            `<b>${a.efecto}</b>`;
        } },
      xAxis: { type: "category", boundaryGap: ["18%", "18%"],
               data: ["Escenario base", estado.variante],
               axisLabel: { fontSize: 11.5, color: COLOR.texto },
               axisTick: { show: false } },
      yAxis: { type: "value", inverse: true, min: 1, max: fuera,
               name: "Puesto en el ranking", nameLocation: "start", nameGap: 16,
               nameTextStyle: { fontSize: 11, align: "left", color: COLOR.textoMedio },
               interval: 1, axisLabel: { fontSize: 10,
                 formatter: (v) => (v === fuera ? "fuera" : v) },
               splitLine: { lineStyle: { color: "#eef2f4" } } },
      series: visibles.map((a) => {
        const salio = a.clasificacion_base !== a.clasificacion_variante;
        const color = salio ? COLOR.alerta : COLOR.mar;
        return {
          name: a.canton, type: "line", symbolSize: 9,
          lineStyle: { width: salio ? 2.6 : 1.4, color,
                       opacity: salio ? 1 : .55,
                       type: salio ? "solid" : "solid" },
          itemStyle: { color },
          emphasis: { focus: "series", lineStyle: { width: 3 } },
          endLabel: { show: true, fontSize: 11, color,
                      fontWeight: salio ? 600 : 400,
                      formatter: a.canton, distance: 6 },
          labelLayout: { hideOverlap: true },
          data: [{ value: pos(a.prioridad_base), fila: a },
                 { value: pos(a.prioridad_variante), fila: a }],
        };
      }),
    }, true);
  }

  const cambiaClase = afectados.filter((a) => a.clasificacion_base !== a.clasificacion_variante);
  const cambiaPos   = afectados.filter((a) => a.clasificacion_base === a.clasificacion_variante);

  if (!afectados.length) {
    $("resumen-comparacion").innerHTML =
      `Los <b>${sinCambio}</b> cantones se mantienen idénticos al escenario base: ` +
      `mismo índice, misma clasificación y mismo puesto. La duplicación de un registro ` +
      `fue detectada durante la limpieza y no alteró ningún resultado.`;
  } else {
    const detalle = cambiaClase.map((a) =>
      `<b>${a.canton}</b> pasa de ${a.clasificacion_base} (puesto ${a.prioridad_base || "—"}) ` +
      `a ${a.clasificacion_variante} (${a.prioridad_variante ? "puesto " + a.prioridad_variante : "fuera del ranking"})`
    ).join("; ");
    $("resumen-comparacion").innerHTML =
      `<b>${cambiaClase.length}</b> cantón(es) cambian de clasificación y ` +
      `<b>${cambiaPos.length}</b> cambian de posición; <b>${sinCambio}</b> sin cambio. ` +
      (detalle ? detalle + ". " : "") +
      (cambiaPos.length ? `El resto del ranking asciende un puesto al quedar una plaza libre.` : "");
  }
}

// =====================================================================
// 5. SIMULADOR
// =====================================================================
function pintarSimulador() {
  const k = estado.datos.kpi;
  $("sim-original").textContent = num(k.prioritarios_originales);
  $("sim-simulada").textContent = num(k.prioritarios);

  const cambios = estado.datos.detalle.filter((d) => d.cambio_simulacion);
  if (!k.simulacion_activa) {
    $("sim-cambios").innerHTML =
      `<div style="color:var(--texto-tenue)">Los umbrales son los originales del ETL. ` +
      `Mueva un deslizador para ver qué cantones entrarían o saldrían de la campaña.</div>`;
    return;
  }
  if (!cambios.length) {
    $("sim-cambios").innerHTML =
      `<div style="color:var(--texto-medio)">Con estos umbrales ningún cantón cambia de clasificación ` +
      `respecto de la regla original.</div>`;
    return;
  }
  const entran = cambios.filter((d) => d.clasificacion === "PRIORITARIO");
  const salen  = cambios.filter((d) => d.clasificacion_original === "PRIORITARIO" && d.clasificacion !== "PRIORITARIO");
  const otros  = cambios.filter((d) => !entran.includes(d) && !salen.includes(d));

  const linea = (d, clase, flecha) =>
    `<div><span class="${clase}">${flecha}</span> <b>${d.canton}</b> · ` +
    `${d.clasificacion_original} → ${d.clasificacion} ` +
    `<span style="color:var(--texto-tenue)">(índice ${num(d.indice_playa, 1)}, ` +
    `población ${nf.format(d.poblacion)})</span></div>`;

  $("sim-cambios").innerHTML =
    entran.map((d) => linea(d, "entra", "▲ entra")).join("") +
    salen.map((d) => linea(d, "sale", "▼ sale")).join("") +
    otros.slice(0, 4).map((d) => linea(d, "", "•")).join("") +
    (otros.length > 4 ? `<div style="color:var(--texto-tenue)">y ${otros.length - 4} cambio(s) más entre segunda línea y descartado.</div>` : "");
}

// =====================================================================
// 6. TABLA (drill-down y roll-up)
// =====================================================================
const COLUMNAS_CANTON = [
  { c: "prioridad",      t: "#",            num: true },
  { c: "canton",         t: "Cantón" },
  { c: "provincia",      t: "Provincia" },
  { c: "poblacion",      t: "Población",    num: true, fmt: (v) => nf.format(v) },
  { c: "pct_dias_secos", t: "Días secos %", num: true, fmt: (v) => num(v, 1) },
  { c: "temp_media_c",   t: "Temp. °C",     num: true, fmt: (v) => num(v, 1) },
  { c: "indice_playa",   t: "Índice",       num: true, fmt: (v) => num(v, 1) },
  { c: "clasificacion",  t: "Clasificación" },
];
const COLUMNAS_PROVINCIA = [
  { c: "provincia",       t: "Provincia" },
  { c: "cantones",        t: "Cantones",       num: true },
  { c: "prioritarios",    t: "Prioritarios",   num: true },
  { c: "segunda_linea",   t: "Segunda línea",  num: true },
  { c: "descartados",     t: "Descartados",    num: true },
  { c: "indice_promedio", t: "Índice medio",   num: true, fmt: (v) => num(v, 1) },
  { c: "poblacion",       t: "Población",      num: true, fmt: (v) => nf.format(v) },
];

function pintarTabla() {
  if (!estado.datos) return;
  const porProvincia = estado.nivel === "provincia";
  const columnas = porProvincia ? COLUMNAS_PROVINCIA : COLUMNAS_CANTON;
  const filas = [...(porProvincia ? estado.datos.por_provincia : estado.datos.detalle)];

  // Estado vacío: un filtro puede no devolver nada y hay que decirlo
  if (!filas.length) {
    $("tabla-cabeza").innerHTML = "";
    $("tabla-cuerpo").innerHTML = "";
    $("tabla-estado").innerHTML =
      `<div class="estado"><strong>Ningún cantón cumple los filtros seleccionados.</strong>
       ${estado.pobMin > estado.pobMax
          ? "El mínimo de población es mayor que el máximo."
          : "Pruebe a ampliar el rango de población o a añadir provincias."}
       También puede pulsar «Restablecer todo».</div>`;
    return;
  }
  $("tabla-estado").innerHTML = "";

  // Orden
  const { col, dir } = estado.orden;
  if (columnas.some((x) => x.c === col)) {
    filas.sort((a, b) => {
      const x = a[col], y = b[col];
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      return (typeof x === "number" ? x - y : String(x).localeCompare(String(y), "es")) * dir;
    });
  }

  $("tabla-cabeza").innerHTML = "<tr>" + columnas.map((k) =>
    `<th class="${k.num ? "num" : ""}" data-col="${k.c}">${k.t}${col === k.c ? (dir === 1 ? " ↑" : " ↓") : ""}</th>`
  ).join("") + "</tr>";

  $("tabla-cuerpo").innerHTML = filas.map((f) => {
    const elegida = !porProvincia && estado.seleccion === f.canton ? "elegida" : "";
    return `<tr class="${elegida}" data-canton="${f.canton || ""}" data-provincia="${f.provincia}">` +
      columnas.map((k) => {
        let v = f[k.c];
        if (k.c === "clasificacion") {
          const extra = f.cambio_simulacion
            ? `<span class="marca-cambio" title="Cambió respecto de la clasificación original">●</span>` : "";
          return `<td><span class="insignia ${String(v).replace(/ /g, "_")}">${v}</span>${extra}</td>`;
        }
        if (v === null || v === undefined) v = "—";
        else if (k.fmt) v = k.fmt(v);
        return `<td class="${k.num ? "num" : ""}">${v}</td>`;
      }).join("") + "</tr>";
  }).join("");

  $("tabla-cabeza").querySelectorAll("th").forEach((th) => {
    th.addEventListener("click", () => {
      const c = th.dataset.col;
      estado.orden = { col: c, dir: estado.orden.col === c ? -estado.orden.dir : 1 };
      pintarTabla();
    });
  });

  $("tabla-cuerpo").querySelectorAll("tr").forEach((tr) => {
    tr.addEventListener("click", () => {
      if (porProvincia) {                 // roll-up -> drill-down a esa provincia
        estado.provincias = [tr.dataset.provincia];
        estado.nivel = "canton";
        document.querySelectorAll(".chip").forEach((c) =>
          c.setAttribute("aria-pressed", String(c.dataset.prov === tr.dataset.provincia)));
        marcarNivel();
        refrescar();
      } else {
        abrirFicha(tr.dataset.provincia, tr.dataset.canton);
      }
    });
  });
}

// =====================================================================
// 7. FICHA DEL CANTÓN (último nivel del drill-down)
// =====================================================================
async function abrirFicha(provincia, canton) {
  let f;
  try {
    f = await pedir("/api/canton?" + new URLSearchParams({
      escenario: estado.escenario, provincia, canton }));
  } catch (e) { mostrarError(e.message); return; }

  estado.seleccion = canton;
  pintarTabla();

  $("ficha-titulo").textContent = `${f.canton} · ${f.provincia}`;
  $("ficha-subtitulo").innerHTML =
    `Cabecera cantonal: ${f.cabecera || "—"} · Escenario <b>${estado.escenario}</b> · ` +
    `${f.cantones_por_encima} cantón(es) con mejor índice en este escenario`;

  const datos = [
    ["Índice de playa", num(f.indice_playa, 1), "sobre 100"],
    ["Clasificación original", f.clasificacion, f.prioridad ? "puesto " + f.prioridad : "fuera del ranking"],
    ["Población", nf.format(f.poblacion), "habitantes (censo 2022)"],
    ["Superficie", num(f.superficie_km2, 0), "km²"],
    ["Días secos", `${f.dias_secos} / ${f.dias_observados}`, num(f.pct_dias_secos, 1) + " % del período"],
    ["Lluvia acumulada", num(f.precip_total_mm, 1), "mm en el período"],
    ["Temperatura media", num(f.temp_media_c, 1), "°C"],
    ["Confort térmico", num(f.confort_termico, 1), "sobre 100"],
    ["Índice medio de la provincia", num(f.indice_promedio_provincia, 1), "referencia de comparación"],
  ];
  $("ficha-datos").innerHTML = datos.map(([et, va, su]) =>
    `<div class="dato"><div class="et">${et}</div><div class="va cifra">${va}</div><div class="su">${su}</div></div>`
  ).join("");

  $("panel-ficha").style.display = "";
  $("panel-ficha").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function cerrarFicha() {
  $("panel-ficha").style.display = "none";
  estado.seleccion = null;
  if (estado.datos) pintarTabla();
}

// =====================================================================
// 8. HALLAZGOS (se redactan con las cifras que haya en pantalla)
// =====================================================================
function pintarHallazgos() {
  const k = estado.datos.kpi;
  const d = estado.datos.detalle;
  const f = estado.datos.filtros;
  if (!d.length) { $("hallazgos").innerHTML = ""; return; }

  const prov = [...estado.datos.por_provincia].sort((a, b) => b.prioritarios - a.prioritarios)[0];
  const soloClima = d.filter((x) => x.indice_playa >= f.umbral_indice && x.poblacion < f.umbral_poblacion);
  const soloTam   = d.filter((x) => x.indice_playa <  f.umbral_indice && x.poblacion >= f.umbral_poblacion);
  const mejorChico = [...soloClima].sort((a, b) => b.indice_playa - a.indice_playa)[0];
  const contexto = `Escenario <b>${f.escenario}</b> · ` +
    `${f.provincias.length ? f.provincias.join(" + ") : "todas las provincias"} · ` +
    `umbrales ${f.umbral_indice} / ${nf.format(f.umbral_poblacion)}`;

  const hallazgos = [];

  hallazgos.push({
    t: `La campaña se concentra en ${prov.provincia}`,
    p: `De los ${k.prioritarios} cantones prioritarios, ${prov.prioritarios} están en ${prov.provincia}, ` +
       `cuyo índice medio es ${num(prov.indice_promedio, 1)}. Concentrar la pauta en esa provincia cubre ` +
       `la mayor parte de la selección con un solo esfuerzo logístico.`,
    r: `Respaldo: barras apiladas por provincia y tarjeta «Cantones prioritarios». ${contexto}.`,
  });

  if (soloClima.length) {
    hallazgos.push({
      t: `El clima no es el cuello de botella: lo es el tamaño del cantón`,
      p: `${soloClima.length} cantones superan el umbral climático pero quedan fuera por población` +
         (mejorChico ? `, encabezados por ${mejorChico.canton} (índice ${num(mejorChico.indice_playa, 1)}, ` +
         `solo ${nf.format(mejorChico.poblacion)} habitantes)` : "") +
         `. Frente a ${soloTam.length} que fallan únicamente por clima. La restricción que más recorta ` +
         `la lista es la capacidad de servicios, no el tiempo.`,
      r: `Respaldo: dispersión población–índice, cuadrante superior izquierdo. ${contexto}.`,
    });
  }

  hallazgos.push({
    t: "Acción recomendada",
    p: `Dirigir la primera ola de la campaña a los ${k.prioritarios} cantones prioritarios, que concentran ` +
       `${nf.format(k.poblacion_cubierta)} habitantes, y abrir una segunda línea de promoción conjunta para ` +
       `los cantones de buen clima y poca capacidad, apoyándolos en el cantón grande más cercano. ` +
       `Responsable sugerido: la dirección de turismo de cada prefectura provincial.`,
    r: `Limitaciones: el índice resume solo lluvia y temperatura de un período de 92 días de 2025; ` +
       `no incluye oferta hotelera, accesibilidad vial ni seguridad. La población es un sustituto imperfecto ` +
       `de la capacidad turística. Dos cantones quedaron sin datos climáticos por falta de coincidencia ` +
       `en el geocodificador. El análisis es descriptivo: no establece causalidad.`,
  });

  $("hallazgos").innerHTML = hallazgos.map((h) => `
    <div class="hallazgo">
      <h3>${h.t}</h3>
      <p>${h.p}</p>
      <div class="respaldo">${h.r}</div>
    </div>`).join("");
}

// ---------------------------------------------------------------- arranque
document.addEventListener("DOMContentLoaded", iniciar);
