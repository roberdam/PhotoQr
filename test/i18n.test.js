import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { lang, languageFrom, locale, onLanguageChange, setLanguage, t, translateError } from '../src/i18n.js'
import { packetize } from '../src/protocol.js'

test('Spanish is the default, English is opt-in for any view', () => {
  for (const query of ['', '?lang=es', '?lang=', '?lang=fr', '?papel=7', '?tools=1']) {
    assert.equal(languageFrom(query), 'es')
  }
  for (const query of ['?lang=en', '?lang=EN&tools=1', '?papel=14&lang=en']) {
    assert.equal(languageFrom(query), 'en')
  }
})

test('Both installations start in the requested language with a common app ID', async () => {
  const manifest = async path => JSON.parse(await readFile(new URL('../public/'+path, import.meta.url), 'utf8'))
  const es = await manifest('manifest.webmanifest')
  const en = await manifest('manifest-en.webmanifest')
  assert.equal(es.id, en.id)
  for (const [m, code] of [[es, 'es'], [en, 'en']]) {
    assert.equal(m.lang, code)
    assert.equal(languageFrom(new URL(m.start_url, 'https://example.org/photoqr/').search), code)
  }
})

test('Changing language refreshes text, locale and errors without running the operation again', async () => {
  const seen = []
  const unsubscribe = onLanguageChange(() => seen.push(lang()))
  const problem = await packetize(new Uint8Array([1, 2]), 666).catch(error => error)
  assert.equal(translateError(problem), 'Falta la firma JPEG XL.')
  setLanguage('en')
  setLanguage('en')
  setLanguage('xx')
  assert.equal(t('Foto', 'Photo'), 'Photo')
  assert.equal(locale(), 'en-US')
  assert.equal(translateError(problem), 'Missing JPEG XL signature.')
  setLanguage('es')
  unsubscribe()
  assert.equal(locale(), 'es-PY')
  assert.equal(translateError(problem), 'Falta la firma JPEG XL.')
  assert.deepEqual(seen, ['en', 'es'])
})
