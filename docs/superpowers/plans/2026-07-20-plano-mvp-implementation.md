# Plano — Plan de implementación del MVP

## Estructura

- `src/server`: API Fastify, acceso SQLite, migraciones, reglas de dominio y cliente TMDB.
- `src/client`: aplicación Vue 3/Vite.
- `src/shared`: tipos y constantes compartidos.
- `tests`: pruebas de dominio y API.
- raíz: Dockerfile, Compose y configuración TypeScript/Vite.

## Mapa de componentes Vue

- `App.vue`: composición de la aplicación, navegación y apertura de overlays.
- `MediaWorkspace.vue`: elige y compone las zonas según películas o series; recibe medios y emite acciones.
- `ProgressSpotlight.vue`: representa una serie en progreso, sus avances y el selector de series activas.
- `WatchlistMarquee.vue`: muestra pendientes y emite selección, movimiento y reordenación.
- `ViewingDiary.vue`: muestra elementos terminados cronológicamente y emite selección.
- `AddMediaDialog.vue`: busca en TMDB, ofrece entrada manual y emite el título creado.
- `MediaDetailDrawer.vue`: edita metadatos, estado, puntuación, fecha y nota; compone episodios para series.
- `EpisodeList.vue`: muestra episodios, progreso y puntuación, y emite actualizaciones tipadas.
- `StarRating.vue`: control accesible reutilizable de cero a cinco estrellas.
- `PosterArtwork.vue`: carga portadas y ofrece un fallback gráfico coherente.
- `useMediaLibrary.ts`: fuente única de estado remoto y acciones de API.

Los componentes reciben datos mediante props de solo lectura y solicitan cambios mediante eventos. `useMediaLibrary` concentra efectos y mutaciones remotas; las colecciones filtradas serán valores computados.

## Backend

1. Crear migraciones idempotentes para medios, progreso y episodios.
2. Implementar repositorios con transacciones para cambios relacionados.
3. Validar entradas con Zod y reglas específicas por tipo.
4. Exponer CRUD, movimiento de estado, progreso y puntuación de episodios.
5. Añadir búsqueda e importación TMDB con degradación clara cuando falte el token.
6. Servir el frontend compilado en producción.

## Frontend

1. Crear tokens visuales, reset accesible y shell adaptable.
2. Implementar los tres tratamientos visuales: foco, marquesina y diario.
3. Añadir flujos de búsqueda/importación y entrada manual.
4. Añadir detalle editable y gestión de episodios.
5. Implementar arrastre en escritorio y menús equivalentes en táctil/teclado.
6. Añadir estados vacíos, errores recuperables y feedback inmediato.

## Verificación

- Pruebas unitarias de estados, puntuación media y sobrescritura manual.
- Pruebas de integración usando una base SQLite temporal y `fastify.inject`.
- Comprobación de tipos con `vue-tsc` y TypeScript del servidor.
- Compilación de producción.
- Construcción y arranque con Docker Compose.
- Revisión visual en escritorio y móvil, incluida navegación por teclado y movimiento reducido.
