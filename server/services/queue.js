import { Queue } from 'bullmq'
import Redis from 'ioredis'
import { config, log } from '../config.js'
export const queueName = 'skilltwin-ingest'
export function redis(worker = false) {
  const client = new Redis(config.redis, {
    maxRetriesPerRequest: worker ? null : 1,
    enableOfflineQueue: worker,
    connectTimeout: 4000,
    ...(!worker ? { lazyConnect: true, retryStrategy: () => null } : {}),
  })
  client.on('error', () => {})
  return client
}
let producer, connection
async function openProducer() {
  connection = redis()
  await connection.connect()
  const q = new Queue(queueName, {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: true,
      removeOnFail: true,
    },
  })
  q.on('error', () => log.warn('Queue connection unavailable'))
  return q
}
export async function enqueue(source) {
  if (!producer || connection?.status === 'end') producer = openProducer()
  try {
    const queue = await producer
    await queue.add(
      'extract',
      {
        org: String(source.org),
        source: source.id,
        revision: source.ingestRevision || 1,
      },
      { jobId: source.id + '-' + (source.ingestRevision || 1) },
    )
  } catch (e) {
    producer = undefined
    throw e
  }
}
export async function closeQueue() {
  if (producer) await (await producer).close()
  connection?.disconnect()
}
