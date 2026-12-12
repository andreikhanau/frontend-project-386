// Проверка дрейфа: повторная генерация из TypeSpec не должна менять артефакты.
// Сравнивает содержимое файлов до и после `npm run generate`, поэтому работает
// и в CI, и локально с незакоммиченными, но согласованными изменениями.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const generatedDirs = ['docs/api', 'src/api/generated', 'backend/generated']

async function snapshot() {
  const files = new Map()
  for (const dir of generatedDirs) {
    const entries = await readdir(join(root, dir), { recursive: true, withFileTypes: true }).catch(() => [])
    for (const entry of entries.filter((item) => item.isFile())) {
      const path = join(entry.parentPath, entry.name)
      const hash = createHash('sha256').update(await readFile(path)).digest('hex')
      files.set(relative(root, path), hash)
    }
  }
  return files
}

const before = await snapshot()
const { status } = spawnSync('npm', ['run', 'generate', '--silent'], { cwd: root, stdio: 'inherit' })
if (status !== 0) process.exit(status ?? 1)
const after = await snapshot()

const changed = [...new Set([...before.keys(), ...after.keys()])]
  .filter((path) => before.get(path) !== after.get(path))
  .sort()

if (changed.length > 0) {
  console.error('Сгенерированные артефакты не совпадают с spec/main.tsp. Изменились после npm run generate:')
  for (const path of changed) console.error(`  ${path}`)
  console.error('Закоммитьте обновлённые файлы.')
  process.exit(1)
}

console.log('Сгенерированные артефакты совпадают с контрактом.')
