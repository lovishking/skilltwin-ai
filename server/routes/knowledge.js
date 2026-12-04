import { Router } from 'express'
import mongoose from 'mongoose'
import multer from 'multer'
import os from 'node:os'
import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileTypeFromFile } from 'file-type'
import { z } from 'zod'
import * as M from '../models/index.js'
import { titles, sensitive } from '../validators.js'
import {
  byId,
  twinAccess,
  contributor,
  canEdit,
  visibility,
  fail,
  audit,
  pagination,
} from '../middleware.js'
import { enqueue } from '../services/queue.js'
import { removeSource } from '../services/deletion.js'
import { saveFile, serveFile, removeFile } from '../services/storage.js'
const r = Router(),
  upload = multer({
    dest: os.tmpdir(),
    limits: {
      fileSize: 100 * 1024 * 1024,
      files: 1,
      fields: 8,
      fieldSize: 160000,
    },
  })
const formats = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  webm: 'video/webm',
  mp4: 'video/mp4',
  txt: 'text/plain',
  md: 'text/markdown',
}
async function mime(file) {
  const ext = path.extname(file.originalname).slice(1).toLowerCase(),
    wanted = formats[ext]
  if (!wanted) fail(415, 'Unsupported file type')
  if (['md', 'txt'].includes(ext)) {
    if (file.size > 2e6) fail(413, 'Text files must be smaller than 2 MB')
    const b = await fs.readFile(file.path)
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(b)
    } catch {
      fail(415, 'Use UTF-8 text')
    }
    if (b.includes(0)) fail(415, 'Binary content in text file')
  } else if ((await fileTypeFromFile(file.path))?.mime !== wanted)
    fail(415, 'The file contents and extension do not match')
  return wanted
}
async function schedule(s) {
  const q = { org: s.org, source: s.id }
  await M.ProcessingJob.findOneAndUpdate(
    q,
    {
      ...q,
      owner: s.owner,
      twin: s.twin,
      status: 'queued',
      percent: 0,
      detail: 'Waiting for worker',
    },
    { upsert: true },
  )
  try {
    await enqueue(s)
  } catch {
    await Promise.all([
      M.KnowledgeSource.updateOne(
        { _id: s.id, org: s.org },
        { status: 'failed' },
      ),
      M.ProcessingJob.updateOne(q, {
        status: 'failed',
        detail: 'Queue unavailable. Start Redis and retry.',
      }),
    ])
  }
}
export async function sourceAccess(req, write = false) {
  const s = await M.KnowledgeSource.findOne({
    org: req.org,
    _id: byId(req.params.id),
  })
  if (!s) fail(404, 'Source not found')
  const t = await twinAccess(req.user, String(s.twin), write)
  if (!s.published && !canEdit(req.user, t)) fail(404, 'Source not found')
  return s
}
r.get('/sources', async (req, res) => {
  const twins = await M.DigitalTwin.find(visibility(req.user)).select('owner'),
    { skip, limit } = pagination(req)
  const q = {
    org: req.org,
    twin: { $in: twins.map((t) => t._id) },
    $or: [
      { published: true },
      {
        twin: {
          $in: twins.filter((t) => canEdit(req.user, t)).map((t) => t._id),
        },
      },
    ],
  }
  res.json(
    await M.KnowledgeSource.find(q)
      .select('-key -frames.key')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
  )
})
r.post('/sources', contributor, upload.single('file'), async (req, res) => {
  let key, record
  try {
    const v = titles.parse(req.body),
      t = await twinAccess(req.user, v.twin, true),
      file = req.file
    const text = file
        ? undefined
        : z.string().trim().min(1).max(120000).parse(req.body.body),
      type = file ? await mime(file) : 'text/plain'
    if (file) {
      key = req.org + '/' + randomUUID()
      await saveFile(key, file.path, type)
    }
    record = await M.KnowledgeSource.create({
      ...v,
      org: req.org,
      owner: t.owner,
      mime: type,
      kind: type.startsWith('video')
        ? 'Video'
        : type.startsWith('image')
          ? 'Image'
          : file
            ? 'Document'
            : 'Note',
      body: text,
      key,
      size: file?.size || Buffer.byteLength(text),
      fileName: file?.originalname || v.title,
      flags: sensitive(text || ''),
      consentAt: req.body.recorded === 'true' ? new Date() : undefined,
    })
    await schedule(record)
    await audit(req, 'source.added', record.id)
    res.status(201).json(
      await M.KnowledgeSource.findOne({
        _id: record.id,
        org: req.org,
      }).select('-key'),
    )
  } catch (e) {
    if (key && !record) await removeFile(key)
    throw e
  } finally {
    if (req.file) await fs.rm(req.file.path, { force: true })
  }
})
r.get('/sources/:id', async (req, res) => {
  const s = await sourceAccess(req)
  const [job, chunks, workflows] = await Promise.all([
    M.ProcessingJob.findOne({ source: s.id, org: req.org }),
    M.KnowledgeChunk.find({ source: s.id, org: req.org }).limit(250),
    M.Workflow.find({
      source: s.id,
      org: req.org,
      ...(!canEdit(req.user, s) ? { published: true } : {}),
    }).select('title published'),
  ])
  res.json({
    source: {
      ...s.toObject(),
      key: undefined,
      frames: s.frames.map((f) => ({ seconds: f.seconds })),
    },
    job,
    chunks,
    workflows,
  })
})
r.get('/sources/:id/file', async (req, res) => {
  const s = await sourceAccess(req)
  if (!s.key) {
    const full = await M.KnowledgeSource.findOne({
      _id: s.id,
      org: req.org,
    }).select('+body')
    return res.type('text/plain').send(full.body)
  }
  await serveFile(res, s.key, s.mime)
})
r.get('/sources/:id/frames/:index', async (req, res) => {
  const s = await sourceAccess(req),
    f = s.frames[Number(req.params.index)]
  if (!f) fail(404, 'Frame unavailable')
  await serveFile(res, f.key, 'image/jpeg')
})
r.post('/sources/:id/retry', contributor, async (req, res) => {
  const current = await sourceAccess(req, true)
  const s = await M.KnowledgeSource.findOneAndUpdate(
    { org: req.org, _id: current.id, status: 'failed' },
    { $set: { status: 'queued' }, $inc: { ingestRevision: 1 } },
    { new: true },
  )
  if (!s) fail(409, 'Only failed jobs can be retried')
  await schedule(s)
  res.sendStatus(204)
})
r.put('/sources/:id/note', contributor, async (req, res) => {
  const current = await sourceAccess(req, true),
    v = z
      .object({
        body: z.string().trim().min(1).max(120000),
        revision: z.number().int().positive(),
      })
      .parse(req.body)
  if (current.kind !== 'Note')
    fail(400, 'Only written notes can be edited here')
  const q = { org: req.org, source: current._id }
  let s
  await mongoose.connection.transaction(async (session) => {
    s = await M.KnowledgeSource.findOneAndUpdate(
      {
        org: req.org,
        _id: current._id,
        status: { $in: ['published', 'review', 'failed'] },
        ingestRevision: v.revision,
      },
      {
        $set: {
          body: v.body,
          size: Buffer.byteLength(v.body),
          status: 'queued',
          published: false,
          flags: sensitive(v.body),
          summary: '',
        },
        $inc: { ingestRevision: 1 },
      },
      { session, new: true },
    )
    if (!s)
      fail(409, 'Source changed or processing is active. Reload and try again.')
    await M.KnowledgeChunk.deleteMany(q, { session })
    await M.ChatMessage.deleteMany(
      { org: req.org, 'citations.source': current._id },
      { session },
    )
    const workflows = await M.Workflow.find(q).session(session)
    for (const w of workflows) {
      await M.WorkflowVersion.create(
        [
          {
            org: req.org,
            workflow: w._id,
            revision: w.revision,
            editor: req.user._id,
            snapshot: w.toObject(),
          },
        ],
        { session },
      )
      await M.Workflow.updateOne(
        { org: req.org, _id: w._id },
        { $set: { published: false }, $inc: { revision: 1 } },
        { session },
      )
    }
  })
  await schedule(s)
  await audit(req, 'note.revised', s.id)
  res.json({ source: s.id })
})
r.post('/sources/:id/publish', contributor, async (req, res) => {
  const s = await sourceAccess(req, true)
  if (s.status !== 'review' || s.flags.length)
    fail(
      409,
      'Publication requires a reviewed, processed source without sensitive-content flags',
    )
  await mongoose.connection.transaction(async (session) => {
    const result = await M.KnowledgeSource.updateOne(
      {
        _id: s.id,
        org: req.org,
        status: 'review',
        ingestRevision: s.ingestRevision,
        flags: { $size: 0 },
      },
      { published: true, status: 'published' },
      { session },
    )
    if (!result.modifiedCount)
      fail(409, 'The source changed. Refresh the review before publishing.')
    await M.KnowledgeChunk.updateMany(
      { org: req.org, source: s.id },
      { published: true },
      { session },
    )
  })
  await audit(req, 'source.published', s.id)
  res.json({ published: true })
})
r.delete('/sources/:id', contributor, async (req, res) => {
  const s = await sourceAccess(req, true)
  if (s.status === 'processing')
    fail(409, 'Wait for processing to finish before deletion')
  await removeSource(s)
  await audit(req, 'source.deleted', s.id)
  res.sendStatus(204)
})
export default r
