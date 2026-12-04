import bcrypt from 'bcryptjs'
import * as M from '../models/index.js'
import { rebuildGraph } from './graph.js'
import { embedding } from '../ai/gemini.js'
const people = [
  [
    'Maya Chen',
    'admin',
    'Operations',
    'Operations director',
    'Process design',
    'Quarterly access review',
    'Access register',
    [
      'Export the active roster',
      'Match owners to current roles',
      'Record review decisions',
    ],
  ],
  [
    'Alex Morgan',
    'contributor',
    'Engineering',
    'Platform engineer',
    'Service operations',
    'Release readiness review',
    'Release checklist',
    [
      'Open the release checklist',
      'Verify the staging results',
      'Record the release decision',
    ],
  ],
  [
    'Priya Shah',
    'contributor',
    'Finance',
    'Finance lead',
    'Financial reporting',
    'Monthly sales reconciliation',
    'Sales ledger',
    [
      'Open the monthly ledger',
      'Compare the invoice totals',
      'Document discrepancies',
    ],
  ],
  [
    'Lena Ortiz',
    'contributor',
    'People',
    'People partner',
    'Employee onboarding',
    'New starter handover',
    'Onboarding checklist',
    [
      'Open the starter checklist',
      'Confirm the team contacts',
      'Record the handover date',
    ],
  ],
  [
    'Sam Rivera',
    'learner',
    'Engineering',
    'Associate engineer',
    '',
    null,
    null,
    [],
  ],
]
const day = 86400000
export async function seedDemo(password, { embed = false } = {}) {
  if (!password || password.length < 12)
    throw Error('Set DEMO_PASSWORD to at least 12 characters')
  const existing = await M.Organization.findOne({
    name: 'Northstar Studio · Demo',
    demo: true,
  })
  if (existing) {
    return existing
  }
  if (
    await M.User.exists({
      email: {
        $in: people.map(
          (p) => p[0].split(' ')[0].toLowerCase() + '@skilltwin.example',
        ),
      },
    })
  )
    throw Error('A demonstration account email is already in use')
  const org = await M.Organization.create({
      name: 'Northstar Studio · Demo',
      demo: true,
    }),
    passwordHash = await bcrypt.hash(password, 12),
    flows = []
  // These are explicitly authored sample procedures. No provider-generated results are seeded.
  try {
    for (const [
      i,
      [name, role, department, designation, skill, title, tool, actions],
    ] of people.entries()) {
      const email = name.split(' ')[0].toLowerCase() + '@skilltwin.example',
        u = await M.User.create({
          org: org.id,
          name,
          role,
          email,
          password: passwordHash,
          department,
        })
      if (role === 'learner') {
        for (const w of flows.slice(0, 2))
          await M.TrainingModule.create({
            org: org.id,
            owner: w.owner,
            learner: u.id,
            twin: w.twin,
            workflow: w.id,
          })
        continue
      }
      const t = await M.DigitalTwin.create({
        org: org.id,
        owner: u.id,
        name,
        department,
        designation,
        skills: [skill],
        expertise:
          'Maintains the ' +
          department.toLowerCase() +
          ' team’s ' +
          skill.toLowerCase() +
          ' procedures.',
      })
      const scope = { org: org.id, twin: t.id, owner: u.id }
      const steps = actions.map((action, j) => ({
        key: 'step-' + (j + 1),
        title: action,
        instruction:
          action +
          ' in the ' +
          tool.toLowerCase() +
          '. Keep a written record of the check.',
        expected: [
          'The current record is visible.',
          'The record has been checked against its source.',
          'The review has a recorded outcome.',
        ][j],
        mistake: 'Using an earlier reporting period.',
        troubleshooting: 'Confirm the period and repeat the check.',
        choices: ['Discard the record', 'Bypass the review'],
        next: j < actions.length - 1 ? ['step-' + (j + 2)] : [],
      }))
      const body = steps
          .map((s, i) => i + 1 + '. ' + s.instruction + ' ' + s.expected)
          .join('\n'),
        createdAt = new Date(Date.now() - (6 - 2 * i) * day)
      const source = await M.KnowledgeSource.create({
        ...scope,
        title: title + ' guide',
        fileName: title + '.txt',
        kind: 'Note',
        mime: 'text/plain',
        description: 'Human-authored demonstration procedure.',
        body,
        size: Buffer.byteLength(body),
        status: 'published',
        published: true,
        tags: [skill],
        createdAt,
        updatedAt: createdAt,
      })
      for (const step of steps) {
        const text = step.instruction + ' ' + step.expected
        await M.KnowledgeChunk.create({
          ...scope,
          source: source.id,
          text,
          published: true,
          ...(embed ? { embedding: await embedding(text, false, title) } : {}),
        })
      }
      const w = await M.Workflow.create({
        ...scope,
        source: source.id,
        title,
        description:
          'A documented practice procedure for the ' + department + ' team.',
        tools: [tool],
        prerequisites: ['Access to the ' + tool.toLowerCase()],
        steps,
        published: true,
        createdAt: new Date(createdAt.getTime() + 1800000),
      })
      await rebuildGraph(w, t)
      flows.push(w)
    }
    return org
  } catch (e) {
    for (const model of Object.values(M).filter((m) => m !== M.Organization))
      await model.deleteMany({ org: org.id })
    await org.deleteOne()
    throw e
  }
}
