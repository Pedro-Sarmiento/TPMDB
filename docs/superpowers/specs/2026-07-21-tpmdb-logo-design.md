# Diseño del logo de TPMDB

## Objetivo

Crear una identidad propia para TPMDB —The Pedro's Movie Database— que combine una referencia cinematográfica personal con una silueta legible en el navegador. El sistema tendrá un logo completo y un favicon simplificado, ambos dibujados como SVG nativo.

## Concepto aprobado

El símbolo muestra una espada original completamente envainada. La empuñadura y la guarda horizontal forman visualmente la letra `T`. La funda constituye el asta de la letra `P`, mientras que su correa de suspensión dibuja el ojo curvo de la `P`. El frente de la funda incorpora `MDB` en ese orden. El pomo utiliza una cabeza de lobo geométrica propia, inspirada en la fantasía cinematográfica sin reproducir los detalles de una pieza licenciada.

## Lenguaje visual

- Personalidad: cinematográfica, elegante y ligeramente art déco.
- Fondo: carbón uniforme `#111114`.
- Marfil: `#F3E9D2` para el lobo, la empuñadura y la guarda.
- Dorado antiguo: `#D4A62A` para la funda, la correa y los detalles.
- Construcción: formas planas, contornos robustos y alto contraste.
- Exclusiones: degradados, resplandores, sombras, texturas, efectos 3D y marcas de franquicias.

## Variantes

### Logo completo

El logo completo conserva el lobo, la empuñadura, la guarda, la funda, la correa y el grabado `MDB`. Se utilizará en superficies con espacio suficiente, como la cabecera o una futura pantalla de presentación. Su SVG tendrá un `viewBox` vertical y no dependerá de tipografías externas: las letras se representarán mediante trazados o geometría vectorial.

### Favicon

El favicon utilizará un `viewBox` cuadrado y una composición más compacta. Mantendrá el lobo simplificado, la empuñadura, la guarda-T y la correa-P. Omitirá `MDB`, la punta decorativa de la funda y la hebilla detallada para conservar legibilidad a 16, 32 y 48 píxeles. La hebilla, si se conserva como cierre visual, será un único rectángulo sin detalles internos.

## Integración

- Guardar los recursos en `public/logo.svg` y `public/favicon.svg`.
- Declarar `favicon.svg` mediante `<link rel="icon" type="image/svg+xml" href="/favicon.svg">` en `index.html`.
- Mantener `meta[name="theme-color"]` alineado con el fondo carbón.
- No incorporar el PNG generado a la aplicación; sirve únicamente como referencia de composición.

## Accesibilidad y degradación

Los SVG incluirán un nombre accesible cuando se presenten como contenido. El favicon se declarará como recurso del documento y no necesitará texto alternativo. Las formas conservarán contraste suficiente sobre el fondo carbón y seguirán siendo identificables en monocromo.

## Validación

- Comprobar que ambos archivos sean SVG válidos y no incluyan imágenes rasterizadas incrustadas.
- Ejecutar las pruebas y la compilación existentes.
- Verificar en el navegador que `/favicon.svg` responde correctamente y que la pestaña lo muestra.
- Inspeccionar el favicon a 16, 32 y 48 píxeles para confirmar que la silueta no se cierra ni pierde la lectura TP.
- Confirmar que no aparecen errores nuevos en la consola del navegador.

## Fuera de alcance

No se crearán archivos ICO, animaciones, un sistema completo de marca, material para redes sociales ni variantes de color adicionales en esta iteración.
