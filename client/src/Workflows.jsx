import React, { useState } from 'react'
import { ReactFlow, Background, Controls, MarkerType } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Plus,
  Workflow as Icon,
  GitBranch,
  ChevronUp,
  ChevronDown,
  Trash2,
  Pencil,
  GraduationCap,
} from 'lucide-react'
import {
  api,
  useApp,
  useData,
  useAction,
  Heading,
  Card,
  Field,
  Button,
  BtnLink,
  State,
  Back,
  Empty,
  Badge,
  Pager,
  SearchBox,
} from './ui'
const split = (s) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
export function Workflows({ training = false }) {
  const { user } = useApp(),
    [page, setPage] = useState(1),
    q = useData('/workflows?page=' + page),
    [term, search] = useState('')
  return (
    <>
      <Heading
        title={training ? 'Training simulator' : 'Workflow library'}
        sub={
          training
            ? 'Practice a published procedure in a guided session or independent assessment.'
            : 'Find documented procedures and review workflows awaiting publication.'
        }
        action={
          !training &&
          user.role !== 'learner' && (
            <BtnLink to="/app/workflows/new">
              <Plus size={16} />
              Create workflow
            </BtnLink>
          )
        }
      />
      <Card>
        <SearchBox
          value={term}
          set={search}
          placeholder="Filter workflows on this page"
        />
        <State query={q}>
          {(rows) => {
            const shown = rows.filter(
              (w) =>
                (!training || w.published) &&
                w.title.toLowerCase().includes(term.toLowerCase()),
            )
            return (
              <>
                {shown.length ? (
                  shown.map((w) => (
                    <Link
                      className="record"
                      key={w._id}
                      to={
                        '/app/' +
                        (training ? 'training/' : 'workflows/') +
                        w._id
                      }
                    >
                      <i className="tile-icon violet">
                        <Icon size={18} />
                      </i>
                      <div>
                        <strong>{w.title}</strong>
                        <small>
                          {w.steps.length} steps · Revision {w.revision}
                        </small>
                      </div>
                      <Badge>{w.published ? 'Published' : 'Draft'}</Badge>
                    </Link>
                  ))
                ) : (
                  <Empty>No matching workflows.</Empty>
                )}
                <Pager page={page} set={setPage} length={rows.length} />
              </>
            )
          }}
        </State>
      </Card>
    </>
  )
}
export function WorkflowDetail() {
  const { id } = useParams(),
    q = useData('/workflows/' + id),
    { user } = useApp(),
    [run, busy] = useAction()
  return (
    <State query={q}>
      {(w) => {
        const write = user.role === 'admin' || user.id === w.owner
        return (
          <>
            <Back to="/app/workflows">Workflow library</Back>
            <Heading
              title={w.title}
              sub={w.description}
              action={<Badge>{w.published ? 'Published' : 'Draft'}</Badge>}
            />
            <Card>
              <div className="actions">
                {write && (
                  <BtnLink secondary to={'/app/workflows/' + id + '/edit'}>
                    <Pencil size={16} />
                    Edit workflow
                  </BtnLink>
                )}
                {write && !w.published && (
                  <Button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await api.post('/workflows/' + id + '/publish')
                        q.reload()
                      }, 'Workflow published')
                    }
                  >
                    Approve and publish
                  </Button>
                )}
                {w.published && (
                  <BtnLink to={'/app/training/' + id}>
                    <GraduationCap size={16} />
                    Practice workflow
                  </BtnLink>
                )}
                {w.source && (
                  <Link to={'/app/library/' + w.source}>Supporting source</Link>
                )}
              </div>
              {w.tools.length > 0 && (
                <p>
                  <b>Tools</b> · {w.tools.join(', ')}
                </p>
              )}
              {w.prerequisites.length > 0 && (
                <p>
                  <b>Prerequisites</b> · {w.prerequisites.join(', ')}
                </p>
              )}
            </Card>
            <Card title="Workflow steps">
              <ol className="steps">
                {w.steps.map((s) => (
                  <li key={s.key}>
                    <h3>{s.title}</h3>
                    <p>{s.instruction}</p>
                    <p>
                      <b>Expected result</b> · {s.expected}
                    </p>
                    {s.mistake && (
                      <p>
                        <b>Common mistake</b> · {s.mistake}
                      </p>
                    )}
                    {s.troubleshooting && (
                      <p>
                        <b>Troubleshooting</b> · {s.troubleshooting}
                      </p>
                    )}
                    {s.next.length > 0 && (
                      <small>
                        Next ·{' '}
                        {s.next
                          .map((k) => w.steps.find((v) => v.key === k)?.title)
                          .join(' / ')}
                      </small>
                    )}
                    {w.source && s.seconds != null && (
                      <a
                        href={
                          '/api/sources/' + w.source + '/file#t=' + s.seconds
                        }
                        target="_blank"
                        rel="noreferrer"
                      >
                        Watch at {s.seconds}s
                      </a>
                    )}
                    {s.frame != null && w.source && (
                      <img
                        className="frame"
                        alt={'Evidence for ' + s.title}
                        src={'/api/sources/' + w.source + '/frames/' + s.frame}
                      />
                    )}
                  </li>
                ))}
              </ol>
            </Card>
            {user.role === 'admin' && w.published && <Assign workflow={id} />}
          </>
        )
      }}
    </State>
  )
}
function Assign({ workflow }) {
  const q = useData('/members?limit=100'),
    [run, busy] = useAction()
  return (
    <Card title="Assign training">
      <State query={q}>
        {(users) => (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const learner = new FormData(e.currentTarget).get('learner')
              run(
                () => api.post('/training/assign', { workflow, learner }),
                'Training assigned',
              )
            }}
          >
            <Field label="Employee">
              <select name="learner">
                {users
                  .filter((u) => u.active)
                  .map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Button disabled={busy}>Assign workflow</Button>
          </form>
        )}
      </State>
    </Card>
  )
}
const fresh = () => ({
  key: crypto.randomUUID(),
  title: 'New step',
  instruction: '',
  expected: '',
  next: [],
  choices: [],
  mistake: '',
  troubleshooting: '',
})
export function Builder() {
  const { id } = useParams(),
    q = useData(id ? '/workflows/' + id : '/twins?limit=100'),
    { user } = useApp()
  return (
    <>
      <Heading
        title={id ? 'Edit workflow' : 'Create workflow'}
        sub="Drag steps to arrange the canvas. Connect a step’s bottom handle to the next step."
      />
      <State query={q}>
        {(data) =>
          id ? (
            <Editor w={data} />
          ) : data.some((t) => user.role === 'admin' || t.owner === user.id) ? (
            <Editor
              twins={data.filter(
                (t) => user.role === 'admin' || t.owner === user.id,
              )}
            />
          ) : (
            <BtnLink to="/app/twins/new">Create a digital twin first</BtnLink>
          )
        }
      </State>
    </>
  )
}
function Editor({ w, twins = [] }) {
  const [steps, set] = useState(w?.steps || [fresh()]),
    [selected, select] = useState(steps[0].key),
    [run, busy] = useAction(),
    nav = useNavigate(),
    s = steps.find((x) => x.key === selected),
    i = steps.indexOf(s)
  function edit(k, v) {
    set((prev) => prev.map((x) => (x.key === selected ? { ...x, [k]: v } : x)))
  }
  function move(offset) {
    const list = [...steps]
    ;[list[i], list[i + offset]] = [list[i + offset], list[i]]
    set(list)
  }
  const edges = steps.flatMap((s) =>
    s.next.map((to) => ({
      id: s.key + '-' + to,
      source: s.key,
      target: to,
      markerEnd: { type: MarkerType.ArrowClosed },
    })),
  )
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const v = Object.fromEntries(new FormData(e.currentTarget))
        run(async () => {
          const invalid = steps.find(
            (x) =>
              !x.title.trim() || !x.instruction.trim() || !x.expected.trim(),
          )
          if (invalid) {
            select(invalid.key)
            throw Error(
              'Fill in the title, instruction, and result for every step',
            )
          }
          const body = {
            ...v,
            steps,
            tools: split(v.tools),
            prerequisites: split(v.prerequisites),
            revision: w?.revision,
          }
          const r = w
            ? await api.put('/workflows/' + w._id, body)
            : await api.post('/workflows', body)
          nav('/app/workflows/' + r.data._id)
        }, 'Draft saved')
      }}
    >
      <Card>
        <div className="form-grid">
          {!w && (
            <Field label="Digital twin">
              <select name="twin">
                {twins.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Workflow title">
            <input name="title" required defaultValue={w?.title} />
          </Field>
          <Field label="Description">
            <textarea name="description" defaultValue={w?.description} />
          </Field>
          <Field label="Tools, separated by commas">
            <input name="tools" defaultValue={w?.tools.join(', ')} />
          </Field>
          <Field label="Prerequisites, separated by commas">
            <input
              name="prerequisites"
              defaultValue={w?.prerequisites.join(', ')}
            />
          </Field>
        </div>
      </Card>
      <div className="columns editor">
        <Card title="Workflow canvas">
          <div className="flow">
            <ReactFlow
              fitView
              nodes={steps.map((x, j) => ({
                id: x.key,
                data: { label: j + 1 + '. ' + x.title },
                position: x.position || {
                  x: (j % 2) * 200,
                  y: Math.floor(j / 2) * 110,
                },
                className: x.key === selected ? 'selected-node' : '',
              }))}
              edges={edges}
              onNodeClick={(_, node) => select(node.id)}
              onNodeDrag={(_, node) =>
                set((prev) =>
                  prev.map((x) =>
                    x.key === node.id ? { ...x, position: node.position } : x,
                  ),
                )
              }
              onEdgeDoubleClick={(_, edge) =>
                set((prev) =>
                  prev.map((x) =>
                    x.key === edge.source
                      ? { ...x, next: x.next.filter((k) => k !== edge.target) }
                      : x,
                  ),
                )
              }
              onConnect={({ source, target }) => {
                if (source !== target)
                  set((prev) =>
                    prev.map((x) =>
                      x.key === source
                        ? { ...x, next: [...new Set([...x.next, target])] }
                        : x,
                    ),
                  )
              }}
            >
              <Background />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              const n = fresh()
              set([...steps, n])
              select(n.key)
            }}
          >
            <Plus size={16} />
            Add step
          </Button>
        </Card>
        <Card title={'Step ' + (i + 1)}>
          <div className="actions">
            <Button
              type="button"
              variant="ghost"
              disabled={i === 0}
              onClick={() => move(-1)}
            >
              Move up
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={i === steps.length - 1}
              onClick={() => move(1)}
            >
              Move down
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={steps.length === 1}
              onClick={() => {
                const list = steps
                  .filter((x) => x.key !== selected)
                  .map((x) => ({
                    ...x,
                    next: x.next.filter((k) => k !== selected),
                  }))
                set(list)
                select(list[0].key)
              }}
            >
              Remove
            </Button>
          </div>
          {[
            ['title', 'Action title'],
            ['instruction', 'Instruction'],
            ['expected', 'Expected result'],
            ['mistake', 'Common mistake'],
            ['troubleshooting', 'Troubleshooting'],
          ].map(([k, l]) => (
            <Field label={l} key={k}>
              <textarea
                rows={k === 'instruction' ? 3 : 1}
                value={s[k] || ''}
                onChange={(e) => edit(k, e.target.value)}
              />
            </Field>
          ))}
          <Field label="Alternative actions for assessment (one per line)">
            <textarea
              value={s.choices.join('\n')}
              onChange={(e) => edit('choices', e.target.value.split('\n'))}
            />
          </Field>
          <Field label="Next steps">
            <select
              multiple
              value={s.next}
              onChange={(e) =>
                edit(
                  'next',
                  Array.from(e.target.selectedOptions, (o) => o.value),
                )
              }
            >
              {steps
                .filter((x) => x.key !== s.key)
                .map((x) => (
                  <option key={x.key} value={x.key}>
                    {x.title}
                  </option>
                ))}
            </select>
          </Field>
        </Card>
      </div>
      <Button disabled={busy}>Save draft</Button>
    </form>
  )
}
export function Graph() {
  const q = useData('/graph'),
    [params] = useSearchParams(),
    [selected, select] = useState(null),
    [term, search] = useState('')
  return (
    <>
      <Heading
        title="Knowledge graph"
        sub="Explore relationships between people, evidence, tools, and published processes."
      />
      <Card>
        <SearchBox
          value={term}
          set={search}
          placeholder="Find a node by name"
        />
        <State query={q}>
          {(d) => {
            const records = d.nodes.filter(
                (n) => !params.get('twin') || n.twin === params.get('twin'),
              ),
              all = new Map(records.map((n) => [n.key, n])),
              matches = new Set(
                records
                  .filter((n) =>
                    n.label.toLowerCase().includes(term.toLowerCase()),
                  )
                  .map((n) => n.key),
              ),
              shown = new Set(matches)
            const edges = d.edges.filter(
              (e) =>
                all.has(e.from) &&
                all.has(e.to) &&
                (!params.get('twin') || e.twin === params.get('twin')) &&
                (matches.has(e.from) || matches.has(e.to)),
            )
            for (const e of edges) {
              shown.add(e.from)
              shown.add(e.to)
            }
            const groups = new Map(),
              selectedRows = records.filter((n) => n.key === selected),
              kinds = [
                'Department',
                'Employee',
                'Skill',
                'Workflow',
                'Document',
                'Application',
                'Task',
              ]
            return shown.size ? (
              <>
                <div className="flow tall">
                  <ReactFlow
                    key={params.get('twin') || 'organization'}
                    fitView
                    minZoom={0.05}
                    nodes={[...shown].map((key) => {
                      const n = all.get(key),
                        col = kinds.indexOf(n.kind),
                        row = groups.get(col) || 0
                      groups.set(col, row + 1)
                      return {
                        id: key,
                        position: { x: col * 220, y: row * 90 },
                        data: { label: n.label },
                        className: 'graph-' + n.kind,
                      }
                    })}
                    edges={edges.map((e) => ({
                      id: e._id,
                      source: e.from,
                      target: e.to,
                      label: e.label,
                    }))}
                    nodesDraggable={false}
                    nodesConnectable={false}
                    onNodeClick={(_, n) => select(n.id)}
                  >
                    <Background />
                    <Controls />
                  </ReactFlow>
                </div>
                {selectedRows.length > 0 && (
                  <div className="detail-list">
                    <Badge>{selectedRows[0].kind}</Badge>
                    <h3>{selectedRows[0].label}</h3>
                    {selectedRows.map((n) => (
                      <div className="simple-row" key={n._id}>
                        <Link to={'/app/workflows/' + n.workflow}>
                          {records.find(
                            (f) =>
                              f.workflow === n.workflow &&
                              f.kind === 'Workflow',
                          )?.label || 'Supporting workflow'}
                        </Link>
                        {n.source && (
                          <Link to={'/app/library/' + n.source}>
                            View source
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <Empty>
                No matching nodes. Publish a workflow to build its graph.
              </Empty>
            )
          }}
        </State>
      </Card>
    </>
  )
}
