import { randomBytes } from 'node:crypto'
import { MongoMemoryReplSet } from 'mongodb-memory-server'
import mongoose from 'mongoose'
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import { once } from 'node:events'
const password = process.env.DEMO_PASSWORD || 'Northstar-Demo-2026'
const port = process.env.PORT || 4173
await fs.access('client/dist/index.html').catch(() => {
  throw Error('Run npm run build before starting the demo')
})
const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
try {
  process.env.MONGODB_URI = db.getUri('skilltwin_demo')
  process.env.JWT_SECRET = randomBytes(48).toString('hex')
  process.env.NODE_ENV = 'development'
  const { seedDemo } = await import('../server/services/demo-data.js')
  await mongoose.connect(process.env.MONGODB_URI)
  await seedDemo(password)
  await mongoose.disconnect()
  const child = spawn(process.execPath, ['server/index.js'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: String(port),
      BIND_HOST: '127.0.0.1',
      APP_ORIGIN: 'http://localhost:' + port,
    },
  })
  console.log(
    'Demo workspace: http://localhost:' +
      port +
      '/login\nAdmin: maya@skilltwin.example\nContributor: alex@skilltwin.example\nLearner: sam@skilltwin.example\nPassword: ' +
      (process.env.DEMO_PASSWORD ? 'use your DEMO_PASSWORD' : password),
  )
  const stop = () => child.kill()
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  await once(child, 'exit')
} finally {
  await mongoose.disconnect()
  await db.stop()
}
