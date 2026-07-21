# TPMDB — The Pedro's Movie Database

Una aplicación personal y cinematográfica para decidir qué ver, retomar series y conservar un diario de películas y series terminadas.

El contenedor y la interfaz se llaman **TPMDB**, abreviatura de **The Pedro's Movie Database**.

## Arranque con Docker

1. Copia `.env.example` como `.env` en la raíz del proyecto.
2. Añade tu token de lectura de TMDB en ese archivo: `TMDB_API_TOKEN=tu_token`. Sin token, la entrada manual seguirá funcionando.
3. Arranca la aplicación:

   ```sh
   docker compose up --build
   ```

4. Abre `http://localhost:3000`.

La base SQLite se conserva en el volumen `tpmdb_data`, incluso si recreas el contenedor.

La primera ejecución incluye una pequeña colección de demostración. Para empezar vacío, define `SEED_DEMO_DATA=false` antes de crear el volumen.

## Monitorización

`docker compose up` también levanta Prometheus, Loki, Promtail y Grafana. Abre `http://localhost:3001` (usuario `admin`, contraseña `admin` o la que definas en `GRAFANA_ADMIN_PASSWORD`) y entra en el dashboard **TPMDB — Overview**: requests/seg, latencia p50/p95, tasa de errores 5xx, memoria del proceso y los logs en vivo del contenedor `tpmdb`.

## Funciones del MVP

- Pestañas separadas para series y películas.
- Watchlist visual, escenario de series en progreso y diario cronológico.
- Búsqueda e importación desde TMDB con alternativa manual.
- Progreso por temporada y episodio.
- Puntuación de episodios y puntuación general con cinco estrellas.
- Notas y fechas personales.
- Arrastre en escritorio y selector de estado accesible en móvil.

## Desarrollo

```sh
npm install
npm run dev
```

El frontend se abre en `http://localhost:5173` y redirige las peticiones de API al servidor en el puerto 3000.

Comprobaciones:

```sh
npm run typecheck
npm test
npm run build
```
