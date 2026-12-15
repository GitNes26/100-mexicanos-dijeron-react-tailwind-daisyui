# 100 Mexicanos Dijeron

## Abrir una partida

Instala las dependencias con Node.js 20.19+ o 22.12+.

```sh
npm --prefix server ci
npm --prefix client ci
```

En terminales separadas, inicia el servidor y Vite.

```sh
npm --prefix server start
npm --prefix client run dev -- --host 0.0.0.0
```

Desde los celulares y la pantalla abre la URL de red que muestra Vite. Los dispositivos deben poder alcanzar los puertos del frontend y del WebSocket (3001 por defecto). Si la página se sirve por HTTPS, configura el proxy para enviar `/ws` al servidor WebSocket o define `VITE_WS_URL` al compilar el frontend.

Crea una sala y guarda el enlace privado del **Panel de Control**. Ese enlace también permite retomar el panel en otro navegador. Comparte con los jugadores el código de sala o los enlaces del tablero y de los dos pulsadores. Desde el inicio, **Retomar sala** abre la última pantalla que ese navegador usó.

## Qué pasa cuando se pierde la conexión

- La sala recupera la última acción confirmada por el servidor. Incluye equipos, puntajes, banco, rondas, respuestas, errores, turno, instrucciones y victoria.
- Si se pierde la conexión, las pantallas abiertas vuelven a unirse automáticamente. Si se cerró una página, abre su enlace cuando vuelva a estar disponible la red. Los pulsadores solo cuentan cuando su acción llega al servidor durante la ronda correspondiente.
- El contador sigue corriendo durante el corte. Al volver a entrar se muestra el tiempo restante.
- El panel puede reiniciar la partida o cerrar la sala mediante confirmación. Un dispositivo ausente vuelve al inicio si el panel cerró la sala mientras estaba desconectado.
- El servidor guarda los cambios en `server/.rooms/`. Usa `MXDJ_ROOMS_DIR` para ubicar ese directorio en un volumen persistente si tu despliegue reemplaza los archivos en cada actualización. Usa una sola instancia de servidor por directorio de datos.

## Pruebas

```sh
npm --prefix server test
npm --prefix client run test:browser
npm --prefix client run build
```

La prueba de navegador usa Chrome instalado localmente en modo headless. Para usar Microsoft Edge, configura `MXDJ_BROWSER_CHANNEL=msedge`. Las pruebas ejecutan sus propios procesos y escriben en directorios temporales.
