# Un JPEG XL en un símbolo láser

[English](PAPEL.md) · [Volver al README](README.es.md)

**Para recuperar el archivo de ejemplo exacto, imprimí la hoja de 14 KiB. Para probar el objetivo de 7 KiB, imprimí la versión recomprimida.** Cada hoja lleva un solo símbolo monocromo. La imagen está dentro del símbolo, sin servidor ni enlace. La PWA incluye el lector de este formato experimental. Una cámara QR convencional no lo reconoce.

| Archivo para imprimir | Capacidad para JXL | Ejemplo codificado | Resolución | Lado en papel con margen |
| --- | ---: | ---: | --- | ---: |
| [Láser de 7 KiB](output/pdf/Atardecer-7KiB.pdf) | 7.168 bytes | [6.937 bytes](output/laser/Atardecer-7KiB.jxl) | 640 × 320 px | 108,37 mm |
| [Láser de 14 KiB](output/pdf/Atardecer-original.pdf) | 14.336 bytes | [13.951 bytes](output/laser/Atardecer-original.jxl) | 640 × 320 px | 146,30 mm |

La versión compacta conserva el encuadre y las dimensiones. La recompresión con pérdida suaviza detalles finos. La versión de 14 KiB preserva todos los bytes del JPEG XL original que generó el MVP en modo Equilibrada. La igualdad se controla con SHA-256. No se puede garantizar que un archivo arbitrario de 13.951 bytes quepa íntegro en 7.168 bytes.

Hojas en inglés para impresión · [7 KiB](output/pdf/Sunset-7KiB.pdf) · [14 KiB](output/pdf/Sunset-original.pdf)

## Cómo probarlo

Estas instrucciones corresponden a **Ajustes → Herramientas de QR y secuencias**. Desde la cámara instantánea también podés leer los dos archivos con **Revelado → Cargar código**.

