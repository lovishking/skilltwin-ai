import * as M from '../models/index.js'
import { removeFile } from './storage.js'
export async function removeSource(s) {
  const q = { org: s.org, source: s._id }
  const claim = await M.KnowledgeSource.updateOne(
    { _id: s._id, org: s.org, status: { $ne: 'processing' } },
    { published: false, status: 'deleting' },
  )
  if (!claim.matchedCount)
    throw Object.assign(
      Error('Processing is active. Retry after it finishes.'),
      { status: 409 },
    )
  const workflows = await M.Workflow.find(q).distinct('_id'),
    dependent = { org: s.org, workflow: { $in: workflows } }
  await Promise.all([
    M.KnowledgeChunk.deleteMany(q),
    M.VideoRecording.deleteMany(q),
    M.ProcessingJob.deleteMany(q),
    M.KnowledgeNode.deleteMany(q),
    M.KnowledgeRelationship.deleteMany(q),
    M.WorkflowVersion.deleteMany(dependent),
    M.TrainingModule.deleteMany(dependent),
    M.TrainingAttempt.deleteMany(dependent),
    M.TrainingProgress.deleteMany(dependent),
    M.ChatMessage.deleteMany({ org: s.org, 'citations.source': s._id }),
  ])
  await M.Workflow.deleteMany(q)
  await Promise.all(
    [s.key, ...s.frames.map((f) => f.key)].filter(Boolean).map(removeFile),
  )
  await M.KnowledgeSource.deleteOne({ _id: s._id, org: s.org })
}
