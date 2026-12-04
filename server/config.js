import path from 'node:path'
import pino from 'pino'
export const log = pino({
  redact: ['password', 'token', 'authorization', 'cookie', 'apiKey'],
})
export const config = {
  port: Number(process.env.PORT || 4000),
  origin: process.env.APP_ORIGIN || 'http://localhost:5173',
  mongo: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/skilltwin',
  redis: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  secret: process.env.JWT_SECRET,
  production: process.env.NODE_ENV === 'production',
  storage: path.resolve(process.env.LOCAL_STORAGE_DIR || 'storage'),
  driver: process.env.STORAGE_DRIVER || 'local',
  bucket: process.env.S3_BUCKET,
  region: process.env.AWS_REGION || 'us-east-1',
  model: process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
  embed: process.env.EMBEDDING_MODEL || 'gemini-embedding-2',
  index: process.env.VECTOR_INDEX || 'knowledge_vector',
}
export function checkConfig() {
  if (!config.secret || config.secret.length < 32)
    throw Error('Set JWT_SECRET to a random value of at least 32 characters.')
  if (config.driver === 's3' && !config.bucket)
    throw Error('S3_BUCKET is required')
  if (config.production && config.driver !== 's3')
    throw Error('Set STORAGE_DRIVER=s3 in production')
}
