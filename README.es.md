# PhotoQr

Que le pasara a tus fotos cuando le caiga el pulso electromagnético para deshabilitar a Skynet?

PhotoQR al rescate, transforma tus fotos en un codigo QR que puedes tener impreso

A diferencia de un codigo QR normal que se transforma en un URL que redirige a un documento, PhotoQR codifica el contenido de la foto dentro del QR, por lo que no necesitaras internet para decodificarla y la foto queda guardada fisicamente en el papel como una foto normal, inclusive a full color!.

La edición portátil permite crear y leer códigos sin conexión con un único archivo, [PhotoQr.html](PhotoQr.html). Para instalar PhotoQr como aplicación web progresiva (PWA), abrí la [versión web](https://roberdam.com/photoqr/) por HTTPS.

Al abrir la PWA se ve una cámara instantánea sobre una mesa. No hace falta permiso de cámara para probar el disparador rojo con la foto de muestra. Para empezar con la versión portátil, abrí [PhotoQr.html](PhotoQr.html) en Chrome de escritorio. Para instalarla en un móvil, serví la carpeta `dist` por HTTPS y agregá la aplicación a la pantalla de inicio. Si ya tenías la versión anterior en caché, cerrá las pestañas de PhotoQr y abrí la app otra vez.

## Idioma

[Abrir en español](https://roberdam.com/photoqr/) · [Open in English](https://roberdam.com/photoqr/?lang=en)

El botón **EN** o **ES** cambia el idioma de la cámara, el revelado y las herramientas sin recargar la página. Se conserva la foto, el carrete y el progreso de lectura de los códigos. El botón indica el idioma al que vas a cambiar.

Al abrir un enlace, `?lang=en` selecciona inglés. Sin ese parámetro, con `?lang=es` o con un idioma desconocido se usa español. También podés combinar parámetros, por ejemplo [herramientas en inglés](https://roberdam.com/photoqr/?tools=1&lang=en) e [impresión de 7 KiB en inglés](https://roberdam.com/photoqr/?papel=7&lang=en). Para compartir el idioma elegido, copiá la URL. Los datos de la foto se quedan en tu dispositivo.

## Del papel a la realidad aumentada

![La cámara lee el código impreso y superpone en el papel la foto a color de una taza amarilla](docs/photoqr-ar.gif)

## Cámara y revelado

1. **Activar cámara** enciende el visor en vivo. El botón de giro solicita la otra cámara. **Cargar foto** reemplaza el visor con una foto de tu dispositivo. La rueda cambia entre natural, cálido y blanco y negro. La cuadrícula es una guía opcional y el altavoz silencia los sonidos mecánicos.
2. Encuadrá dentro del cuadrado. Arriba se ve la resolución del recorte de entrada. Las medidas en milímetros son el ancho y alto del código impreso al 100 % en una láser a 600 ppp. La app no mide objetos de la escena. Las guías, la fecha y el marco quedan fuera del archivo JPEG XL.
3. Elegí 7 KiB, 14 KiB o QR. El disparador rojo convierte **el fotograma visible** en un JPEG XL cuadrado con pérdida. Para que quepa en un solo símbolo, se ajustan calidad y resolución. El visor frontal se refleja también en la captura. El flash es un efecto de pantalla. Se detiene la cámara al terminar la captura, al pasar a Revelado o al ocultar la app.
4. La copia sale con un código verificado a partir de sus píxeles. Tocá el código para ampliarlo. Guardá su PNG, imprimilo en A4 al 100 % sin ajustar o pulsá **Revelar foto**.
5. En **Revelado** se puede escanear otro código con la cámara o cargar una fotografía, el PNG guardado o un JPEG XL de hasta 14 KiB. Para los símbolos más densos suele convenir una foto de frente en alta resolución. Deben verse las cuatro esquinas. El revelado muestra las dimensiones y el tamaño final. La animación se acorta si el dispositivo solicita movimiento reducido.
6. **Guardar foto** descarga una copia PNG de 1.200 × 1.416 px con el borde de papel. **JPEG XL** descarga los bytes exactos que transporta el código. El código contiene únicamente el JPEG XL y sus datos de verificación. Las anotaciones y el número de copia son de la sesión.
7. **Carrete** mantiene las últimas ocho tomas en memoria. Descargá lo que quieras conservar antes de recargar o cerrar. Las dos fotos de demostración y la textura de nogal están incluidas en la app y fueron creadas con ImageGen. Las fotos del usuario nunca se envían a un servidor. Los códigos no están cifrados.

| Formato del visor | Capacidad JPEG XL | Lado con margen |
| --- | ---: | ---: |
| 7 KiB · predeterminado | 7.168 B | 108,37 mm |
| 14 KiB | 14.336 B | 146,30 mm |
| QR estándar V40-L | 2.905 B | 62,65 mm |

Los dos formatos láser usan una matriz propia. Los tres se leen con PhotoQr, que entiende el contenido binario JXQ1. Para una secuencia de varios QR o para conservar un JXL de mayor tamaño usá **Ajustes → Herramientas de QR y secuencias**, donde continúa disponible el conversor descrito más abajo.

## Vista aumentada

En **Revelado → Vista aumentada** apuntá al código impreso y mantené las cuatro esquinas dentro del visor. Con buena luz, acercate hasta que el código ocupe casi todo el ancho. La foto se superpone al papel mientras se detecta el código. Para guardarla en el carrete tocá **Revelar foto**. La X cierra la cámara. En inglés usá **Develop → View in AR**.

Admite una foto por símbolo de 7 o 14 KiB o un QR individual de PhotoQr. El seguimiento depende del enfoque, la resolución y el rendimiento del dispositivo. Para probarlo con video simulado, ejecutá `node scripts/ar-test.js` después de compilar.

## Comprobaciones de la cámara instantánea

Con el build servido en 127.0.0.1:4173, ejecutá `node scripts/instant-test.js` para verificar tomas con un flujo de cámara simulado, los tres perfiles y la lectura en sesiones separadas. `node scripts/studio-test.js` verifica también el flujo sin red, permiso de cámara denegado, importación de archivo, tono monocromático, impresión virtual, carrete, guardado de copia y lectura por video. Se necesita Chrome. Con Poppler instalado se compara además el archivo leído desde la impresión virtual.

La cámara y el papel se simularon en las pruebas. La instalación móvil, la calidad de lectura con impresora y cámara físicas y el rendimiento de los códecs en distintos teléfonos quedan por validar.

## Herramientas de QR y secuencias

El MVP transporta los bytes de una imagen JPEG XL dentro de uno o varios códigos QR. El emisor y el receptor funcionan en el navegador. Todos los códecs, fuentes e íconos están incluidos. La imagen se procesa localmente.

## Impresión láser en un solo símbolo

Los perfiles **Láser · 7 KiB** y **Láser · 14 KiB** guardan una imagen en una matriz monocroma propia. Consultá [las hojas de impresión, el procedimiento y la especificación óptica](PAPEL.es.md). La lectura requiere la versión actualizada de PhotoQr.

### Probar el conversor en un minuto

1. En la cámara, abrí **Ajustes → Herramientas de QR y secuencias**.
2. Pulsá **Probar lectura** con la ilustración de ejemplo. La app genera cada QR, vuelve a leer sus píxeles, reconstruye los bytes y verifica el SHA-256. Descargá el resultado con **Descargar JPEG XL**.
3. En **Generar QR**, elegí **Cargar imagen**. Si ya es un JXL, se conserva byte por byte. Para JPG, PNG o WebP se crea un JXL nuevo con pérdida. La vista previa refleja ese archivo. El botón al lado del nombre permite descargarlo antes de transferirlo.
4. Para un único QR, elegí **Ajustar a 1 QR** con una imagen JPG, PNG o WebP. **Máximo** da más espacio. Para conservar mejor los detalles usá **Equilibrada** y varios QR.
5. Ampliá el QR y reproducí la secuencia en bucle. En el otro dispositivo abrí PhotoQr, pulsá **Escanear** y **Abrir cámara**. Si falta algún número, pausá el emisor y mostrá esa parte. La cámara del sistema por sí sola no sabe ensamblar este formato.
6. También podés descargar el PNG o ZIP y abrirlo con **Escanear → Cargar QR**. Se admiten varios PNG, JPG o WebP y los ZIP sin compresión generados por PhotoQr. Los ZIP largos se descargan en lotes de 250. Pulsá el botón de descarga para cada lote. No mezcles perfiles de una misma imagen durante una lectura.

### Dos pruebas con un solo código

En **Escanear → Cargar QR**, elegí uno de estos PNG. Probamos tanto los PNG exportados como capturas de pantalla de los QR ampliados. El archivo recuperado coincidió byte por byte con el JXL correspondiente.

| Perfil | QR para importar | JXL de referencia | Resolución | Bytes |
| --- | --- | --- | ---: | ---: |
| Móvil | [movil.png](ejemplos/movil.png) | [movil.jxl](ejemplos/movil.jxl) | 76 × 38 | 565 |
| Máximo | [maximo.png](ejemplos/maximo.png) | [maximo.jxl](ejemplos/maximo.jxl) | 249 × 125 | 2.891 |

Estas medidas corresponden a la ilustración incluida. La cantidad de detalle, el ruido y la transparencia cambian el tamaño de archivo. En modo de ajuste se codifica y mide el JXL repetidamente hasta que entre. Un JXL existente no se reduce en este MVP.

## Qué QR conviene

**Para cámara, empezá por Móvil. Para ahorrar símbolos probá Denso. Para incrustar la mayor cantidad de datos en un QR, elegí Máximo y mostralo grande.** Las tres opciones usan QR Model 2 en modo byte. La personalización está en el protocolo binario. Se mantiene alto contraste y un [margen libre de cuatro módulos](https://www.qrcode.com/en/howto/code.html).

| Perfil | Versión y nivel | Módulos por lado | Bytes brutos | Bytes útiles | QR para 50 KiB |
| --- | --- | ---: | ---: | ---: | ---: |
| Móvil | V20-M | 97 | 666 | 618 | 83 |
| Denso | V30-M | 137 | 1.370 | 1.322 | 39 |
| Máximo | V40-L | 177 | 2.953 | 2.905 | 18 |

La [tabla de capacidades por versión](https://www.thonky.com/qr-code-tutorial/character-capacities) da los tamaños binarios brutos. Se restan 48 bytes por símbolo. El número de QR se obtiene dividiendo el tamaño del JXL en bytes por los bytes útiles y redondeando hacia arriba. Si solo hace falta uno, el generador selecciona la menor versión que admite el bloque con el nivel elegido. Las secuencias conservan una versión fija para que no cambie la escala entre fotogramas.

[DENSO WAVE](https://www.qrcode.com/en/about/standards.html) documenta un máximo de 2.953 bytes en binario, corrección aproximada del 15 % de las palabras de código para M y del 7 % para L, y hasta 16 símbolos con Structured Append. La corrección opera dentro de un QR. Perder un QR entero exige volver a leerlo. La numeración propia permite más de 16 códigos y la detección de repeticiones. El modo byte evita el aumento de aproximadamente un tercio de Base64.

Para una primera estimación, [Google ML Kit](https://developers.google.com/ml-kit/vision/barcode-scanning/android#input-image-guidelines) recomienda captar al menos dos píxeles por módulo. Contando los márgenes, eso equivale a unos 210, 290 y 370 píxeles de ancho en la imagen capturada para los perfiles de la tabla. Es una referencia, sin garantía de lectura. El enfoque, los reflejos, el movimiento, la pantalla y el teléfono influyen. Empezá con 1 QR por segundo y reducí la velocidad si se pierden fragmentos. El óptimo real es el perfil con mayor cantidad de bytes únicos verificados por segundo en los dispositivos de destino.

Para 50 KiB y 1 QR por segundo, una vuelta dura 83, 39 o 18 segundos respectivamente. Para muchos cientos de QR la transferencia por cámara resulta lenta. La carga de un ZIP evita ese tiempo de escaneo. Si uno de los QR impresos se pierde, el receptor necesita otra copia de ese QR.

## Formato binario JXQ1

Un segmento en modo byte por símbolo. Los enteros se guardan sin signo en orden de red, con el byte más significativo primero. La [implementación de referencia](src/protocol.js) y las [pruebas del protocolo](test/protocol.test.js) permiten implementar un lector nativo.

| Posición en bytes | Longitud | Contenido |
| --- | ---: | --- |
| 0–3 | 4 | ASCII JXQ1 |
| 4–7 | 4 | Longitud exacta del JXL |
| 8–9 | 2 | Capacidad útil de cada fragmento completo |
| 10–11 | 2 | Índice de fragmento desde cero |
| 12–43 | 32 | SHA-256 binario del JXL completo |
| 44–47 | 4 | CRC-32/ISO-HDLC de los bytes 0–43 concatenados con el contenido desde el byte 48 |
| 48 en adelante | variable | Fragmento de JPEG XL. El último puede ser más corto |

El receptor valida la cabecera y el CRC, calcula el total de partes, rechaza secuencias ajenas e ignora los duplicados idénticos. Al completar todas las partes verifica el SHA-256 y la firma JPEG XL cruda o de contenedor. La vista previa se decodifica por separado. Un archivo que no se pueda previsualizar se puede descargar igualmente. La validación de integridad no garantiza que todo el contenido sea una imagen válida, no acredita su origen y no lo cifra. Cualquiera con la serie puede reconstruir la imagen y los metadatos que ya incluya un JXL original.

Los archivos y el progreso de lectura permanecen en memoria. La caché de la PWA guarda los recursos de la aplicación y el ejemplo. Recargar la página descarta la lectura en curso. El nombre de archivo no viaja en el QR. El nombre al descargar se genera a partir del hash.

## Instalar y publicar

La versión instalable usa siete archivos en total. Incluye la página HTML, un *service worker*, dos manifiestos de idioma y tres íconos.

La versión alojada en roberdam.com carga Google Tag Manager y Google Analytics cuando hay conexión para medir visitas. Las fotos se procesan en tu dispositivo. La edición portátil y la compilación de este repositorio no incluyen esas etiquetas.

El ZIP de la PWA contiene los archivos estáticos de `dist/` en su raíz. Descomprimilo en un servidor HTTPS con MIME `application/wasm` para .wasm y `application/manifest+json` para .webmanifest. Puede alojarse en una subcarpeta. No se necesita backend. Abrí la URL desde el teléfono, esperá el punto verde y usá el menú de instalación del navegador o **Agregar a pantalla de inicio**. La versión HTML portátil es para uso local y no registra un service worker.

La [cámara](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) requiere un contexto seguro y permiso. La excepción de localhost vale para el dispositivo que ejecuta el servidor. En un teléfono, entrar por HTTP a la IP de la computadora no proporciona ese contexto. Para probar en dos dispositivos, el emisor puede usar el HTML local y el teléfono la PWA en HTTPS.

Con Python 3 se puede servir la versión compilada en la máquina local desde la carpeta del proyecto.

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist
```

Abrí [PhotoQr local](http://127.0.0.1:4173/). Si el puerto está ocupado, cambiá 4173 por otro puerto libre.

## Desarrollo y pruebas

Usá Node 22.12 o posterior y npm. Para las pruebas de navegador se requiere Chrome o la variable de entorno `CHROME_PATH` con la ruta a Chromium.

```sh
npm ci
npm test
npm run build
npm run preview
```

Con la vista previa activa en el puerto 4173, ejecutá en una segunda terminal `npm run test:e2e`. Para otro puerto, usá `npm run test:e2e -- http://127.0.0.1:4174/`. La prueba vuelve a generar los ejemplos y comprueba el HTML portátil. Usá `npm run dev` para desarrollo, sin caché de producción.

- El códec [jSquash JPEG XL](https://github.com/jamsinclair/jSquash/tree/main/packages/jxl) corre en un Web Worker. [qrcode](https://github.com/soldair/node-qrcode#binary-data) dibuja los símbolos. [ZXing WebAssembly](https://github.com/Sec-ant/zxing-wasm) lee los bytes sin convertirlos en texto. El build incluye los binarios WASM. Véanse las [licencias](public/NOTICE.txt).
- Los 32 casos de Node comprueban el protocolo y la lectura de QR reales en tres perfiles. Incluyen datos corruptos, partes desordenadas y duplicadas, perspectiva sintética y contraste reducido.
- La prueba de navegador usa un flujo de video simulado con siete QR generados desde un JXL real de 4.212 bytes. También comprueba descargas, ZIP, lectura de capturas ampliadas, diseño de 320 a 1.366 píxeles, recarga sin red y coincidencia exacta de bytes. Se verificaron los dos JXL de ejemplo con el decodificador independiente djxl.
- Falta probar el rendimiento con cámaras de teléfonos físicos y la instalación en Safari y Android. La simulación no modela enfoque, parpadeo de la pantalla ni reflejos. El MVP admite JXL de hasta 8 MiB y conversión de imágenes fijas de hasta 32 MiB y 50 megapíxeles. La conversión usa un fotograma de 8 bits con límite de lado mayor de 320, 640 o 1.280 píxeles según la opción. No conserva metadatos ni animaciones de JPG, PNG o WebP.
