import { before, after, test } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import { MongoMemoryReplSet } from 'mongodb-memory-server'
import request from 'supertest'
import { randomBytes } from 'node:crypto'
process.env.JWT_SECRET = randomBytes(48).toString('hex')
delete process.env.GEMINI_API_KEY
process.env.REDIS_URL = 'redis://127.0.0.1:1'
process.env.NODE_ENV = 'test'
process.env.STORAGE_DRIVER = 'local'
const { makeApp } = await import('../app.js'),
  M = await import('../models/index.js')
let db, server, a, b, learner, twin, flow
const password = 'Integration-pass-2026'
before(async () => {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
  await mongoose.connect(db.getUri())
  await Promise.all(Object.values(M).map((m) => m.init()))
  server = makeApp().listen(0, '127.0.0.1')
  a = request.agent(server)
  b = request.agent(server)
  learner = request.agent(server)
})
after(async () => {
  await new Promise((r) => (server ? server.close(r) : r()))
  await mongoose.disconnect()
  if (db) await db.stop()
})
test('registration, isolation, role restrictions, review, graph and assessment through REST', async () => {
  for (const [agent, email] of [
    [a, 'a@demo.test'],
    [b, 'b@demo.test'],
  ])
    await agent
      .post('/api/auth/register')
      .send({ name: 'Admin', email, password, organization: 'Test ' + email })
      .expect(201)
  await a.get('/api/auth/me').expect(200)
  const member = await a
    .post('/api/members')
    .send({
      name: 'Reader',
      email: 'reader@demo.test',
      role: 'learner',
      password,
      department: 'Ops',
    })
    .expect(201)
  await learner
    .post('/api/auth/login')
    .send({ email: 'reader@demo.test', password })
    .expect(200)
  twin = (
    await a
      .post('/api/twins')
      .send({
        designation: 'Lead',
        department: 'Ops',
        skills: ['Reports'],
        expertise: 'Closing',
        visibility: 'restricted',
        readers: [member.body.id],
      })
      .expect(201)
  ).body
  await b.get('/api/twins/' + twin._id).expect(404)
  await learner.post('/api/twins').send({}).expect(403)
  const wrong = await a
    .post('/api/sources')
    .field('twin', twin._id)
    .field('title', 'Wrong MIME')
    .attach('file', Buffer.from('plain text'), {
      filename: 'demo.png',
      contentType: 'image/png',
    })
  assert.equal(wrong.status, 415)
  flow = (
    await a
      .post('/api/workflows')
      .send({
        twin: twin._id,
        title: 'Review totals',
        description: 'Month close',
        tools: ['Ledger'],
        prerequisites: [],
        steps: [
          {
            key: 'one',
            title: 'Open report',
            instruction: 'Review totals',
            expected: 'Report is open',
            next: [],
            choices: ['Delete report'],
          },
        ],
      })
      .expect(201)
  ).body
  await learner.get('/api/workflows/' + flow._id).expect(404)
  await a
    .put('/api/workflows/' + flow._id)
    .send({ ...flow, revision: 1 })
    .expect(200)
  await a
    .put('/api/workflows/' + flow._id)
    .send(flow)
    .expect(409)
  await a.post('/api/workflows/' + flow._id + '/publish').expect(200)
  await learner.get('/api/workflows/' + flow._id).expect(200)
  assert.ok((await learner.get('/api/graph').expect(200)).body.nodes.length)
  await a
    .post('/api/training/assign')
    .send({ workflow: flow._id, learner: member.body.id })
    .expect(200)
  const attempt = (
    await learner
      .post('/api/training/start')
      .send({ workflow: flow._id, mode: 'assessment' })
      .expect(201)
  ).body
  const result = await learner
    .post('/api/training/attempts/' + attempt.id + '/answer')
    .send({ number: 1, choice: 'Open report' })
    .expect(200)
  assert.equal(result.body.score, 100)
  await learner
    .post('/api/training/attempts/' + attempt.id + '/answer')
    .send({ number: 1, choice: 'Open report' })
    .expect(409)
  assert.equal((await a.get('/api/analytics')).body.totals.completion, 100)
  assert.equal((await b.get('/api/analytics')).body.totals.twins, 0)
  await learner
    .post('/api/chat/' + twin._id)
    .send({ question: 'How do I review totals?' })
    .expect(503)
  const uploaded = (
    await a
      .post('/api/sources')
      .field('twin', twin._id)
      .field('title', 'Evidence fixture')
      .field('body', 'Check the weekly report.')
      .expect(201)
  ).body
  assert.equal(uploaded.status, 'failed')
  await learner.get('/api/sources/' + uploaded._id + '/file').expect(404)
  await b.get('/api/sources/' + uploaded._id).expect(404)
  const source = await M.KnowledgeSource.findById(uploaded._id)
  const { processSource } = await import('../services/process-source.js')
  await assert.rejects(
    processSource(
      {
        data: { org: source.org, source: source.id },
        attemptsMade: 2,
        opts: { attempts: 3 },
      },
      async () => {},
    ),
    /GEMINI_API_KEY/,
  )
  assert.equal(
    (await M.ProcessingJob.findOne({ source: source.id })).status,
    'failed',
  )
  // Insert explicit review fixtures to exercise access and publication without calling a model.
  await M.KnowledgeSource.updateOne(
    { _id: source.id },
    { status: 'review', flags: ['Possible secret'] },
  )
  await a.post('/api/sources/' + source.id + '/publish').expect(409)
  await M.KnowledgeSource.updateOne({ _id: source.id }, { flags: [] })
  const chunk = await M.KnowledgeChunk.create({
    org: source.org,
    twin: source.twin,
    owner: source.owner,
    source: source.id,
    text: 'Check the weekly report.',
  })
  await a.post('/api/sources/' + source.id + '/publish').expect(200)
  assert.equal(
    (await learner.get('/api/sources/' + source.id + '/file').expect(200)).text,
    'Check the weekly report.',
  )
  assert.ok((await M.KnowledgeChunk.findById(chunk.id)).published)
  await a
    .put('/api/sources/' + source.id + '/note')
    .send({ body: 'Update the reporting period.', revision: 1 })
    .expect(200)
  assert.equal(await M.KnowledgeChunk.countDocuments({ source: source.id }), 0)
  await learner.get('/api/sources/' + source.id + '/file').expect(404)
  await a.delete('/api/sources/' + source.id).expect(204)
  assert.equal(await M.ProcessingJob.countDocuments({ source: source.id }), 0)
  await learner.post('/api/auth/logout').expect(204)
  await learner.get('/api/auth/me').expect(401)
})
