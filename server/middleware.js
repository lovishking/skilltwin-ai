import jwt from 'jsonwebtoken'
import { ZodError } from 'zod'
import { config, log } from './config.js'
import { User, DigitalTwin, AuditLog } from './models/index.js'
import { oid } from './validators.js'
export function fail(status, message) {
  throw Object.assign(new Error(message), { status })
}
export const byId = (v) => oid.parse(v)
export function issue(user) {
  return jwt.sign(
    { sub: String(user._id), v: user.sessionVersion },
    config.secret,
    {
      expiresIn: '8h',
      issuer: 'skilltwin',
      audience: 'workspace',
      algorithm: 'HS256',
    },
  )
}
export const cookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: config.production,
  path: '/',
}
export async function authenticate(cookie = '') {
  const value = /(?:^|;\s*)skilltwin=([^;]+)/.exec(cookie)?.[1]
  let claims
  try {
    claims = jwt.verify(value, config.secret, {
      algorithms: ['HS256'],
      issuer: 'skilltwin',
      audience: 'workspace',
    })
  } catch {
    fail(401, 'Sign in to your workspace')
  }
  const user = await User.findOne({
    _id: claims.sub,
    active: true,
    sessionVersion: claims.v,
  })
  if (!user) fail(401, 'Session expired')
  return user
}
export async function auth(req, res, next) {
  req.user = await authenticate(req.headers.cookie)
  req.org = req.user.org
  next()
}
export const roles =
  (...allowed) =>
  (req, res, next) =>
    allowed.includes(req.user.role)
      ? next()
      : next(Object.assign(Error('Permission denied'), { status: 403 }))
export const contributor = roles('admin', 'contributor'),
  admin = roles('admin')
export function visibility(user) {
  return user.role === 'admin'
    ? { org: user.org }
    : {
        org: user.org,
        $or: [
          { visibility: 'organization' },
          { owner: user._id },
          { readers: user._id },
        ],
      }
}
export async function twinAccess(user, id, write = false) {
  const t = await DigitalTwin.findOne({ ...visibility(user), _id: byId(id) })
  if (!t) fail(404, 'Twin not found')
  if (
    write &&
    user.role !== 'admin' &&
    (user.role !== 'contributor' || !t.owner.equals(user._id))
  )
    fail(403, 'Editing requires ownership')
  return t
}
export const canEdit = (u, r) =>
  u.role === 'admin' ||
  (u.role === 'contributor' && String(u._id) === String(r.owner))
export function audit(req, action, resource) {
  return AuditLog.create({
    org: req.org,
    actor: req.user._id,
    action,
    resource: String(resource),
  })
}
export function safeUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    department: u.department,
  }
}
export function pagination(req) {
  const page = Math.max(1, Math.floor(Number(req.query.page) || 1)),
    limit = Math.max(
      1,
      Math.min(100, Math.floor(Number(req.query.limit) || 30)),
    )
  return { skip: (page - 1) * limit, limit, page }
}
export function errors(err, req, res, next) {
  if (err.name === 'MulterError' && err.code !== 'LIMIT_FILE_SIZE')
    err.status = 400
  if (res.headersSent) return next(err)
  const status =
    err instanceof ZodError || err.name === 'CastError'
      ? 400
      : err.code === 11000
        ? 409
        : err.code === 'LIMIT_FILE_SIZE'
          ? 413
          : err.status || 500
  if (status >= 500)
    log.error({ name: err.name, path: req.path, status }, 'Request failed')
  res
    .status(status)
    .json({
      error:
        err instanceof ZodError
          ? err.issues.map((i) => i.message).join(', ')
          : err.code === 11000
            ? 'Record already exists'
            : err.code === 'LIMIT_FILE_SIZE'
              ? 'File exceeds 100 MB'
              : status < 500 || err.expose
                ? err.message
                : 'Service unavailable. Check server configuration and try again.',
    })
}
