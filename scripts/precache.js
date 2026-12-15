import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const paths = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter(file => file.isFile() && file.name !== 'sw.js')
  .map(file => file.parentPath.slice(4) + '/' + file.name).sort()
const source = await readFile('src/sw.js','utf8')
const hash = createHash('sha256').update(source)
for (const path of paths) hash.update(path).update(await readFile('dist' + path))
await writeFile('dist/sw.js', source.replace('__REV__', hash.digest('hex').slice(0,16))
  .replace('__FILES__', JSON.stringify(paths.map(path => '.' + path))))
