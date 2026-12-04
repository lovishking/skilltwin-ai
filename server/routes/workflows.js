import { Router } from 'express'
import mongoose from 'mongoose'
import * as M from '../models/index.js'
import { workflow, oid, sensitive } from '../validators.js'
import {
  byId,
  twinAccess,
  canEdit,
  contributor,
  visibility,
  fail,
  audit,
  pagination,
} from '../middleware.js'
import { rebuildGraph } from '../services/graph.js'
const r = Router()
export async function workflowAccess(req, id, write = false) {
  const w = await M.Workflow.findOne({ org: req.org, _id: byId(id) })
  if (!w) fail(404, 'Workflow not found')
  const t = await twinAccess(req.user, String(w.twin), write)
  if (!canEdit(req.user, t) && !w.published) fail(404, 'Workflow not found')
  return { w, t }
}
r.get('/workflows', async (req, res) => {
  const ts = await M.DigitalTwin.find(visibility(req.user)).select('owner'),
    { skip, limit } = pagination(req)
  res.json(
    await M.Workflow.find({
      org: req.org,
      twin: { $in: ts.map((t) => t._id) },
      $or: [
        { published: true },
        {
          twin: {
            $in: ts.filter((t) => canEdit(req.user, t)).map((t) => t._id),
          },
        },
      ],
    })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit),
  )
})
r.get('/workflows/:id', async (req, res) => {
  const { w } = await workflowAccess(req, req.params.id)
  await M.Workflow.updateOne(
    { _id: w.id, org: req.org },
    { $inc: { views: 1 } },
  )
  res.json(w)
})
r.post('/workflows', contributor, async (req, res) => {
  const t = await twinAccess(req.user, oid.parse(req.body.twin), true),
    v = workflow.parse(req.body)
  const w = await M.Workflow.create({
    ...v,
    twin: t.id,
    owner: t.owner,
    org: req.org,
  })
  await audit(req, 'workflow.created', w.id)
  res.status(201).json(w)
})
r.put('/workflows/:id', contributor, async (req, res) => {
  const { w } = await workflowAccess(req, req.params.id, true),
    v = workflow.parse(req.body)
  if (req.body.revision !== w.revision)
    fail(409, 'Workflow changed. Reload before saving.')
  await mongoose.connection.transaction(async (session) => {
    const change = await M.Workflow.updateOne(
      { _id: w.id, org: req.org, revision: w.revision },
      { $set: { ...v, published: false }, $inc: { revision: 1 } },
      { session },
    )
    if (!change.modifiedCount) fail(409, 'Workflow changed')
    await M.WorkflowVersion.create(
      [
        {
          org: req.org,
          workflow: w.id,
          revision: w.revision,
          editor: req.user.id,
          snapshot: w.toObject(),
        },
      ],
      { session },
    )
  })
  await audit(req, 'workflow.revised', w.id)
  res.json(await M.Workflow.findOne({ org: req.org, _id: w.id }))
})
r.post('/workflows/:id/publish', contributor, async (req, res) => {
  const { w, t } = await workflowAccess(req, req.params.id, true)
  if (
    w.source &&
    !(await M.KnowledgeSource.exists({
      _id: w.source,
      org: req.org,
      published: true,
    }))
  )
    fail(409, 'Review and publish the supporting source first')
  workflow.parse(w.toObject())
  if (sensitive(JSON.stringify(w)).length)
    fail(409, 'Remove sensitive content before publication')
  await mongoose.connection.transaction(async (session) => {
    const result = await M.Workflow.updateOne(
      { _id: w.id, org: req.org, revision: w.revision },
      { published: true },
      { session },
    )
    if (!result.matchedCount) fail(409, 'Workflow changed')
    await rebuildGraph(w, t, session)
  })
  await audit(req, 'workflow.published', w.id)
  res.json({ published: true })
})
r.get('/graph', async (req, res) => {
  const twins = await M.DigitalTwin.find(visibility(req.user)).distinct('_id')
  const workflows = await M.Workflow.find({
    org: req.org,
    twin: { $in: twins },
    published: true,
  })
    .sort({ updatedAt: -1 })
    .limit(100)
    .select('_id')
    .lean()
  const ids = workflows.map((w) => w._id)
  const q = { org: req.org, workflow: { $in: ids } }
  const [nodes, edges] = await Promise.all([
    M.KnowledgeNode.find(q).limit(4000),
    M.KnowledgeRelationship.find(q).limit(8000),
  ])
  res.json({ nodes, edges })
})
export default r
