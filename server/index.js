import http from 'node:http'
import mongoose from 'mongoose'
import { Server } from 'socket.io'
import { config, checkConfig, log } from './config.js'
import { makeApp } from './app.js'
import { authenticate, canEdit } from './middleware.js'
import { redis, closeQueue } from './services/queue.js'
import { KnowledgeSource } from './models/index.js'
checkConfig()
await mongoose.connect(config.mongo, { serverSelectionTimeoutMS: 10000 })
const server = http.createServer(makeApp()),
  io = new Server(server, {
    allowRequest: (req, cb) =>
      cb(null, !req.headers.origin || req.headers.origin === config.origin),
  })
io.use(async (socket, next) => {
  try {
    socket.data.user = await authenticate(socket.request.headers.cookie)
    next()
  } catch {
    next(Error('Authentication required'))
  }
})
io.on('connection', (socket) => {
  socket.join(String(socket.data.user.org))
})
const sub = redis(true)
sub.on('error', () => {})
sub
  .subscribe('skilltwin-status')
  .catch(() => log.warn('Status subscriber unavailable'))
sub.on('message', async (_, raw) => {
  try {
    const { org, source } = JSON.parse(raw),
      s = await KnowledgeSource.findOne({ org, _id: source })
    if (!s) return
    for (const socket of await io.in(org).fetchSockets()) {
      const u = await authenticate(socket.request.headers.cookie).catch(
        () => null,
      )
      if (u && canEdit(u, s)) socket.emit('source:status', { source })
    }
  } catch {
    log.warn('Could not deliver status event')
  }
})
server.listen(config.port, process.env.BIND_HOST || '0.0.0.0', () =>
  log.info({ port: config.port }, 'SkillTwin listening'),
)
async function close() {
  await io.close()
  server.close()
  sub.disconnect()
  await closeQueue()
  await mongoose.disconnect()
}
process.once('SIGTERM', close)
process.once('SIGINT', close)
