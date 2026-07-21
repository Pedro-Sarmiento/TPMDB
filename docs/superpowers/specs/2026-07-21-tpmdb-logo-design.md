# Diseño del logo de TPMDB

## Objetivo

Integrar la identidad visual aprobada de TPMDB —The Pedro's Movie Database— en la aplicación mediante dos recursos PNG: un logo completo para la cabecera y una composición compacta para el favicon del navegador.

## Concepto aprobado

El símbolo combina una espada, una cabeza de lobo y una funda cuya correa completa la lectura visual de las iniciales de TPMDB. En el logo completo, `MDB` aparece apilado verticalmente sobre la funda. El favicon utiliza una interpretación más compacta del mismo concepto y omite `MDB` para conservar claridad a tamaños pequeños.

## Recursos aprobados

En esta iteración se utilizan las composiciones PNG entregadas y aprobadas; no se crearán ni integrarán variantes SVG.

- `public/logo.png`: composición completa con `MDB` apilado verticalmente, optimizada a un máximo de 512 × 512 px.
- `public/favicon.png`: composición compacta sin `MDB`, optimizada a un máximo de 256 × 256 px.
- Ambos recursos conservan la proporción y el encuadre originales, sin deformación, recorte ni rediseño.

## Integración

- Declarar el favicon en `index.html` mediante `<link rel="icon" type="image/png" href="/favicon.png" />`.
- Conservar `meta[name="theme-color"]` con el valor `#111114`.
- Mostrar `public/logo.png` en la cabecera de `src/client/App.vue`, junto al texto `TPMDB` y dentro del enlace principal.
- Usar aproximadamente 42 px para el logo en escritorio y 37 px en móvil, con radio de borde suave y `object-fit: cover`.
- Mantener intactos la distribución de la navegación y los controles en escritorio y móvil.

## Accesibilidad

El enlace completo de marca mantiene `aria-label="TPMDB, inicio"`. La imagen del logo utiliza `alt=""` porque el texto visible `TPMDB` ya aporta el nombre accesible y evita una lectura duplicada. El favicon se declara como recurso del documento y no necesita alternativa textual.

## Validación

- Ejecutar las pruebas existentes con `npm test`.
- Ejecutar la comprobación de tipos y compilación con `npm run build`.
- Verificar que `/logo.png` y `/favicon.png` se sirven correctamente.
- Revisar visualmente la cabecera en anchos de escritorio y móvil.
- Confirmar que el favicon aparece en la pestaña y que no se introducen errores en la consola.
- Confirmar que la integración no modifica ninguna funcionalidad de películas, series, episodios o TMDB.

## Fuera de alcance

No se crearán archivos SVG o ICO, animaciones, un sistema completo de marca, material para redes sociales ni variantes de color adicionales en esta iteración.
