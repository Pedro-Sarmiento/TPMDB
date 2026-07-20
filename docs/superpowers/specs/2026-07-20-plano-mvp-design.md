# Plano — Diseño del MVP

Fecha: 20 de julio de 2026

## Objetivo

Plano será una aplicación web personal para registrar películas y series con menos fricción que una hoja de cálculo y más personalidad que un tablero Kanban genérico. Debe ayudar a elegir la siguiente historia, retomar rápidamente una serie y conservar un diario de lo visto.

El MVP funcionará localmente en Docker, sin cuentas ni servicios de almacenamiento externos. Los datos sobrevivirán a la sustitución o reinicio del contenedor.

## Experiencia principal

La interfaz tendrá dos pestañas: **Series** y **Películas**. Los estados se comportarán como un Kanban, pero cada uno tendrá una representación visual distinta:

- **Watchlist** se muestra como una marquesina horizontal de portadas.
- **En progreso**, exclusivo de series, utiliza un escenario amplio con la serie activa, su temporada, episodio y progreso. Si hay varias series en progreso, la actualizada más recientemente ocupa el escenario y un selector permite cambiar a las demás.
- **Vistas** se presenta como un diario cronológico con fecha, puntuación y nota.

En escritorio se podrán arrastrar títulos entre estados. En dispositivos táctiles, cada título ofrecerá acciones explícitas equivalentes. Arrastrar nunca será la única forma de completar una acción.

## Identidad visual e interacción

La dirección elegida es cinematográfica, oscura y cálida:

- Fondo carbón, superficies con contraste moderado y acento coral.
- Tipografía serif para títulos editoriales y sans serif para controles y metadatos.
- Portadas como elemento visual principal; no se repetirá el patrón de tarjeta para cada bloque.
- Las acciones pulsables responderán inmediatamente al toque.
- Los cambios espaciales usarán transiciones breves e interrumpibles, generalmente inferiores a 250 ms.
- Se respetará `prefers-reduced-motion`, conservando solo transiciones de opacidad o color necesarias para comprender el estado.

El diseño será adaptable. En móvil, el escenario, la marquesina y el diario se apilarán verticalmente sin perder ninguna función.

## Funciones incluidas

### Catálogo

- Buscar películas y series en TMDB mediante un único campo de búsqueda.
- Previsualizar portada, título, año, tipo y sinopsis antes de añadir.
- Evitar duplicados del mismo título de TMDB y tipo de contenido.
- Permitir entrada y edición manual cuando TMDB no esté configurado, falle o no encuentre un resultado.
- Editar título, portada, año, sinopsis y nota personal después de añadir.
- Eliminar un título mediante confirmación explícita.

### Películas

- Estados permitidos: `watchlist` y `watched`.
- Mover una película entre ambos estados.
- Al marcarla como vista, permitir una puntuación de una a cinco estrellas, una fecha de visionado y una nota breve.
- La puntuación puede quedar vacía y modificarse más adelante.

### Series

- Estados permitidos: `watchlist`, `in_progress` y `watched`.
- Guardar temporada y episodio actuales cuando la serie está en progreso.
- Consultar temporadas y episodios importados desde TMDB.
- Puntuar episodios individualmente de una a cinco estrellas.
- Marcar episodios como vistos y avanzar al siguiente episodio disponible.
- Al terminar la serie, guardar fecha, nota y puntuación general.
- La puntuación general sugerida será el promedio de episodios puntuados, redondeado a media estrella. El usuario podrá sobrescribirla; una puntuación sobrescrita no cambiará al puntuar más episodios.

## Datos

SQLite será la fuente de verdad y se guardará en `/data/plano.db`, montado como volumen de Docker.

Entidades principales:

