// Opens every page of the built site in a real browser and fails on a 404,
// a console error or a Worker error. Run `pnpm build` first.
//
// Pages come from the sitemap plus every internal link found on the way.
// External requests are stubbed, so the result doesn't depend on the network.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { stripVTControlCharacters } from 'node:util'
import { chromium } from 'playwright'

// Not a dependency on purpose: Workers Builds would deploy with it too.
const WRANGLER = 'wrangler@4.177.0'

if (!existsSync('.output/server/wrangler.json')) {
  console.error('No build found: run `pnpm build` first.')
  process.exit(1)
}

const port = await new Promise((resolve) => {
  const server = createServer().listen(0, '127.0.0.1', () => {
    const { port } = server.address()
    server.close(() => resolve(port))
  })
})
const base = `http://127.0.0.1:${port}`

// A fresh local database each run, so old content can't hide a problem.
const state = mkdtempSync(join(tmpdir(), 'nook-smoke-'))
const worker = spawn('npx', ['--yes', WRANGLER, 'dev', '--ip', '127.0.0.1', '--port', String(port), '--persist-to', state], {
  detached: true,
  env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
})
let log = ''
for (const stream of [worker.stdout, worker.stderr]) {
  stream.on('data', chunk => (log += stripVTControlCharacters(String(chunk))))
}
let stopped = false
const stopWorker = () => {
  // The whole group: npx starts wrangler, which starts workerd.
  if (!stopped && worker.exitCode === null) process.kill(-worker.pid)
  stopped = true
}
process.on('exit', stopWorker)
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1))

const deadline = Date.now() + 120_000
while (!log.includes('Ready on')) {
  if (worker.exitCode !== null || Date.now() > deadline) {
    console.error(`wrangler did not start:\n${log}`)
    process.exit(1)
  }
  await new Promise(resolve => setTimeout(resolve, 200))
}

const sitemap = await (await fetch(`${base}/sitemap.xml`)).text()
const fromSitemap = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname)
// The main pages are listed too: an empty sitemap must not pass the test.
const queue = new Set(['/', '/blog', '/projects', '/uses', '/hangul', ...fromSitemap])
const failures = []

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const context = await browser.newContext()
await context.route(url => url.origin !== base, route => route.fulfill({ status: 204 }))

// A Set can grow while it is iterated: links found below are visited too.
for (const path of queue) {
  const page = await context.newPage()
  const fail = message => failures.push(`${path}: ${message}`)
  page.on('pageerror', error => fail(`uncaught ${error.message}`))
  page.on('console', message => message.type() === 'error' && fail(`console ${message.text()}`))
  page.on('response', response => response.status() >= 400 && fail(`${response.status()} ${response.url()}`))

  try {
    await page.goto(base + path, { waitUntil: 'networkidle' })
    // Scroll through, so lazy images are requested too.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += window.innerHeight) {
        window.scrollTo(0, y)
        await new Promise(resolve => setTimeout(resolve, 100))
      }
    })
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(500)

    // Physical keys make a word: the page is running, not only drawn.
    if (path === '/hangul') {
      for (const letter of 'GKSRNRDJ') await page.keyboard.press(`Key${letter}`)
      const typed = await page.getAttribute('[data-text]', 'data-text')
      if (typed !== '한국어') fail(`typing gave ${JSON.stringify(typed)}, not 한국어`)
      const read = await page.textContent('[data-word]')
      if (read !== 'hangugeo') fail(`한국어 is read ${JSON.stringify(read)}, not hangugeo`)
    }

    const links = await page.$$eval('a[href]', anchors => anchors.map(a => a.href))
    for (const link of links.map(href => new URL(href))) {
      if (link.origin === base) queue.add(link.pathname)
    }
  }
  catch (error) {
    fail(error.message)
  }
  await page.close()
}

await browser.close()
for (const line of log.split('\n').filter(line => line.includes('[ERROR]'))) failures.push(`worker: ${line.trim()}`)
stopWorker()

console.log(`${queue.size} pages opened:\n  ${[...queue].sort().join('\n  ')}`)
if (failures.length) {
  console.error(`\n${failures.length} failure(s):\n  ${[...new Set(failures)].join('\n  ')}`)
  process.exit(1)
}
console.log('\nNo 404, no console error, no Worker error.')
