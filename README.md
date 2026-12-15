# PhotoQr

**What will happen to your photos when the electromagnetic pulse hits to take down Skynet?**

PhotoQR to the rescue! Turn your photos into QR codes you can print.

A typical QR code takes you to a URL that points to a document. PhotoQR encodes the photo itself inside the code. You don’t need the internet to decode it. Your photo lives on paper, just like a regular photograph. And yes, it’s in full color!

Download [PhotoQr.html](PhotoQr.html) to create and decode photo codes offline in a desktop browser. This portable edition is a single, self-contained file. To install PhotoQr as a Progressive Web App (PWA), open the [web edition](https://roberdam.com/photoqr/?lang=en) over HTTPS.

[Open PhotoQr in English](https://roberdam.com/photoqr/?lang=en) · [Abrir en español](https://roberdam.com/photoqr/) · [Documentación en español](README.es.md)

<p align="center">
  <img src="output/vistas/camara-movil-en.png" width="42%" alt="PhotoQr camera with a square viewfinder, format selector and red shutter button">
  <img src="output/vistas/revelado-movil-en.png" width="42%" alt="Developed sunset photo and controls for saving the JPEG XL or viewing a code in AR">
</p>

## Use VR to view the decoded photo

![The camera scans a printed code and overlays a full-color photo of a yellow mug on the paper](docs/photoqr-ar.gif)

## Try it without a printer

1. Open [PhotoQr](https://roberdam.com/photoqr/?lang=en). Press the red shutter to use the sample photo, or choose **Load photo** to pick your own.
2. Choose **Save code** to download a PNG. This is the file that carries the image.
3. Open **Develop → Load code** and select the PNG. Save the framed print with **Save photo**, or choose **JPEG XL** for the exact bytes stored in the code.

To try a ready-made example, download the [7 KiB sunset code](output/laser/Atardecer-7KiB.png) and start at step 3.

## How a photo fits on paper

The camera crops the square in the viewfinder. A JPEG XL encoder running in the browser adjusts quality and, if needed, resolution until the picture fits. This compression is lossy. Decoding restores the compressed JPEG XL exactly, including its colors.

A standard QR code has limited space. For larger pictures, PhotoQr uses a custom black-and-white matrix with four circular corner markers. All three formats carry binary image data and use the PhotoQr reader. A phone’s built-in QR scanner won’t develop the photo.

| Camera format | JPEG XL capacity | Printed side at 600 dpi |
| --- | ---: | ---: |
| Standard QR | 2,905 bytes | 62.65 mm |
| Laser 7 KiB | 7,168 bytes | 108.37 mm |
| Laser 14 KiB | 14,336 bytes | 146.30 mm |

The reader locates the code, corrects for perspective and recovers the data using error correction. It checks the CRC of each part and the SHA-256 digest of the complete file before showing the photo. **Settings → QR and sequence tools** can also split a larger JPEG XL across several QR codes.

## Print and view in augmented reality

Print the [7 KiB sample](output/pdf/Sunset-7KiB.pdf) or the [14 KiB sample](output/pdf/Sunset-original.pdf) on white A4 paper at 100% scale. Turn off page fitting and toner saving. The reference line should measure 50 mm.

Choose **Develop → View in AR** and point the camera at the print. Keep all four corners visible and move closer until the code fills most of the frame. The photo appears over the paper and follows it as you move. Tracking depends on focus, lighting and camera resolution. If the live view struggles, take a sharp photo of the print and open it with **Load code**.

## Offline use and privacy

- **Portable file** — Download [PhotoQr.html](PhotoQr.html) using GitHub’s **Download raw file** button and open it in a desktop browser. It includes the codecs, scripts, styles, fonts and sample images.
- **Installed app** — Open the HTTPS version, wait for the offline-ready message in Settings, then use your browser’s install or home-screen option. The installable build uses seven files — the HTML page, a service worker, two language manifests and three icons. The portable file does not register a service worker. Camera access requires permission.
- **Analytics** — The version hosted on roberdam.com loads Google Tag Manager and Google Analytics when online to measure visits. The portable file and the build from this repository do not include those tags.
- **Privacy** — Image processing stays on your device. Anyone with the printed code can recover the picture. The code is not encrypted. Save your photos before closing or reloading the page because the camera roll lives in memory.

## Build and test

Use Node.js 22.12 or newer and npm. Run the following commands from the repository root.

```sh
npm ci
npm test
npm run build
npm run preview
```

The build produces the portable `PhotoQr.html` and an installable site in `dist/`. Serve the entire directory over HTTPS. With the preview running on port 4173, run `npm run test:e2e` in another terminal. Run `node scripts/ar-test.js` for a simulated camera test of the portable file. Browser tests need Chrome or a Chromium path in `CHROME_PATH`.

See the [print format notes](PAPEL.md) and [third-party credits and licenses](public/NOTICE.txt).
