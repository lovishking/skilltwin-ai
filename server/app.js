import express from 'express'
import helmet from 'helmet'
import compression from 'compression'
import { rateLimit } from 'express-rate-limit'
import path from 'node:path'
import mongoose from 'mongoose'
import authRoutes from './routes/auth.js'
import workspace from './routes/workspace.js'
import knowledge from './routes/knowledge.js'
import workflows from './routes/workflows.js'
import chat from './routes/chat.js'
import training from './routes/training.js'
import { auth, errors, fail } from './middleware.js'
import { analytics } from './services/analytics.js'
import { config, log } from './config.js'
import { randomUUID } from 'node:crypto'
export function makeApp() {
  const app = express()
  app.use('/api', (req, res, next) => {
    const requestId = randomUUID(),
      start = Date.now()
    res.set('X-Request-Id', requestId)
    res.on('finish', () =>
      log.info(
        {
          requestId,
          method: req.method,
          status: res.statusCode,
          ms: Date.now() - start,
        },
        'HTTP request',
      ),
    )
    next()
  })
  app.disable('x-powered-by')
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'img-src': ["'self'", 'data:', 'blob:', 'https://*.amazonaws.com'],
          'media-src': ["'self'", 'blob:', 'https://*.amazonaws.com'],
          'style-src': ["'self'", "'unsafe-inline'"],
          'upgrade-insecure-requests': config.production ? [] : null,
        },
      },
    }),
    compression(),
    express.json({ limit: '200kb' }),
  )
  app.get('/api/health', (req, res) =>
    res
      .status(mongoose.connection.readyState === 1 ? 200 : 503)
      .json({
        database:
          mongoose.connection.readyState === 1 ? 'connected' : 'offline',
      }),
  )
  app.use(
    '/api',
    (req, res, next) => {
      res.set('Cache-Control', 'no-store')
      if (
        !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
        req.headers.origin &&
        req.headers.origin !== config.origin
      )
        fail(403, 'Origin not allowed')
      next()
    },
    rateLimit({
      windowMs: 60000,
      limit: 220,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: 'Too many requests' },
    }),
  )
  app.use('/api/auth', authRoutes)
  app.use('/api', auth, workspace, knowledge, workflows, training, chat)
  app.get('/api/analytics', async (req, res) =>
    res.json(await analytics(req.user)),
  )
  app.use('/api', (req, res) =>
    res.status(404).json({ error: 'Endpoint not found' }),
  )
  const dist = path.resolve('client/dist')
  app.use(express.static(dist))
  app.get('/{*path}', (req, res) => res.sendFile(path.join(dist, 'index.html')))
  app.use(errors)
  return app
}
