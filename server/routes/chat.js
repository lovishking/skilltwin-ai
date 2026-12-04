import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import {
  ChatSession,
  ChatMessage,
  KnowledgeSource,
  Workflow,
} from '../models/index.js'
import { twinAccess, fail, byId } from '../middleware.js'
import { oid } from '../validators.js'
import { rag } from '../services/rag.js'
const r = Router()
const aiLimit = rateLimit({
  windowMs: 60000,
  limit: 12,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many AI requests. Try again in a minute.' },
})
r.get('/chat/:twin', async (req, res) => {
  const t = await twinAccess(req.user, req.params.twin)
  res.json(
    await ChatSession.find({ org: req.org, owner: req.user.id, twin: t.id })
      .sort({ updatedAt: -1 })
      .limit(50),
  )
})
r.get('/chat/:twin/:session', async (req, res) => {
  const t = await twinAccess(req.user, req.params.twin),
    scope = { org: req.org, twin: t._id },
    messages = await ChatMessage.find({
      ...scope,
      owner: req.user.id,
      session: byId(req.params.session),
    })
      .sort({ createdAt: -1 })
      .limit(100)
  const citations = messages.flatMap((m) => m.citations)
  const [sources, flows] = await Promise.all([
    KnowledgeSource.find({
      ...scope,
      _id: { $in: citations.map((c) => c.source).filter(Boolean) },
      published: true,
    }).distinct('_id'),
    Workflow.find({
      ...scope,
      _id: { $in: citations.map((c) => c.workflow).filter(Boolean) },
      published: true,
    }).select('revision'),
  ])
  const allowed = new Set(sources.map(String)),
    versions = new Map(flows.map((w) => [w.id, w.revision]))
  res.json(
    messages
      .reverse()
      .filter((m) =>
        m.citations.every((c) =>
          c.source
            ? allowed.has(String(c.source))
            : versions.get(String(c.workflow)) === c.revision,
        ),
      ),
  )
})
r.post('/chat/:twin', aiLimit, async (req, res) => {
  const t = await twinAccess(req.user, req.params.twin),
    v = z
      .object({
        question: z.string().trim().min(2).max(2000),
        session: oid.optional(),
      })
      .parse(req.body)
  const scope = { org: req.org, owner: req.user.id, twin: t.id }
  let session = v.session
    ? await ChatSession.findOne({ ...scope, _id: v.session })
    : null
  if (v.session && !session) fail(404, 'Conversation not found')
  const answer = await rag(req.user, t, v.question)
  session ||= await ChatSession.create({
    ...scope,
    title: v.question.slice(0, 100),
  })
  const base = { ...scope, session: session.id }
  const messages = await ChatMessage.insertMany([
    { ...base, role: 'user', text: v.question, answered: answer.answered },
    { ...base, role: 'assistant', ...answer },
  ])
  await ChatSession.updateOne(
    { ...scope, _id: session.id },
    { updatedAt: new Date() },
  )
  res.json({ session: session.id, messages })
})
export default r
