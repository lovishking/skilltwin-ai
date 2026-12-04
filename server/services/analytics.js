import * as M from '../models/index.js'
import { visibility, canEdit } from '../middleware.js'
const day = 86400000
const groupByTwin = [{ $group: { _id: '$twin', n: { $sum: 1 } } }]
function activity(model, scope, start) {
  return model.aggregate([
    { $match: { ...scope, createdAt: { $gte: start } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        n: { $sum: 1 },
      },
    },
  ])
}
export async function analytics(u) {
  const twins = await M.DigitalTwin.find(visibility(u))
      .select('owner name department skills')
      .lean(),
    base = { org: u.org, twin: { $in: twins.map((t) => t._id) } }
  const visible = {
      ...base,
      $or: [
        { published: true },
        { twin: { $in: twins.filter((t) => canEdit(u, t)).map((t) => t._id) } },
      ],
    },
    published = { ...base, published: true },
    personal = u.role === 'admin' ? {} : { owner: u._id }
  const questions = { ...base, ...personal, role: 'user' },
    modules = { ...base, ...(u.role === 'admin' ? {} : { learner: u._id }) },
    now = Date.now(),
    start = new Date(now - 6 * day)
  start.setUTCHours(0, 0, 0, 0)
  const [
    sourceCount,
    flowCount,
    attempts,
    unanswered,
    docsByTwin,
    flowsByTwin,
    recent,
    topWorkflows,
    sourceDays,
    flowDays,
    frequent,
    missing,
    old,
    learning,
    assigned,
    employeeDepartments,
    incomplete,
  ] = await Promise.all([
    M.KnowledgeSource.countDocuments(visible),
    M.Workflow.countDocuments(published),
    M.TrainingAttempt.countDocuments({ ...base, ...personal }),
    M.ChatMessage.countDocuments({ ...questions, answered: false }),
    M.KnowledgeSource.aggregate([{ $match: published }, ...groupByTwin]),
    M.Workflow.aggregate([{ $match: published }, ...groupByTwin]),
    M.KnowledgeSource.find(visible)
      .select('title twin kind status updatedAt')
      .sort({ updatedAt: -1 })
      .limit(8)
      .lean(),
    M.Workflow.find(published)
      .select('title views')
      .sort({ views: -1 })
      .limit(8)
      .lean(),
    activity(M.KnowledgeSource, visible, start),
    activity(M.Workflow, published, start),
    M.ChatMessage.aggregate([
      { $match: questions },
      { $group: { _id: { $toLower: '$text' }, n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 8 },
    ]),
    M.ChatMessage.aggregate([
      { $match: { ...questions, answered: false } },
      { $group: { _id: '$text', n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 15 },
    ]),
    M.KnowledgeSource.find({
      ...visible,
      updatedAt: { $lt: new Date(now - 180 * day) },
    })
      .select('title')
      .sort({ updatedAt: 1 })
      .limit(15)
      .lean(),
    M.TrainingProgress.find({ ...base, ...personal })
      .sort({ completedAt: -1 })
      .limit(30)
      .populate({ path: 'owner', match: { org: u.org }, select: 'name' })
      .populate({ path: 'workflow', match: { org: u.org }, select: 'title' })
      .lean(),
    M.TrainingModule.aggregate([
      { $match: modules },
      {
        $lookup: {
          from: M.TrainingProgress.collection.name,
          let: { w: '$workflow', l: '$learner' },
          pipeline: [
            {
              $match: {
                org: u.org,
                $expr: {
                  $and: [
                    { $eq: ['$workflow', '$$w'] },
                    { $eq: ['$owner', '$$l'] },
                  ],
                },
              },
            },
            { $limit: 1 },
            { $project: { _id: 1 } },
          ],
          as: 'results',
        },
      },
      {
        $group: {
          _id: null,
          n: { $sum: 1 },
          done: {
            $sum: { $cond: [{ $gt: [{ $size: '$results' }, 0] }, 1, 0] },
          },
        },
      },
    ]),
    u.role === 'admin'
      ? M.User.find({ org: u.org, active: true }).distinct('department')
      : [],
    M.Workflow.find({
      $and: [
        visible,
        {
          $or: [
            { 'steps.0': { $exists: false } },
            { steps: { $elemMatch: { expected: { $in: ['', null] } } } },
          ],
        },
      ],
    })
      .select('title')
      .limit(10)
      .lean(),
  ])
  const depts = new Map(
      employeeDepartments.map((d) => [d, { twins: 0, points: 0 }]),
    ),
    skills = new Map(),
    gaps = []
  const hasDoc = new Set(docsByTwin.map((d) => String(d._id))),
    hasFlow = new Set(flowsByTwin.map((d) => String(d._id)))
  for (const t of twins) {
    const d = depts.get(t.department) || { twins: 0, points: 0 }
    d.twins++
    d.points +=
      Number(hasDoc.has(String(t._id))) + Number(hasFlow.has(String(t._id)))
    depts.set(t.department, d)
    if (!hasFlow.has(String(t._id)))
      gaps.push({
        title: t.name + ' has no documented workflow',
        action: 'Capture a demonstration',
        type: 'Workflow coverage',
      })
    for (const skill of t.skills)
      skills.set(skill, (skills.get(skill) || 0) + 1)
  }
  for (const w of incomplete)
    gaps.push({
      title: w.title + ' is missing a step or expected result',
      action: 'Review the workflow draft',
      type: 'Incomplete workflow',
    })
  for (const d of old)
    gaps.push({
      title: 'Review ' + d.title,
      action: 'Confirm that the source is current',
      type: 'Outdated source',
    })
  for (const [s, n] of skills)
    if (n === 1)
      gaps.push({
        title: s + ' depends on one contributor',
        action: 'Document a backup owner',
        type: 'Single-owner skill',
      })
  for (const q of missing)
    gaps.push({
      title: q._id,
      action: 'Add supporting evidence',
      type: 'Unanswered question',
    })
  const coverage = [...depts].map(([department, d]) => ({
    department,
    coverage: d.twins ? Math.round((100 * d.points) / (2 * d.twins)) : 0,
  }))
  for (const d of coverage)
    if (d.coverage < 50)
      gaps.push({
        title: d.department + ' has limited documentation',
        action: 'Publish sources and workflows',
        type: 'Department coverage',
      })
  const total = assigned[0]?.n || 0,
    done = assigned[0]?.done || 0
  return {
    totals: {
      twins: twins.length,
      workflows: flowCount,
      sources: sourceCount,
      completion: total ? Math.round((100 * done) / total) : 0,
      unanswered,
      attempts,
      assigned: total,
      completed: done,
    },
    activity: Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start.getTime() + i * day),
        key = d.toISOString().slice(0, 10)
      return {
        label: d.toLocaleDateString('en-US', {
          weekday: 'short',
          timeZone: 'UTC',
        }),
        sources: sourceDays.find((s) => s._id === key)?.n || 0,
        workflows: flowDays.find((s) => s._id === key)?.n || 0,
      }
    }),
    coverage,
    gaps: gaps.slice(0, 100),
    recent: recent.map((s) => ({
      ...s,
      employee: twins.find((t) => String(t._id) === String(s.twin))?.name,
    })),
    topWorkflows,
    questions: frequent.map((q) => [q._id, q.n]),
    learning: learning.map((p) => ({
      name: p.owner?.name || 'Former employee',
      title: p.workflow?.title || 'Archived workflow',
      score: p.bestScore,
    })),
  }
}
