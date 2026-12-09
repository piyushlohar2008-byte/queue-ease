import { spawnSync } from 'node:child_process'
import process from 'node:process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const configPath = resolve('capacitor.config.json')
const original = readFileSync(configPath, 'utf8')

try {
  const config = JSON.parse(original)
  config.server = { ...config.server, androidScheme: 'http' }
  writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`)

  const capacitorCli = resolve('node_modules/@capacitor/cli/bin/capacitor')
  const result = spawnSync(process.execPath, [capacitorCli, 'sync', 'android'], { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exitCode = result.status ?? 1
} finally {
  writeFileSync(configPath, original)
}
