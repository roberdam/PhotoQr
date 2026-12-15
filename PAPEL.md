# Print a JPEG XL photo as a single laser code

[Español](PAPEL.es.md) · [Back to the README](README.md)

**Choose the 14 KiB sheet to recover the exact sample file. Choose the 7 KiB sheet to try the smaller, recompressed version.** Each sheet contains one black-and-white code that stores the full-color image itself. You can recover it offline with [PhotoQr](https://roberdam.com/photoqr/?lang=en). Ordinary QR readers cannot decode this experimental format.

| Printable sheet | JPEG XL capacity | Encoded sample | Resolution | Printed side including margin |
| --- | ---: | ---: | ---: | ---: |
| [7 KiB laser](output/pdf/Sunset-7KiB.pdf) | 7,168 bytes | [6,937 bytes](output/laser/Atardecer-7KiB.jxl) | 640 × 320 px | 108.37 mm |
| [14 KiB laser](output/pdf/Sunset-original.pdf) | 14,336 bytes | [13,951 bytes](output/laser/Atardecer-original.jxl) | 640 × 320 px | 146.30 mm |

Both samples have the same framing and pixel dimensions. Lossy recompression softens fine details in the smaller version. The larger version preserves every byte of the JPEG XL file originally created with the Balanced setting. PhotoQr checks the recovered file against its SHA-256 digest. There is no general way to fit an arbitrary 13,951-byte file into 7,168 bytes without losing information.

## Try it

Open **Settings → QR and sequence tools** for the steps below. You can also read either sample from the instant camera using **Develop → Load code**.

1. **Try a digital scan first.** Download the [7 KiB PNG](output/laser/Atardecer-7KiB.png) or [14 KiB PNG](output/laser/Atardecer-original.png). Choose **Scan → Load QR**, select the PNG and download the verified `.jxl` file.
2. **Make your own code.** Under **Code type**, select **Laser · 7 KiB** or **Laser · 14 KiB**. For JPG, PNG and WebP images, PhotoQr automatically fits the image into one symbol. It starts with up to 640 pixels on the longest side, measures the encoded size, and adjusts quality and then resolution as needed.
3. **Keep an existing JPEG XL intact.** PhotoQr preserves the original bytes. If a file exceeds 7 KiB but fits in 14 KiB, the app switches to the larger format and tells you. For files over 14 KiB, use a QR sequence or prepare a smaller image. PhotoQr never truncates a file.
4. **Print at actual size.** Use **Print** or one of the sample PDFs. Choose a laser printer at 600 dpi or higher, matte white A4 paper, portrait orientation, solid black and 100% scale. Turn off page fitting, browser headers and footers, and toner saving. Check that the reference line measures 50 mm and keep the entire white margin. Use the PNG for digital scans and the PDF for precise print dimensions.
5. **Read the print.** Lay the sheet flat in even light without glare. Take a sharp photo straight on. Fill the frame with the code while keeping all four circular markers visible. Choose **Scan → Load QR** and select the original-resolution photo. You can also try **Open camera**. If the video lacks detail, move closer without clipping the corners or take a still photo. The reader accepts images and video. Print a PDF or render it as an image before scanning.
6. **Go offline.** Open the app over HTTPS and wait for the offline-ready message in Settings before disconnecting. If you run the preview server on your computer, try the local [7 KiB](http://127.0.0.1:4173/?papel=7&lang=en) and [14 KiB](http://127.0.0.1:4173/?papel=14&lang=en) links. If an older version remains cached, save your photos, close all PhotoQr tabs and reopen the app.

## Design and dimensions

A [standard Model 2 QR code](https://www.qrcode.com/en/about/standards.html) holds up to 2,953 binary bytes. Storing 7,168 bytes requires at least 57,344 binary cells, or a square at least 240 cells wide, before adding identification and error protection. PhotoQr uses a larger matrix with synchronization marks, geometric calibration and error correction. The reader supports two fixed sizes.

| Parameter | 7 KiB laser | 14 KiB laser |
| --- | ---: | ---: |
| Cells per side excluding margin | 304 | 416 |
| Cells per side including margin | 320 | 432 |
| Reed–Solomon blocks | 38 | 76 |
| Bytes before adding parity | 7,258 | 14,516 |
| JXQ1 header | 48 B | 48 B |
| Padding at full capacity | 42 B | 132 B |
| Parity bytes | 2,432 | 4,864 |
| Encoded bits | 77,520 | 155,040 |
| Pixels at 600 dpi | 2,560 × 2,560 | 3,456 × 3,456 |
| Target code width in a photo at 4 pixels per cell | 1,280 px | 1,728 px |

[DENSO WAVE’s QR printing guide](https://www.qrcode.com/en/howto/cell.html) recommends at least four printer dots per cell. PhotoQr uses eight dots at 600 dpi, equivalent to 0.3387 mm per cell or sixteen dots at 1,200 dpi for the same physical size. Six dots at 600 dpi would reduce the printed sides to 81.28 and 109.73 mm, leaving less room for printing and capture errors. The chosen density is a conservative starting point that still needs testing on physical devices.

A [study of QR readers](https://www.mdpi.com/1424-8220/22/19/7230) found a practical threshold of 3 to 3.5 pixels per module. PhotoQr targets four pixels per cell. What matters is how many pixels the code occupies in the photo. A video frame with 1,080 pixels on its shorter side falls below the target for both formats. To test print quality independently of the camera, try a flatbed scanner at 300 or 600 dpi.

## Encoding and recovery

- The [JXQ1 header](src/protocol.js) carries the image length and hash. A printed symbol holds one fragment with index zero. Zero padding fills the remaining block space.
- The encoder uses RS(255,191) blocks over GF(256), with primitive polynomial 0x11D and roots α⁰ through α⁶³. Each block can correct up to 32 damaged bytes at unknown positions if the reader recovers the geometry. This limit applies per block and does not guarantee that any particular fraction of the printed area can be covered.
- The encoder interleaves blocks by column. Each byte occupies 4 × 2 cells, most significant bit first. An XOR mask uses xorshift32 with seed 0x5B2389AD and shifts of 13, 17 and 5. It balances light and dark areas without encrypting the data.
- Four concentric targets establish perspective. Other markers form a grid spaced 56 cells apart. The outer target centers sit 20 cells from the outer edge, including the eight-cell white margin. The reader estimates a projective transform, interpolates local corrections, tries all four rotations and validates the CRC-32, JPEG XL signature and SHA-256 digest.
- These checks detect accidental corruption. Anyone with the code can recover the bytes. The checks do not establish authorship.

## Reproduce the tests

After installing dependencies, run `npm test` and `node scripts/paper-scan.js` from the repository root. Tests cover both formats at full capacity, rotation, perspective, blur, uneven lighting, a simulated stain and rejection of blank pages. The second command simulates five additional captures per format using the sample images. These simulations do not measure success rates on paper.

To regenerate the samples, run `node scripts/symbols.js` followed by `python3 scripts/hojas.py` with Pillow and ReportLab installed. For end-to-end testing, run `npm run build`, start `npm run preview` and run `npm run test:e2e` in another terminal. With Poppler installed, the tests also check rendered PDFs. The scripts use simulated cameras.

**Physical validation is still pending.** Start with the sheets at their specified size and compare the recovered JPEG XL hash against the reference file. When comparing printers and phones, record distance, focus, code width in the photo and the proportion of successful scans. Folds, glare, uneven toner and pronounced paper curvature remain untested.
