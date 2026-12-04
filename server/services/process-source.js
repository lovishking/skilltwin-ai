import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import * as M from '../models/index.js'
import { fetchFile, saveFile } from './storage.js'
import { extract } from './extract.js'
import { embedding, gemini } from '../ai/gemini.js'
import { sensitive } from '../validators.js'
export async function processSource(job, notify) {
  const { org, source } = job.data,
    q = { org, source }
  const s = await M.KnowledgeSource.findOneAndUpdate(
    {
      _id: source,
      org,
      ...(job.data.revision ? { ingestRevision: job.data.revision } : {}),
      status: { $in: ['queued', 'processing', 'failed'] },
    },
    { status: 'processing' },
    { new: true },
  ).select('+body')
  if (!s) return
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'skilltwin-'))
  async function progress(percent, detail, status = 'processing') {
    await M.ProcessingJob.updateOne(q, { percent, detail, status })
    await notify(org, source)
  }
  try {
    gemini()
    await progress(5, 'Reading private source')
    const file = path.join(dir, 'input')
    if (s.key) await fetchFile(s.key, file)
    await progress(15, 'Extracting evidence and workflow steps')
    const { data, media } = await extract(s, file, dir)
    const scoped = { ...q, twin: s.twin, owner: s.owner }
    const frames = (media?.frames || []).map((f, i) => ({
      seconds: f.seconds,
      key: org + '/' + source + '/frame-' + i,
    }))
    if (frames.length)
      await M.KnowledgeSource.updateOne({ _id: source, org }, { frames })
    for (const [i, f] of (media?.frames || []).entries()) {
      await saveFile(frames[i].key, f.file, 'image/jpeg')
    }
    const flags = sensitive(
      [s.title, s.description, s.body, JSON.stringify(data)].join('\n'),
    )
    if (data.workflow)
      for (const st of data.workflow.steps) {
        if (st.seconds != null && frames.length)
          st.frame = frames.reduce(
            (best, f, i) =>
              Math.abs(f.seconds - st.seconds) <
              Math.abs(frames[best].seconds - st.seconds)
                ? i
                : best,
            0,
          )
      }
    await M.KnowledgeChunk.deleteMany(q)
    for (const [i, seg] of data.segments.entries()) {
      const parts = seg.text.match(/[\s\S]{1,1800}/g) || []
      for (const text of parts) {
        const vector = flags.length
          ? undefined
          : await embedding(text, false, s.title)
        await M.KnowledgeChunk.create({
          ...scoped,
          ...seg,
          text,
          embedding: vector,
        })
      }
      if (i % 5 === 0)
        await progress(
          40 + Math.floor((50 * (i + 1)) / data.segments.length),
          'Indexing evidence ' + (i + 1) + ' of ' + data.segments.length,
        )
    }
    if (media)
      await M.VideoRecording.findOneAndUpdate(
        q,
        {
          ...scoped,
          duration: media.duration,
          transcript: media.transcript,
          consentAt: s.consentAt,
        },
        { upsert: true },
      )
    if (data.workflow)
      await M.Workflow.findOneAndUpdate(
        q,
        { ...scoped, ...data.workflow, published: false },
        { upsert: true },
      )
    await M.KnowledgeSource.updateOne(
      { _id: source, org },
      {
        status: 'review',
        summary: data.summary,
        tags: data.tags,
        flags,
        frames,
      },
    )
    await M.Notification.create({
      org,
      owner: s.owner,
      text: s.title + ' is ready for review',
      path: '/app/library/' + source,
    })
    await progress(
      100,
      flags.length
        ? 'Sensitive material detected. Redact and upload a new copy.'
        : 'Ready for contributor review',
      'review',
    )
  } catch (e) {
    const last = job.attemptsMade + 1 >= (job.opts.attempts || 1)
    const msg = e.expose
      ? e.message
      : e.code === 'ENOENT'
        ? 'Media tool unavailable. Check FFmpeg and ffprobe.'
        : 'Processing failed. Check media, model access and worker configuration.'
    await M.KnowledgeSource.updateOne(
      { _id: source, org },
      { status: last ? 'failed' : 'queued' },
    )
    await progress(0, msg, last ? 'failed' : 'queued')
    throw Error(msg)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
}