1. Para comprobar la recuperación sin imprimir, abrí [PhotoQr](PhotoQr.html), elegí **Escanear → Cargar QR** y cargá [el PNG de 7 KiB](output/laser/Atardecer-7KiB.png) o [el PNG de 14 KiB](output/laser/Atardecer-original.png). Descargá el .jxl verificado.
2. Para crear otro símbolo, en **Tipo de código** seleccioná **Láser · 7 KiB** o **Láser · 14 KiB**. Para JPG, PNG y WebP se activa el ajuste a un solo símbolo. Primero se intenta preservar hasta 640 píxeles de lado mayor. El codificador mide el resultado mientras ajusta calidad y, si es necesario, resolución.
3. Si cargás un JPEG XL ya codificado, la app conserva los bytes. Si excede 7 KiB y cabe en 14 KiB, la app selecciona el perfil mayor y lo informa. Por encima de 14 KiB usá una secuencia QR o prepará una versión más pequeña. Nunca se recorta el archivo.
4. Usá **Imprimir** o los PDF de ejemplo en una láser de 600 ppp o superior. Papel A4 blanco mate, orientación vertical, negro sólido, escala 100 %, sin ajuste a página, encabezados del navegador ni ahorro de tóner. Medí la barra de control de 50 mm. Conservá todo el margen blanco. El PNG sirve para lectura digital y el PDF fija las dimensiones de impresión.
5. Colocá el papel plano con buena luz sin reflejos. Tomá una foto de frente, enfocada, con los cuatro localizadores circulares visibles. Llená el encuadre con la matriz. En PhotoQr usá **Escanear → Cargar QR** y elegí la foto en resolución original. También podés usar **Abrir cámara** si el teléfono ofrece suficiente resolución de video. Si no lee, acercate sin cortar las esquinas o probá una foto fija. El lector recibe imágenes y video. Para usar un PDF hay que imprimirlo o renderizarlo primero.
6. Si la red está disponible solo para instalar, abrí la PWA por HTTPS y esperá el punto verde antes de desconectarte. En el equipo que sirve la app podés probar los enlaces [7 KiB](http://127.0.0.1:4173/?papel=7) y [14 KiB](http://127.0.0.1:4173/?papel=14). Cerrá y reabrí las pestañas si quedó la primera versión en caché.

## Criterios de diseño

El [QR Model 2 estándar](https://www.qrcode.com/en/about/standards.html) admite hasta 2.953 bytes binarios. Para guardar 7.168 bytes hacen falta al menos 57.344 celdas binarias, equivalentes a un cuadrado de 240 por 240 antes de identificación y protección. El MVP usa una única matriz de bits de mayor tamaño que incorpora sincronización, calibración geométrica y corrección de errores. El lector conoce dos tamaños fijos.

| Parámetro | Láser 7 KiB | Láser 14 KiB |
| --- | ---: | ---: |
| Celdas por lado, sin margen | 304 | 416 |
| Celdas por lado, con margen | 320 | 432 |
| Bloques Reed–Solomon | 38 | 76 |
| Bytes antes de agregar paridad | 7.258 | 14.516 |
| Cabecera JXQ1 | 48 B | 48 B |
| Relleno al usar toda la capacidad | 42 B | 132 B |
| Bytes de paridad | 2.432 | 4.864 |
| Bits codificados | 77.520 | 155.040 |
| Píxeles a 600 ppp | 2.560 × 2.560 | 3.456 × 3.456 |
| Ancho objetivo en la foto a 4 píxeles por celda | 1.280 px | 1.728 px |

La referencia de [DENSO WAVE para QR](https://www.qrcode.com/en/howto/cell.html) recomienda al menos cuatro puntos impresos por celda. Adoptamos ocho puntos a 600 ppp, que equivalen a 0,3387 mm por celda, o dieciséis puntos a 1200 ppp a igual tamaño físico. Con seis puntos a 600 ppp los lados serían 81,28 y 109,73 mm, pero disminuiría el margen de impresión y captura. La densidad elegida es un punto de partida conservador pendiente de medición en hardware real.

Un [estudio de lectores QR](https://www.mdpi.com/1424-8220/22/19/7230) encontró un umbral práctico de 3 a 3,5 píxeles por módulo. Tomamos 4 como objetivo de captura para nuestro formato. Cuentan los píxeles del código en la foto, no los megapíxeles totales. Una imagen de video con solo 1080 píxeles en el lado corto no alcanza ese objetivo para ninguno de los perfiles. Para validar la impresión de forma independiente conviene incluir una prueba con escáner plano a 300 o 600 ppp.

### Estructura y reconstrucción

- El [protocolo JXQ1](README.es.md#formato-binario-jxq1) lleva la longitud y el hash de la imagen. En papel se admite exclusivamente un fragmento con índice cero. El cuerpo se completa con ceros hasta llenar los bloques.
- Se codifican bloques RS(255,191) en GF(256) con polinomio primitivo 0x11D y raíces α⁰ a α⁶³. Cada uno corrige hasta 32 bytes dañados en posiciones desconocidas, siempre que la geometría se pueda recuperar. Esta capacidad por bloque no equivale a un porcentaje de superficie que se pueda tapar libremente.
- Se intercalan los bloques por columnas. Cada byte ocupa 4 × 2 celdas, bit más significativo primero. La máscara XOR usa xorshift32 con semilla 0x5B2389AD y desplazamientos 13, 17 y 5. Equilibra las zonas claras y oscuras, sin cifrar los datos.
- Cuatro dianas concéntricas fijan la perspectiva. Las demás referencias forman una retícula de paso 56 celdas. Los centros extremos están a 20 celdas del borde exterior contando el margen blanco de ocho. El lector estima una homografía y corrige desplazamientos locales por interpolación. Prueba las cuatro orientaciones y valida CRC32, firma y SHA-256.
- La verificación protege contra errores accidentales. Cualquiera con el símbolo puede recuperar los bytes. No constituye prueba de autoría.

### Pruebas reproducibles

Desde la raíz del proyecto, después de instalar las dependencias, ejecutá `npm test` y `node scripts/paper-scan.js`. Las pruebas incluyen los dos perfiles a plena capacidad, orientación, perspectiva, desenfoque, iluminación variable, mancha y rechazo de páginas en blanco. El segundo comando simula cinco capturas adicionales por perfil sobre las dos imágenes reales. No representa una tasa de éxito en papel.

Para regenerar los archivos, ejecutá `node scripts/symbols.js` y después `python3 scripts/hojas.py` con Pillow y ReportLab instalados. Para el control de extremo a extremo usá `npm run build` y `npm run preview` y en otra terminal `npm run test:e2e`. Con Poppler disponible también verifica los PDF renderizados. Los scripts de prueba no acceden a la cámara física.

**Pendiente de validación física.** Recomendamos medir la tasa de lectura con distintas impresoras y teléfonos, registrando distancia, foco y ancho del símbolo en la fotografía. La primera prueba debería usar las hojas al tamaño indicado y comparar el hash del JXL recibido. No se verificaron pliegues, reflejos, tóner irregular ni curvatura pronunciada del papel.
