import {
  KnowledgeNode,
  KnowledgeRelationship,
  KnowledgeSource,
} from '../models/index.js'
export async function rebuildGraph(w, t, session) {
  const base = { org: w.org, twin: t._id, workflow: w._id, source: w.source },
    nodes = [],
    edges = []
  const add = (kind, label, identity = label.trim().toLowerCase()) => {
    const key = kind + ':' + identity
    if (!nodes.some((n) => n.key === key))
      nodes.push({ ...base, key, label, kind })
    return key
  }
  const link = (from, to, label) => edges.push({ ...base, from, to, label })
  const employee = add('Employee', t.name, t.id),
    flow = add('Workflow', w.title, w.id)
  link(employee, flow, 'documents')
  link(add('Department', t.department), employee, 'includes')
  for (const skill of t.skills) link(employee, add('Skill', skill), 'knows')
  for (const tool of w.tools) link(flow, add('Application', tool), 'uses')
  if (w.source) {
    const doc = await KnowledgeSource.findOne({ org: w.org, _id: w.source })
      .select('title')
      .session(session || null)
    link(
      flow,
      add('Document', doc?.title || 'Supporting source', String(w.source)),
      'supported by',
    )
  }
  for (const step of w.steps) {
    const key = add('Task', step.title, w.id + '/' + step.key)
    link(flow, key, 'contains')
    for (const to of step.next) {
      const next = w.steps.find((s) => s.key === to)
      if (next)
        link(key, add('Task', next.title, w.id + '/' + next.key), 'precedes')
    }
  }
  const q = { org: w.org, workflow: w.id }
  await KnowledgeNode.deleteMany(q, { session })
  await KnowledgeRelationship.deleteMany(q, { session })
  await KnowledgeNode.insertMany(nodes, { session })
  await KnowledgeRelationship.insertMany(edges, { session })
}
