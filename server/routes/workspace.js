import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import {
  Organization,
  User,
  DigitalTwin,
  Notification,
  KnowledgeSource,
  Workflow,
} from '../models/index.js'
import { member, twin, line, oid } from '../validators.js'
import {
  admin,
  contributor,
  visibility,
  twinAccess,
  byId,
  fail,
  safeUser,
  audit,
  pagination,
  canEdit,
} from '../middleware.js'
const r = Router()
r.patch('/organization', admin, async (req, res) => {
  const v = z
    .object({ name: line, retentionDays: z.number().int().min(0).max(3650) })
    .parse(req.body)
  const org = await Organization.findByIdAndUpdate(req.org, v, { new: true })
  await audit(req, 'organization.updated', org.id)
  res.json(org)
})
r.patch('/profile', async (req, res) => {
  const v = z.object({ name: line, department: line }).parse(req.body)
  const u = await User.findOneAndUpdate({ org: req.org, _id: req.user.id }, v, {
    new: true,
  })
  await DigitalTwin.updateOne({ org: req.org, owner: u.id }, { name: u.name })
  res.json(safeUser(u))
})
r.get('/members', admin, async (req, res) => {
  const { skip, limit } = pagination(req)
  res.json(
    await User.find({ org: req.org })
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  )
})
r.post('/members', admin, async (req, res) => {
  const v = member.parse(req.body)
  const u = await User.create({
    ...v,
    org: req.org,
    password: await bcrypt.hash(v.password, 12),
  })
  await audit(req, 'member.created', u.id)
  res.status(201).json(safeUser(u))
})
r.patch('/members/:id', admin, async (req, res) => {
  const id = byId(req.params.id)
  if (id === req.user.id)
    fail(400, 'Use profile settings to edit your own account')
  const v = z
    .object({
      role: z.enum(['admin', 'contributor', 'learner']).optional(),
      active: z.boolean().optional(),
      department: line.optional(),
    })
    .strict()
    .parse(req.body)
  const u = await User.findOneAndUpdate(
    { _id: id, org: req.org },
    { $set: v, $inc: { sessionVersion: 1 } },
    { new: true },
  )
  if (!u) fail(404, 'Member not found')
  await audit(req, 'member.updated', id)
  res.json(safeUser(u))
})
r.get('/twins', async (req, res) => {
  const { skip, limit } = pagination(req)
  res.json(
    await DigitalTwin.find(visibility(req.user))
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit),
  )
})
r.post('/twins', contributor, async (req, res) => {
  const v = twin.parse(req.body),
    owner =
      req.user.role === 'admin' && req.body.owner
        ? byId(req.body.owner)
        : req.user.id
  const u = await User.findOne({
    org: req.org,
    _id: owner,
    active: true,
    role: { $in: ['admin', 'contributor'] },
  })
  if (!u) fail(400, 'Select an active contributor')
  await validReaders(req, v)
  const record = await DigitalTwin.create({
    ...v,
    org: req.org,
    owner: u.id,
    name: u.name,
  })
  await audit(req, 'twin.created', record.id)
  res.status(201).json(record)
})
async function validReaders(req, v) {
  if (
    v.readers.length !==
    (await User.countDocuments({
      org: req.org,
      _id: { $in: v.readers },
      active: true,
    }))
  )
    fail(400, 'Invalid reader list')
}
r.get('/twins/:id', async (req, res) => {
  const t = await twinAccess(req.user, req.params.id),
    q = {
      org: req.org,
      twin: t.id,
      ...(canEdit(req.user, t) ? {} : { published: true }),
    }
  const [sources, workflows] = await Promise.all([
    KnowledgeSource.find(q)
      .select('-frames.key -key')
      .sort({ updatedAt: -1 })
      .limit(100),
    Workflow.find(q).select('-steps').limit(100),
  ])
  res.json({ twin: t, sources, workflows })
})
r.patch('/twins/:id', contributor, async (req, res) => {
  const t = await twinAccess(req.user, req.params.id, true),
    v = twin.parse(req.body)
  await validReaders(req, v)
  Object.assign(t, v)
  await t.save()
  await audit(req, 'twin.updated', t.id)
  res.json(t)
})
r.get('/notifications', async (req, res) => {
  const { skip, limit } = pagination(req)
  res.json(
    await Notification.find({ org: req.org, owner: req.user.id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
  )
})
r.post('/notifications/read', async (req, res) => {
  await Notification.updateMany(
    { org: req.org, owner: req.user.id, read: false },
    { read: true },
  )
  res.sendStatus(204)
})
export default r
