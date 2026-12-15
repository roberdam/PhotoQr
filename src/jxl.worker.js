// Cargamos las variantes de un solo hilo. No requieren SharedArrayBuffer.
import createEncoder from '@jsquash/jxl/codec/enc/jxl_enc.js'
import createDecoder from '@jsquash/jxl/codec/dec/jxl_dec.js'
import { defaultOptions } from '@jsquash/jxl/meta.js'

let encoder, decoder
self.onmessage = async ({ data: { pixels, bytes, quality, effort = 5 } }) => {
  try {
    if (pixels) {
      encoder ??= await createEncoder()
      const result = encoder.encode(pixels.data, pixels.width, pixels.height,
        { ...defaultOptions, quality, effort })
      if (!result) throw new Error()
      const encoded = result.slice()
      postMessage(encoded, [encoded.buffer])
    } else {
      decoder ??= await createDecoder()
      const result = decoder.decode(bytes.buffer)
      if (!result || !result.width || !result.height) throw new Error()
      postMessage(result, [result.data.buffer])
    }
  } catch {
    postMessage({ error: true })
  }
}