- `media_items`: identificador, tipo, identificador TMDB opcional, título, año, sinopsis, portada, estado, orden, puntuación general opcional, indicador de puntuación manual, nota, fecha de finalización y marcas de tiempo.
- `series_progress`: referencia a la serie, temporada actual, episodio actual y fecha de última actividad.
- `episodes`: referencia a la serie, temporada, número, título, fecha de emisión, visto, puntuación opcional y fecha de visionado.

Las imágenes de TMDB se referenciarán por URL en el MVP; no se descargarán al volumen. Los títulos introducidos manualmente podrán utilizar una URL de portada o quedar sin imagen.

## Arquitectura

La aplicación se distribuirá como un único servicio y una única imagen Docker:

- Frontend en Vue 3 y TypeScript, compilado como archivos estáticos.
- API Node en TypeScript con rutas JSON.
- SQLite para persistencia y migraciones versionadas.
- El servidor de producción servirá tanto la API como el frontend compilado.
- `docker compose up --build` construirá y arrancará el servicio.
- `TMDB_API_TOKEN` se leerá únicamente en el servidor y nunca se incluirá en el bundle del navegador.

La interfaz se dividirá por responsabilidad: navegación de medios, escena de progreso, marquesina, diario, búsqueda, detalle de título y editor de episodios. El acceso a datos del frontend estará concentrado en un cliente de API tipado.

## API del MVP

La API expondrá operaciones para:

- listar medios por tipo y estado;
- crear, consultar, editar y eliminar un título;
- cambiar estado y orden;
- buscar en TMDB y obtener el detalle de una película o serie;
- sincronizar temporadas y episodios de una serie;
- actualizar el progreso de una serie;
- marcar y puntuar episodios.

Las validaciones impedirán estados incompatibles con el tipo, puntuaciones fuera del rango y episodios o temporadas negativos. Las escrituras relacionadas, como marcar un episodio y avanzar el progreso, se ejecutarán en una transacción.

## Errores y estados vacíos

- Si falta `TMDB_API_TOKEN`, la búsqueda indicará que la integración no está configurada y ofrecerá inmediatamente la entrada manual.
- Si TMDB no responde, se mostrará un aviso recuperable sin bloquear la colección local.
- Si una escritura falla, la interfaz conservará la edición del usuario y permitirá reintentar; no mostrará como definitivo un cambio que el servidor no haya confirmado.
- Las colecciones vacías tendrán una única acción clara para añadir el primer título.
- Una portada rota se sustituirá por un tratamiento gráfico con el título, no por un icono de imagen rota.

## Pruebas y criterios de aceptación

El MVP estará listo cuando:

1. `docker compose up --build` arranque la aplicación y la base de datos persista después de recrear el contenedor.
2. Se pueda añadir una película y una serie desde TMDB y también manualmente.
3. Se pueda mover una película entre watchlist y vistas, puntuarla y editar su fecha.
4. Se pueda mover una serie por sus tres estados, actualizar temporada y episodio y puntuar episodios.
5. La puntuación sugerida de una serie se calcule correctamente y una puntuación manual permanezca estable.
6. Los flujos anteriores funcionen mediante ratón, teclado y controles táctiles equivalentes.
7. La aplicación sea utilizable en anchuras móviles y de escritorio.
8. La API rechace datos inválidos sin corromper información existente.
9. La colección siga siendo consultable y editable sin conexión a TMDB.

Se crearán pruebas unitarias para reglas de dominio, pruebas de integración para API y SQLite, y pruebas de interfaz para los recorridos críticos de añadir, mover, actualizar progreso y puntuar.

## Fuera del MVP

- Cuentas, autenticación y colecciones de varios usuarios.
- Sincronización entre instalaciones o dispositivos.
- Funciones sociales, comentarios compartidos y perfiles públicos.
- Recomendaciones automáticas.
- Estadísticas avanzadas y objetivos de visionado.
- Seguimiento de dónde está disponible cada título.
- Descarga local de portadas o reproducción de contenido.

Estas funciones podrán añadirse después sin cambiar el modelo principal de medios, estados y episodios.
