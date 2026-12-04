import mongoose from 'mongoose'
const { Schema, model } = mongoose
const id = Schema.Types.ObjectId
const ref = (name, required = false) => ({ type: id, ref: name, required })
const roles = ['admin', 'contributor', 'learner']
const timestamps = { timestamps: true, versionKey: false }
function tenant(name, fields, indexes = []) {
  const schema = new Schema(
    { org: { ...ref('Organization', true), immutable: true }, ...fields },
    timestamps,
  )
  schema.index({ org: 1, createdAt: -1 })
  for (const [keys, options] of indexes) schema.index(keys, options)
  return model(name, schema)
}
export const Organization = model(
  'Organization',
  new Schema(
    {
      name: { type: String, required: true },
      retentionDays: { type: Number, default: 0 },
      demo: { type: Boolean, default: false },
    },
    timestamps,
  ),
)
export const User = tenant('User', {
  name: String,
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, select: false, required: true },
  role: { type: String, enum: roles, required: true },
  department: String,
  active: { type: Boolean, default: true },
  sessionVersion: { type: Number, default: 0 },
})
export const DigitalTwin = tenant(
  'DigitalTwin',
  {
    owner: ref('User', true),
    name: String,
    designation: String,
    department: String,
    expertise: String,
    skills: [String],
    visibility: {
      type: String,
      enum: ['organization', 'restricted'],
      default: 'organization',
    },
    readers: [ref('User')],
  },
  [[{ org: 1, owner: 1 }, { unique: true }]],
)
const scoped = { owner: ref('User', true), twin: ref('DigitalTwin', true) }
export const KnowledgeSource = tenant(
  'KnowledgeSource',
  {
    ...scoped,
    ingestRevision: { type: Number, default: 1 },
    title: String,
    description: String,
    kind: String,
    fileName: String,
    mime: String,
    key: String,
    size: Number,
    body: { type: String, select: false },
    status: { type: String, default: 'queued' },
    published: { type: Boolean, default: false },
    flags: [String],
    summary: String,
    tags: [String],
    frames: [{ seconds: Number, key: String }],
    consentAt: Date,
  },
  [[{ org: 1, twin: 1, published: 1 }]],
)
export const KnowledgeChunk = tenant(
  'KnowledgeChunk',
  {
    ...scoped,
    source: ref('KnowledgeSource', true),
    text: String,
    page: Number,
    seconds: Number,
    embedding: { type: [Number], select: false },
    published: { type: Boolean, default: false },
  },
  [[{ org: 1, source: 1 }]],
)
export const VideoRecording = tenant('VideoRecording', {
  ...scoped,
  source: ref('KnowledgeSource', true),
  duration: Number,
  transcript: [{ seconds: Number, text: String }],
  consentAt: Date,
})
const step = new Schema(
  {
    key: String,
    title: String,
    instruction: String,
    expected: String,
    seconds: Number,
    page: Number,
    frame: Number,
    tools: [String],
    mistake: String,
    troubleshooting: String,
    choices: [String],
    next: [String],
    position: { x: Number, y: Number },
  },
  { _id: false },
)
export const Workflow = tenant(
  'Workflow',
  {
    ...scoped,
    source: ref('KnowledgeSource'),
    title: String,
    description: String,
    tools: [String],
    prerequisites: [String],
    steps: [step],
    published: { type: Boolean, default: false },
    revision: { type: Number, default: 1 },
    views: { type: Number, default: 0 },
  },
  [
    [{ org: 1, twin: 1, published: 1 }],
    [{ org: 1, twin: 1, title: 'text', 'steps.instruction': 'text' }],
  ],
)
export const WorkflowVersion = tenant(
  'WorkflowVersion',
  {
    workflow: ref('Workflow', true),
    revision: Number,
    editor: ref('User'),
    snapshot: Schema.Types.Mixed,
  },
  [[{ org: 1, workflow: 1, revision: 1 }, { unique: true }]],
)
export const KnowledgeNode = tenant('KnowledgeNode', {
  twin: ref('DigitalTwin', true),
  workflow: ref('Workflow', true),
  source: ref('KnowledgeSource'),
  key: String,
  label: String,
  kind: String,
})
export const KnowledgeRelationship = tenant('KnowledgeRelationship', {
  twin: ref('DigitalTwin', true),
  workflow: ref('Workflow', true),
  source: ref('KnowledgeSource'),
  from: String,
  to: String,
  label: String,
})
export const ChatSession = tenant('ChatSession', { ...scoped, title: String })
export const ChatMessage = tenant('ChatMessage', {
  ...scoped,
  session: ref('ChatSession', true),
  role: String,
  text: String,
  answered: Boolean,
  citations: [
    {
      source: ref('KnowledgeSource'),
      workflow: ref('Workflow'),
      revision: Number,
      title: String,
      page: Number,
      seconds: Number,
      frame: Number,
    },
  ],
})
export const TrainingModule = tenant(
  'TrainingModule',
  {
    owner: ref('User', true),
    twin: ref('DigitalTwin', true),
    workflow: ref('Workflow', true),
    learner: ref('User', true),
  },
  [[{ org: 1, workflow: 1, learner: 1 }, { unique: true }]],
)
export const TrainingAttempt = tenant('TrainingAttempt', {
  ...scoped,
  workflow: ref('Workflow', true),
  module: ref('TrainingModule'),
  mode: String,
  revision: Number,
  steps: [step],
  cursor: { type: Number, default: 0 },
  responses: [{ key: String, correct: Boolean, selected: String }],
  complete: { type: Boolean, default: false },
  score: Number,
  finishedAt: Date,
})
export const TrainingProgress = tenant(
  'TrainingProgress',
  {
    ...scoped,
    workflow: ref('Workflow', true),
    attempt: ref('TrainingAttempt'),
    bestScore: Number,
    completedAt: Date,
  },
  [[{ org: 1, owner: 1, workflow: 1 }, { unique: true }]],
)
export const ProcessingJob = tenant(
  'ProcessingJob',
  {
    ...scoped,
    source: ref('KnowledgeSource', true),
    status: String,
    percent: Number,
    detail: String,
  },
  [[{ org: 1, source: 1 }, { unique: true }]],
)
export const Notification = tenant('Notification', {
  owner: ref('User', true),
  text: String,
  path: String,
  read: { type: Boolean, default: false },
})
export const AuditLog = tenant('AuditLog', {
  actor: ref('User'),
  action: String,
  resource: String,
})
