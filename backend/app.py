"""
Costa Analitica - API y servidor de la aplicacion.

Capa de servidor del dashboard. Se conecta a PostgreSQL con las credenciales
que llegan por variables de entorno (ver .env.example), resuelve los calculos
en la base y entrega JSON al navegador. El frontend nunca ve la cadena de
conexion ni ejecuta SQL.

Ejecutar:
    uvicorn backend.app:aplicacion --reload --port 8000
"""

import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import create_engine, text
from sqlalchemy.exc import SQLAlchemyError

import consultas as q

load_dotenv()

RAIZ = Path(__file__).resolve().parent.parent
FRONTEND = RAIZ / "frontend"

PG = {
    "host": os.getenv("PGHOST", "localhost"),
    "port": os.getenv("PGPORT", "5433"),
    "db":   os.getenv("PGDATABASE", "bi_database"),
    "user": os.getenv("PGUSER", "bi_user"),
    "pwd":  os.getenv("PGPASSWORD", "bi_password"),
}
URL = "postgresql+psycopg2://{user}:{pwd}@{host}:{port}/{db}".format(**PG)

motor = create_engine(URL, pool_pre_ping=True, pool_size=5,
                      connect_args={"client_encoding": "utf8",
                                    "connect_timeout": 5})

aplicacion = FastAPI(title="Costa Analitica",
                     description="Dashboard de priorizacion de cantones para turismo de playa",
                     version="1.0")


@aplicacion.exception_handler(SQLAlchemyError)
async def error_de_base(request, exc):
    """Un fallo de base de datos no debe devolver una traza al navegador."""
    return JSONResponse(
        status_code=503,
        content={"detalle": "No hay conexion con PostgreSQL. "
                            "Comprobar que el contenedor este levantado "
                            "(docker compose up -d) y que el puerto coincida."})


# ------------------------------------------------------------------ salud
@aplicacion.get("/api/salud")
def salud():
    """Estado de la conexion y fecha de la ultima carga de datos."""
    try:
        with motor.connect() as cx:
            fila = cx.execute(text(
                "SELECT COUNT(*) AS filas, MAX(cargado_en) AS actualizado "
                "FROM reto_etl.decision_cantones")).mappings().one()
        return {"conectado": True,
                "base": PG["db"],
                "host": PG["host"] + ":" + PG["port"],
                "filas": fila["filas"],
                "actualizado": fila["actualizado"].isoformat() if fila["actualizado"] else None}
    except SQLAlchemyError:
        raise HTTPException(status_code=503, detail="Sin conexion con PostgreSQL")


# --------------------------------------------------------------- metadatos
@aplicacion.get("/api/metadatos")
def metadatos():
    """Valores que alimentan los filtros: escenarios, provincias y rangos."""
    with motor.connect() as cx:
        escenarios = q.filas(cx, q.SQL_ESCENARIOS)
        provincias = [f["provincia"] for f in q.filas(cx, q.SQL_PROVINCIAS)]
        rangos = q.filas(cx, q.SQL_RANGOS)[0]
    for e in escenarios:
        if e["actualizado"]:
            e["actualizado"] = e["actualizado"].isoformat()
    return {"escenarios": escenarios,
            "provincias": provincias,
            "rangos": rangos,
            "umbrales_originales": {
                "indice": q.UMBRAL_INDICE_ORIGINAL,
                "poblacion": q.UMBRAL_POBLACION_ORIGINAL},
            "granularidad": q.GRANULARIDAD}


# ---------------------------------------------------------------- analisis
@aplicacion.get("/api/analisis")
def analisis(
    escenario: str = Query("base"),
    provincias: str = Query("", description="Lista separada por comas; vacio = todas"),
    poblacion_min: int = Query(0, ge=0),
    poblacion_max: int = Query(10_000_000, ge=0),
    umbral_indice: float = Query(q.UMBRAL_INDICE_ORIGINAL, ge=0, le=100),
    umbral_poblacion: int = Query(q.UMBRAL_POBLACION_ORIGINAL, ge=0),
):
    """
    Nucleo del dashboard: indicadores, detalle y composicion por provincia.

    Los umbrales son parametros de analisis. Cambiarlos reclasifica los
    cantones al vuelo y NO modifica la tabla almacenada.
    """
    lista = [p.strip() for p in provincias.split(",") if p.strip()]
    with motor.connect() as cx:
        datos = q.analisis(cx, escenario, lista, poblacion_min, poblacion_max,
                           umbral_indice, umbral_poblacion)
    datos["filtros"] = {"escenario": escenario, "provincias": lista,
                        "poblacion_min": poblacion_min, "poblacion_max": poblacion_max,
                        "umbral_indice": umbral_indice,
                        "umbral_poblacion": umbral_poblacion}
    return datos


# ------------------------------------------------------------- comparacion
@aplicacion.get("/api/comparacion")
def comparacion(variante: str = Query(..., description="prueba_1 o prueba_2")):
    """Diferencias entre el escenario base y una de sus variantes."""
    if variante == "base":
        raise HTTPException(400, "La comparacion requiere una variante, no el escenario base.")
    with motor.connect() as cx:
        detalle = q.filas(cx, q.SQL_COMPARACION, variante=variante)
    resumen = {}
    for fila in detalle:
        resumen[fila["efecto"]] = resumen.get(fila["efecto"], 0) + 1
    return {"variante": variante, "resumen": resumen,
            "afectados": [f for f in detalle if f["efecto"] != "SIN CAMBIO"],
            "detalle": detalle}


# ---------------------------------------------------------------- ficha
@aplicacion.get("/api/canton")
def ficha(escenario: str, provincia: str, canton: str):
    """Drill-down al ultimo nivel: un canton concreto dentro de un escenario."""
    with motor.connect() as cx:
        resultado = q.filas(cx, q.SQL_FICHA, escenario=escenario,
                            provincia=provincia, canton=canton)
    if not resultado:
        raise HTTPException(404, "No existe ese canton en el escenario indicado.")
    fila = resultado[0]
    if fila.get("cargado_en"):
        fila["cargado_en"] = fila["cargado_en"].isoformat()
    return fila


# ------------------------------------------------------------- frontend
if FRONTEND.exists():
    aplicacion.mount("/estaticos", StaticFiles(directory=FRONTEND), name="estaticos")

    @aplicacion.get("/")
    def inicio():
        return FileResponse(FRONTEND / "index.html")
