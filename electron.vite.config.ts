import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as {version:string}
const sha = (process.env.GITHUB_SHA ?? execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'})).trim().toLowerCase()
if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('DCH build requires a full Git commit SHA')
const build = {version,sha,builtAt:new Date().toISOString()}

export default defineConfig({
  main: { plugins: [externalizeDepsPlugin()], define: { __DCH_MAIN_BUILD__: JSON.stringify(build) } },
  preload: { plugins: [externalizeDepsPlugin()] },
  renderer: { define: { __DCH_BUILD__: JSON.stringify(build) } }
})
