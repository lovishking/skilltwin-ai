import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import mongoose from 'mongoose'
import { MongoMemoryReplSet } from 'mongodb-memory-server'
import { chromium } from 'playwright-core'
import { once } from 'node:events'
const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
let server, browser
try {
  process.env.MONGODB_URI = db.getUri('browser_test')
  process.env.JWT_SECRET = randomBytes(40).toString('hex')
  process.env.NODE_ENV = 'test'
  await mongoose.connect(process.env.MONGODB_URI)
  const { seedDemo } = await import('../server/services/demo-data.js')
  await seedDemo('Browser-check-pass-2026')
  const { makeApp } = await import('../server/app.js'),
    { config } = await import('../server/config.js')
  server = makeApp().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  config.origin = origin
  const candidates = [
    process.env.BROWSER_EXECUTABLE,
    process.env.PROGRAMFILES &&
      path.join(
        process.env.PROGRAMFILES,
        'Google/Chrome/Application/chrome.exe',
      ),
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
    chromium.executablePath(),
  ].filter(Boolean)
  let executablePath
  for (const candidate of candidates) {
    if (
      await fs
        .stat(candidate)
        .then((s) => s.isFile())
        .catch(() => false)
    ) {
      executablePath = candidate
      break
    }
  }
  browser = await chromium.launch({ executablePath, headless: true })
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(12000)
  await page.goto(origin)
  await page
    .getByRole('heading', { name: 'Keep the expertise. Grow the team.' })
    .waitFor()
  await page.getByRole('link', { name: 'Sign in', exact: true }).click()
  await page.getByLabel('Work email').fill('maya@skilltwin.example')
  await page
    .getByLabel('Password', { exact: true })
    .fill('Browser-check-pass-2026')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByRole('heading', { name: 'Workspace overview' }).waitFor()
  await page.getByRole('heading', { name: 'Recent contributions' }).waitFor()
  const visit = async (url, heading) => {
    await page.goto(origin + '/app/' + url)
    await page
      .getByRole('heading', { name: heading, exact: true })
      .first()
      .waitFor()
  }
  await visit('employees', 'Employee management')
  await page.getByText('alex@skilltwin.example', { exact: false }).waitFor()
  await visit('library', 'Knowledge library')
  await page.getByText('Quarterly access review guide', { exact: true }).click()
  await page.getByRole('heading', { name: 'Extracted evidence' }).waitFor()
  await visit('twins', 'Digital twin directory')
  await page.getByRole('heading', { name: 'Alex Morgan' }).click()
  await page.getByRole('link', { name: 'Ask this twin' }).click()
  await page.getByRole('heading', { name: 'Ask this twin' }).waitFor()
  await visit('graph', 'Knowledge graph')
  await page.locator('.react-flow__node').first().waitFor()
  await visit('workflows/new', 'Create workflow')
  await page.getByLabel('Workflow title').fill('Browser review procedure')
  await page.getByLabel('Action title').fill('Inspect inputs')
  await page
    .getByLabel('Instruction', { exact: true })
    .fill('Open the source record and inspect inputs.')
  await page.getByLabel('Expected result').fill('The inputs are visible.')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page
    .getByRole('heading', { name: 'Browser review procedure' })
    .waitFor()
  await page.getByRole('button', { name: 'Approve and publish' }).click()
  await page.getByRole('link', { name: 'Practice workflow' }).click()
  await page.getByRole('button', { name: 'Start assessment' }).click()
  await page.getByRole('button', { name: 'Inspect inputs' }).click()
  await page
    .getByRole('heading', { name: 'Certificate of completion' })
    .waitFor()
  await visit('progress', 'Learning progress')
  await page.getByText('100% best score').waitFor()
  for (const [url, title] of [
    ['analytics', 'Workspace analytics'],
    ['upload', 'Add knowledge'],
    ['studio', 'Recording studio'],
    ['notifications', 'Notifications'],
    ['settings', 'Profile & settings'],
  ])
    await visit(url, title)
  await page.getByRole('button', { name: 'Use dark theme' }).click()
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Toggle navigation' }).click()
  await page.getByRole('link', { name: 'Overview', exact: true }).click()
  await page.getByRole('heading', { name: 'Workspace overview' }).waitFor()
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  )
  assert.deepEqual(errors, [])
  console.log(
    'Browser checks passed: landing, login, dashboard, directory, evidence, chat selection, graph, workflow creation and publication, assessment, progress, settings, recording controls and mobile navigation.',
  )
} finally {
  await browser?.close()
  if (server) await new Promise((r) => server.close(r))
  await mongoose.disconnect()
  await db.stop()
}
