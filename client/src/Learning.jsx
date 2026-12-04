import React, { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Send,
  MessageSquare,
  Plus,
  BookOpen,
  GraduationCap,
  CheckCircle2,
  Lightbulb,
  Printer,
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
  date,
} from './ui'
export function Chat() {
  const { id } = useParams(),
    q = useData('/twins?limit=100'),
    nav = useNavigate()
  return (
    <>
      <Heading
        title="Twin assistant"
        sub="Ask a question about a contributor’s published professional knowledge."
      />
      <State query={q}>
        {(ts) =>
          ts.length ? (
            <>
              <Field label="Knowledge twin">
                <select
                  value={id || ''}
                  onChange={(e) => nav('/app/chat/' + e.target.value)}
                >
                  <option value="">Choose a twin</option>
                  {ts.map((t) => (
                    <option value={t._id} key={t._id}>
                      {t.name} · {t.department}
                    </option>
                  ))}
                </select>
              </Field>
              {id && <Conversation key={id} id={id} />}
            </>
          ) : (
            <Empty>No digital twins are available yet.</Empty>
          )
        }
      </State>
    </>
  )
}
function Conversation({ id }) {
  const history = useData('/chat/' + id),
    [session, choose] = useState(''),
    messages = useData(session ? '/chat/' + id + '/' + session : null),
    [question, ask] = useState(''),
    [run, busy] = useAction()
  return (
    <div className="chat-grid">
      <Card title="Conversations">
        <Button
          disabled={busy}
          variant="secondary"
          onClick={() => {
            choose('')
            ask('')
          }}
        >
          <Plus size={15} />
          New conversation
        </Button>
        <State query={history}>
          {(rows) =>
            rows.map((s) => (
              <button
                key={s._id}
                className={'thread ' + (session === s._id ? 'selected' : '')}
                disabled={busy}
                onClick={() => choose(s._id)}
              >
                {s.title}
              </button>
            ))
          }
        </State>
      </Card>
      <Card title="Ask this twin">
        <div className="messages" aria-live="polite">
          {session ? (
            <State query={messages}>
              {(rows) =>
                rows.map((m) => (
                  <article className={'bubble ' + m.role} key={m._id}>
                    <small>
                      {m.role === 'user' ? 'You' : 'Twin assistant'}
                    </small>
                    <p>{m.text}</p>
                    {m.citations?.map((c, i) => (
                      <div className="citation" key={i}>
                        <a
                          target="_blank"
                          rel="noreferrer"
                          href={
                            c.workflow
                              ? '/app/workflows/' + c.workflow
                              : '/api/sources/' +
                                c.source +
                                '/file' +
                                (c.seconds != null
                                  ? '#t=' + c.seconds
                                  : c.page
                                    ? '#page=' + c.page
                                    : '')
                          }
                        >
                          {c.title}
                          {c.seconds != null
                            ? ' · ' + c.seconds + 's'
                            : c.page
                              ? ' · p. ' + c.page
                              : ''}
                        </a>
                        {c.frame != null && (
                          <img
                            src={
                              '/api/sources/' + c.source + '/frames/' + c.frame
                            }
                            alt={'Supporting frame from ' + c.title}
                          />
                        )}
                      </div>
                    ))}
                  </article>
                ))
              }
            </State>
          ) : (
            <Empty>
              Start a conversation with a question about this twin’s work.
            </Empty>
          )}
          {busy && <p role="status">Searching published evidence…</p>}
        </div>
        <form
          className="compose"
          onSubmit={(e) => {
            e.preventDefault()
            run(async () => {
              const r = await api.post('/chat/' + id, {
                question,
                ...(session ? { session } : {}),
              })
              ask('')
              if (session) messages.reload()
              choose(r.data.session)
              history.reload()
            })
          }}
        >
          <textarea
            required
            minLength={2}
            maxLength={2000}
            placeholder="Ask about a documented procedure…"
            aria-label="Question"
            value={question}
            onChange={(e) => ask(e.target.value)}
          />
          <Button disabled={busy || question.trim().length < 2}>
            <Send size={16} />
            Send
          </Button>
        </form>
      </Card>
    </div>
  )
}
export function Training() {
  const { id } = useParams(),
    q = useData('/workflows/' + id),
    nav = useNavigate(),
    [run, busy] = useAction()
  return (
    <State query={q}>
      {(w) => (
        <>
          <Back to="/app/training">Training simulator</Back>
          <Heading title={w.title} sub={w.description} />
          <Card title="Choose a training mode">
            <p>
              {w.steps.length} steps · Revision {w.revision} · Simulated actions
              only
            </p>
            <div className="directory">
              {[
                [
                  'guided',
                  'Guided practice',
                  'Follow the instructions, request hints, and get feedback after each action.',
                ],
                [
                  'assessment',
                  'Independent assessment',
                  'Choose each action independently and receive a score and completion record.',
                ],
              ].map(([key, title, desc]) => (
                <div className="person-card" key={key}>
                  <GraduationCap />
                  <h2>{title}</h2>
                  <p>{desc}</p>
                  <Button
                    disabled={busy || !w.published}
                    onClick={() =>
                      run(async () => {
                        const r = await api.post('/training/start', {
                          workflow: id,
                          mode: key,
                        })
                        nav('/app/attempt/' + r.data.id)
                      })
                    }
                  >
                    Start {key === 'guided' ? 'practice' : 'assessment'}
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </State>
  )
}
export function Attempt() {
  const { id } = useParams(),
    q = useData('/training/attempts/' + id)
  return <State query={q}>{(a) => <Practice initial={a} />}</State>
}
function Practice({ initial }) {
  const [a, set] = useState(initial),
    [hint, setHint] = useState(''),
    [run, busy] = useAction(),
    { user, organization } = useApp(),
    wf = useData('/workflows/' + a.workflow)
  if (a.complete)
    return (
      <>
        <Heading
          title={
            a.mode === 'assessment'
              ? 'Assessment complete'
              : 'Practice complete'
          }
          action={
            <BtnLink secondary to="/app/progress">
              Learning progress
            </BtnLink>
          }
        />
        <Card className="certificate">
          <GraduationCap size={42} />
          <h2>Certificate of completion</h2>
          <p>{organization.name}</p>
          <h1>{user.name}</h1>
          <p>
            Completed{' '}
            {a.mode === 'assessment' ? 'the assessment' : 'guided practice'} for
          </p>
          <h2>{wf.data?.title || 'Workflow training'}</h2>
          <strong>
            {a.score}% · Revision {a.revision}
          </strong>
          <small>
            {date(a.finishedAt)} · Record {a.id}
          </small>
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer size={15} />
            Print certificate
          </Button>
        </Card>
        <Card title="Your feedback">
          {a.feedback.map((f, i) => (
            <div className="evidence" key={i}>
              <Badge>{f.correct ? 'Correct' : 'Review'}</Badge>
              <h3>{f.expected}</h3>
              <p>
                You selected “{f.selected}”. {f.advice}
              </p>
            </div>
          ))}
        </Card>
      </>
    )
  const task = a.task
  return (
    <>
      <Heading
        title={wf.data?.title || 'Workflow practice'}
        sub={
          a.mode === 'assessment' ? 'Independent assessment' : 'Guided practice'
        }
      />
      <Card
        title={'Step ' + task.number + ' of ' + task.total}
        action={<Badge>Sandbox</Badge>}
      >
        <progress value={task.number - 1} max={task.total} />
        {a.lastFeedback && <p role="status">{a.lastFeedback}</p>}
        <h2>{task.scenario}</h2>
        {task.guide && <p>{task.guide}</p>}
        <h3>Which action should you take?</h3>
        <div className="choices">
          {task.choices.map((c) => (
            <Button
              key={c}
              variant="secondary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const r = await api.post(
                    '/training/attempts/' + a.id + '/answer',
                    { number: task.number, choice: c },
                  )
                  set(r.data)
                  setHint('')
                })
              }
            >
              {c}
            </Button>
          ))}
        </div>
        {a.mode === 'guided' && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() =>
              run(async () =>
                setHint(
                  (await api.post('/training/attempts/' + a.id + '/hint')).data
                    .hint,
                ),
              )
            }
          >
            <Lightbulb size={16} />
            Request hint
          </Button>
        )}
        {hint && <p>{hint}</p>}
      </Card>
    </>
  )
}
export function Progress() {
  const q = useData('/progress')
  return (
    <>
      <Heading
        title="Learning progress"
        sub="Your assigned training, assessment scores, and practice history."
      />
      <State query={q}>
        {(d) => (
          <>
            <Card title="Assigned training">
              {d.modules.length ? (
                d.modules.map(
                  (m) =>
                    m.workflow && (
                      <Link
                        key={m._id}
                        className="simple-row"
                        to={'/app/training/' + m.workflow._id}
                      >
                        {m.workflow.title}
                        <Badge>
                          {d.progress.some(
                            (p) => p.workflow?._id === m.workflow._id,
                          )
                            ? 'Completed'
                            : 'Assigned'}
                        </Badge>
                      </Link>
                    ),
                )
              ) : (
                <Empty>No training assigned yet.</Empty>
              )}
            </Card>
            <Card title="Assessment scores">
              {d.progress.length ? (
                d.progress.map((p) => (
                  <div className="simple-row" key={p._id}>
                    {p.workflow?.title}
                    <b>{p.bestScore}% best score</b>
                  </div>
                ))
              ) : (
                <Empty>Complete an assessment to see your score.</Empty>
              )}
            </Card>
            <Card title="Training history">
              {d.attempts.length ? (
                d.attempts.map((a) => (
                  <Link
                    className="simple-row"
                    to={'/app/attempt/' + a._id}
                    key={a._id}
                  >
                    <div>
                      <strong>
                        {a.mode === 'assessment'
                          ? 'Assessment'
                          : 'Guided practice'}
                      </strong>
                      <small>{date(a.createdAt)}</small>
                    </div>
                    <Badge>{a.complete ? a.score + '%' : 'Resume'}</Badge>
                  </Link>
                ))
              ) : (
                <Empty>No training sessions yet.</Empty>
              )}
            </Card>
          </>
        )}
      </State>
    </>
  )
}
