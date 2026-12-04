import mongoose from 'mongoose'
import { Worker } from 'bullmq'
import { checkConfig, config, log } from './config.js'
import { queueName, redis } from './services/queue.js'
import { processSource } from './services/process-source.js'
import { removeSource } from './services/deletion.js'
import { Organization, KnowledgeSource } from './models/index.js'
checkConfig()
await mongoose.connect(config.mongo)
const connection = redis(true),
  publisher = redis(true)
const worker = new Worker(
  queueName,
  (job) =>
    processSource(job, (org, source) =>
      publisher.publish('skilltwin-status', JSON.stringify({ org, source })),
    ),
  { connection, concurrency: 2 },
)
worker.on('failed', (job) =>
  log.warn({ job: job.id }, 'Processing attempt failed'),
)
let sweeping = false
async function retention() {
  if (sweeping) return
  sweeping = true
  try {
    for await (const org of Organization.find({
      retentionDays: { $gt: 0 },
    }).cursor()) {
      const cutoff = new Date(Date.now() - org.retentionDays * 86400000)
      for await (const s of KnowledgeSource.find({
        org: org.id,
        createdAt: { $lt: cutoff },
        status: { $nin: ['queued', 'processing'] },
      }).cursor())
        await removeSource(s)
    }
  } catch {
    log.error('Retention sweep failed')
  } finally {
    sweeping = false
  }
}
const timer = setInterval(retention, 3600000)
retention()
async function close() {
  clearInterval(timer)
  await worker.close()
  connection.disconnect()
  publisher.disconnect()
  await mongoose.disconnect()
}
process.once('SIGTERM', close)
process.once('SIGINT', close)
