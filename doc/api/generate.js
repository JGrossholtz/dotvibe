import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const target = 'doc/api/plugins.md'
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const body = execFileSync('npm', [
  'exec', '--yes', '--ignore-scripts', '--package=jsdoc-to-markdown@9.1.3', '--',
  'jsdoc2md', '--no-cache', '--EOL', 'posix', '--template', 'doc/api/plugins.hbs',
  '--files', 'doc/api/plugins.js'
], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
const label = body.includes('**Since** Unreleased') ? 'Unreleased' : version
const markdown = '# dotvibe plugin API · ' + label + '\n\n' + body.trimEnd() + '\n'

if (process.argv.includes('--check')) {
  if (!existsSync(target) || readFileSync(target, 'utf8') !== markdown) {
    console.error(target + ' is out of date. Run npm run docs:plugins.')
    process.exitCode = 1
  }
} else {
  writeFileSync(target, markdown)
  console.log('Generated ' + target)
}
