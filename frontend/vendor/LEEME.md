# Librerías externas

`echarts.min.js` — Apache ECharts 5.5.1, distribución oficial descargada del
paquete npm `echarts@5.5.1`. Licencia Apache 2.0.

Se incluye una copia local en lugar de enlazar a un CDN para que la aplicación
funcione sin conexión a internet y para que el repositorio sea reproducible tal
cual, sin depender de que un servicio externo siga disponible.

Para actualizarla:

    npm pack echarts@5.5.1
    tar xzf echarts-5.5.1.tgz package/dist/echarts.min.js
    cp package/dist/echarts.min.js frontend/vendor/
