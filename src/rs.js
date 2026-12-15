import { uiError } from './i18n.js'
// RS(255,191) sobre GF(256), α = 2, polinomio primitivo 0x11d.
// Cada bloque protege 191 bytes con 64 de paridad. Corrige hasta 32 bytes.
const N = 255, K = 191, R = N - K
const exp = new Uint8Array(2 * N)
const log = new Uint8Array(256)
for (let i = 0, x = 1; i < N; i++) {
  exp[i] = exp[i + N] = x
  log[x] = i
  x <<= 1
  if (x & 256) x ^= 0x11d
}

function mul(a, b) {
  return a && b ? exp[log[a] + log[b]] : 0
}
function div(a, b) {
  if (!b) throw invalid()
  return a ? exp[log[a] + N - log[b]] : 0
}
function invalid() {
  return uiError('No se pudo corregir el bloque. Probá con una captura más nítida.', 'Could not correct the block. Try a sharper photo.')
}

// Producto de (x + α^i), i = 0…63, en orden de mayor a menor grado.
const generator = new Uint8Array(R + 1)
generator[0] = 1
for (let i = 0; i < R; i++) {
  for (let j = i + 1; j > 0; j--) generator[j] ^= mul(exp[i], generator[j - 1])
}

export function rsEncode(data) {
  if (!(data instanceof Uint8Array) || data.length !== K) {
    throw uiError('Se requieren 191 bytes de datos para codificar el bloque.', 'Encoding a block requires 191 bytes of data.')
  }
  const block = new Uint8Array(N)
  block.set(data)
  // División larga de x^64 · datos por el generador. Al final se restaura el prefijo.
  for (let i = 0; i < K; i++) {
    const lead = block[i]
    if (!lead) continue
    for (let j = 1; j <= R; j++) block[i + j] ^= mul(lead, generator[j])
  }
  block.set(data)
  return block
}

function syndromes(block) {
  const s = new Uint8Array(R)
  for (let i = 0; i < R; i++) {
    let y = 0
    for (let j = 0; j < N; j++) y = mul(y, exp[i]) ^ block[j]
    s[i] = y
  }
  return s
}

// Berlekamp–Massey. Los índices del localizador Λ y del evaluador Ω indican
// el grado, a diferencia de los bytes del bloque que empiezan en x^254.
function locator(s) {
  let degree = 0, shift = 1, lastDelta = 1
  const lambda = new Uint8Array(R + 1)
  lambda[0] = 1
  let previous = lambda.slice()
  for (let n = 0; n < R; n++) {
    let delta = s[n]
    for (let j = 1; j <= degree; j++) delta ^= mul(lambda[j], s[n - j])
    if (delta) {
      const grows = 2 * degree <= n
      const old = grows && lambda.slice()
      const factor = div(delta, lastDelta)
      for (let i = shift; i <= R; i++) lambda[i] ^= mul(factor, previous[i - shift])
      if (grows) {
        degree = n + 1 - degree
        if (degree > R / 2) throw invalid()
        previous = old
        lastDelta = delta
        shift = 0
      }
    }
    shift++
  }
  return lambda.subarray(0, degree + 1)
}

function evaluate(poly, z) {
  let y = 0
  for (let j = poly.length - 1; j >= 0; j--) y = mul(y, z) ^ poly[j]
  return y
}

export function rsDecode(block) {
  if (!(block instanceof Uint8Array) || block.length !== N) {
    throw uiError('Se requieren 255 bytes para decodificar el bloque.', 'Decoding a block requires 255 bytes.')
  }
  const s = syndromes(block)
  const clean = new Uint8Array(block)
  let corrected = 0
  if (s.some(Boolean)) {
    const lambda = locator(s)
    const degree = lambda.length - 1
    // Ω = Λ·S mod x^64 tiene grado menor que el número de errores.
    const omega = new Uint8Array(degree)
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j <= i; j++) omega[i] ^= mul(lambda[j], s[i - j])
    }
    // Chien. El byte en la posición i tiene como raíz inversa z = α^(i+1).
    for (let i = 0; i < N; i++) {
      const z = exp[i + 1]
      if (evaluate(lambda, z) !== 0) continue
      // Forney para raíz inicial α^0. En z·Λ'(z) solo quedan términos impares.
      let denominator = 0
      for (let j = 1; j <= degree; j += 2) {
        denominator ^= mul(lambda[j], exp[(j * (i + 1)) % N])
      }
      clean[i] ^= div(evaluate(omega, z), denominator)
      corrected++
    }
    if (corrected !== degree || syndromes(clean).some(Boolean)) throw invalid()
  }
  return { data: clean.subarray(0, K), corrected }
}
