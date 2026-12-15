import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { readJson, updateJson } from '../src/main/jsonFile.ts'

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'plexo-json-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return { dir, file: join(dir, 'settings.json') }
}

test('a stale process temp file is never truncated', async (t) => {
  const { file } = await fixture(t)
  const stale = file + '.' + process.pid + '.tmp'
  await writeFile(stale, 'old')
  await updateJson(file, () => ({ ok: true }))
  assert.equal(await readFile(stale, 'utf8'), 'old')
  assert.deepEqual(await readJson(file), { ok: true })
})

test('a failed rename removes only the temporary file', async (t) => {
  const { dir, file } = await fixture(t)
  await assert.rejects(
    updateJson(file, () => {
      mkdirSync(file)
      return { ok: true }
    })
  )
  assert.deepEqual(await readdir(dir), ['settings.json'])
})

test('queued changes survive a serialization failure', async (t) => {
  const { file } = await fixture(t)
  const first = updateJson(file, () => 1)
  const bad = assert.rejects(updateJson(file, () => 2n))
  const third = updateJson(file, (n) => n + 2)
  assert.equal(await readJson(file), 3)
  await Promise.all([first, bad, third])
})
