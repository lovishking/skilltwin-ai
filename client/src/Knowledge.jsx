import React, { useEffect, useState, useRef } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { io } from 'socket.io-client'
import {
  UploadCloud,
  Plus,
  Video,
  FileText,
  Square,
  Pause,
  Play,
  Mic,
  Monitor,
  MessageSquare,
  Workflow as Flow,
  UserRound,
  Trash2,
} from 'lucide-react'
import {
  Heading,
  Card,
  Field,
  Button,
  BtnLink,
  Back,
  State,
  Empty,
  SearchBox,
  Pager,
  Badge,
  api,
  useApp,
  useAction,
  useData,
  initials,
  date,
} from './ui'
import { SourceRows } from './SourceRows'
const csv = (s) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
function EditNote({ source, reload }) {
  const [text, setText] = useState(null),
    [run, busy] = useAction()
  return (
    <Card title="Written instructions">
      {text === null ? (
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() =>
            run(async () =>
              setText(
                (
                  await api.get('/sources/' + source._id + '/file', {
                    responseType: 'text',
                    transformResponse: [(v) => v],
                  })
                ).data,
              ),
            )
          }
        >
          Edit note
        </Button>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            run(async () => {
              await api.put('/sources/' + source._id + '/note', {
                body: text,
                revision: source.ingestRevision || 1,
              })
              setText(null)
              reload()
            }, 'Revision submitted for processing')
          }}
        >
          <Field label="Revised instructions">
            <textarea
              rows={8}
              maxLength={120000}
              required
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
          <p>
            Saving withdraws this source from published knowledge until the
            revision is reviewed.
          </p>
          <div className="actions">
            <Button disabled={busy}>Save and reprocess</Button>
            <Button
              variant="secondary"
              type="button"
              onClick={() => setText(null)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Card>
  )
}
export function TwinDirectory() {
  const { user } = useApp(),
    [term, search] = useState(''),
    [page, pageTo] = useState(1),
    q = useData('/twins?page=' + page)
  return (
    <>
      <Heading
        title="Digital twin directory"
        sub="Explore the people behind your organization’s documented knowledge."
        action={
          user.role !== 'learner' && (
            <BtnLink to="/app/twins/new">
              <Plus size={16} />
              Create twin
            </BtnLink>
          )
        }
      />
      <SearchBox
        value={term}
        set={search}
        placeholder="Filter this page by name, skill, or department"
      />
      <State query={q}>
        {(ts) => {
          const list = ts.filter((t) =>
            [t.name, t.department, ...t.skills]
              .join(' ')
              .toLowerCase()
              .includes(term.toLowerCase()),
          )
          return (
            <>
              <div className="directory">
                {list.map((t) => (
                  <Link
                    className="person-card"
                    to={'/app/twins/' + t._id}
                    key={t._id}
                  >
                    <span className="avatar large">{initials(t.name)}</span>
                    <span className="dept">{t.department}</span>
                    <h2>{t.name}</h2>
                    <p>{t.designation}</p>
                    <p>{t.expertise}</p>
                    <div className="tags">
                      {t.skills.map((s) => (
                        <Badge key={s}>{s}</Badge>
                      ))}
                    </div>
                  </Link>
                ))}
              </div>
              {!list.length && (
                <Empty>
                  No matching twins. Create a contributor profile to get
                  started.
                </Empty>
              )}
              <Pager page={page} set={pageTo} length={ts.length} />
            </>
          )
        }}
      </State>
    </>
  )
}
export function TwinForm() {
  const { id } = useParams(),
    { user } = useApp(),
    q = useData(id ? '/twins/' + id : null),
    m = useData(user.role === 'admin' ? '/members?limit=100' : null)
  return (
    <>
      <Heading title={id ? 'Edit digital twin' : 'Create a digital twin'} />
      {id ? (
        <State query={q}>
          {(d) => <TwinFields t={d.twin} members={m.data || []} />}
        </State>
      ) : (
        <TwinFields members={m.data || []} />
      )}
    </>
  )
}
function TwinFields({ t = {}, members }) {
  const nav = useNavigate(),
    { user } = useApp(),
    [run, busy] = useAction(),
    [restricted, setRestricted] = useState(t.visibility === 'restricted')
  return (
    <Card>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget),
            v = Object.fromEntries(fd)
          v.skills = csv(v.skills)
          v.visibility = restricted ? 'restricted' : 'organization'
          v.readers = restricted ? fd.getAll('reader') : []
          if (user.role !== 'admin' && restricted)
            v.readers = csv(v.readerIds || '')
          run(async () => {
            const r = t._id
              ? await api.patch('/twins/' + t._id, v)
              : await api.post('/twins', v)
            nav('/app/twins/' + r.data._id)
          }, 'Twin saved')
        }}
      >
        {user.role === 'admin' && !t._id && (
          <Field label="Contributor">
            <select name="owner" defaultValue={user.id}>
              <option value={user.id}>{user.name}</option>
              {members
                .filter(
                  (u) => u.active && u.role !== 'learner' && u._id !== user.id,
                )
                .map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name}
                  </option>
                ))}
            </select>
          </Field>
        )}
        {[
          ['Designation', 'designation'],
          ['Department', 'department'],
          ['Skills, separated by commas', 'skills'],
        ].map(([l, n]) => (
          <Field key={n} label={l}>
            <input
              name={n}
              required
              defaultValue={Array.isArray(t[n]) ? t[n].join(', ') : t[n] || ''}
            />
          </Field>
        ))}
        <Field label="Professional expertise">
          <textarea name="expertise" defaultValue={t.expertise} />
        </Field>
        <label className="check">
          <input
            type="checkbox"
            checked={restricted}
            onChange={(e) => setRestricted(e.target.checked)}
          />
          Restrict access to selected employees
        </label>
        {restricted &&
          (user.role === 'admin' ? (
            <Field label="Authorized readers">
              <select name="reader" multiple defaultValue={t.readers || []}>
                {members
                  .filter((u) => u.active)
                  .map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name}
                    </option>
                  ))}
              </select>
            </Field>
          ) : (
            <Field label="Authorized employee IDs, separated by commas">
              <input
                name="readerIds"
                defaultValue={(t.readers || []).join(', ')}
              />
            </Field>
          ))}
        <Button disabled={busy}>Save twin</Button>
      </form>
    </Card>
  )
}
export function TwinProfile() {
  const { id } = useParams(),
    q = useData('/twins/' + id),
    { user } = useApp()
  return (
    <State query={q}>
      {({ twin: t, sources, workflows }) => (
        <>
          <Back to="/app/twins">Digital twins</Back>
          <Heading
            title={t.name}
            sub={t.designation + ' · ' + t.department}
            action={
              <BtnLink to={'/app/chat/' + id}>
                <MessageSquare size={16} />
                Ask this twin
              </BtnLink>
            }
          />
          <Card
            title="Professional expertise"
            action={
              (user.role === 'admin' || user.id === t.owner) && (
                <Link to={'/app/twins/' + id + '/edit'}>Edit profile</Link>
              )
            }
          >
            <p>{t.expertise}</p>
            <div className="tags">
              {t.skills.map((s) => (
                <Badge key={s}>{s}</Badge>
              ))}
            </div>
            <p>
              {sources.filter((s) => s.published).length} published sources ·{' '}
              {workflows.filter((w) => w.published).length} published workflows
            </p>
          </Card>
          <div className="columns">
            <Card title="Knowledge sources">
              <SourceRows items={sources} />
            </Card>
            <Card title="Workflows">
              {workflows.length ? (
                workflows.map((w) => (
                  <Link
                    className="simple-row"
                    to={'/app/workflows/' + w._id}
                    key={w._id}
                  >
                    {w.title}
                    <Badge>{w.published ? 'Published' : 'Draft'}</Badge>
                  </Link>
                ))
              ) : (
                <Empty>No workflows yet.</Empty>
              )}
              <Link to={'/app/graph?twin=' + id}>Explore knowledge graph</Link>
            </Card>
          </div>
        </>
      )}
    </State>
  )
}
export function Upload({ recording = false }) {
  const q = useData('/twins?limit=100'),
    { user } = useApp()
  return (
    <>
      <Heading
        title={recording ? 'Recording studio' : 'Add knowledge'}
        sub={
          recording
            ? 'Record a screen, window, or browser tab with your permission.'
            : 'Give your twin a source to extract, review, and publish.'
        }
      />
      <State query={q}>
        {(ts) => {
          const mine = ts.filter(
            (t) => user.role === 'admin' || t.owner === user.id,
          )
          return mine.length ? (
            <Composer twins={mine} recording={recording} />
          ) : (
            <Card>
              <Empty>Create a digital twin before adding knowledge.</Empty>
              <BtnLink to="/app/twins/new">Create twin</BtnLink>
            </Card>
          )
        }}
      </State>
    </>
  )
}
function Composer({ twins, recording }) {
  const nav = useNavigate(),
    [run, busy] = useAction(),
    [file, setFile] = useState(null),
    [mode, setMode] = useState('file'),
    [drag, setDrag] = useState(false)
  const pick = useRef()
  return (
    <Card>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          run(async () => {
            if (mode === 'file' || recording) {
              if (!file) throw Error('Choose a file or finish a recording')
              data.set('file', file)
              data.delete('body')
            }
            if (recording) data.set('recorded', 'true')
            const r = await api.post('/sources', data)
            nav('/app/library/' + r.data._id)
          }, 'Source saved')
        }}
      >
        {recording ? (
          <Recorder onFile={setFile} />
        ) : (
          <>
            <div className="tabs">
              {[
                ['file', 'Upload a file'],
                ['note', 'Write instructions'],
              ].map(([key, label]) => (
                <button
                  type="button"
                  className={key === mode ? 'active' : ''}
                  key={key}
                  onClick={() => setMode(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            {mode === 'file' ? (
              <>
                <button
                  type="button"
                  className={'drop ' + (drag ? 'drag' : '')}
                  onClick={() => pick.current.click()}
                  onDragOver={(e) => {
                    e.preventDefault()
                    setDrag(true)
                  }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setDrag(false)
                    setFile(e.dataTransfer.files[0])
                  }}
                >
                  <UploadCloud size={32} />
                  <strong>
                    {file?.name || 'Choose a file or drop it here'}
                  </strong>
                  <small>
                    PDF, DOCX, text, Markdown, images, MP4, or WebM · 100 MB
                    maximum
                  </small>
                </button>
                <input
                  ref={pick}
                  type="file"
                  hidden
                  accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp,.mp4,.webm"
                  onChange={(e) => setFile(e.target.files[0])}
                />
              </>
            ) : (
              <Field label="Written instructions">
                <textarea name="body" required rows="8" maxLength={120000} />
              </Field>
            )}
          </>
        )}
        <Field label="Digital twin">
          <select name="twin">
            {twins.map((t) => (
              <option value={t._id} key={t._id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Source title">
          <input name="title" required maxLength={200} />
        </Field>
        <Field label="Description">
          <textarea name="description" rows="2" />
        </Field>
        <Button disabled={busy}>
          <UploadCloud size={16} />
          {busy ? 'Uploading…' : 'Upload for processing'}
        </Button>
      </form>
    </Card>
  )
}
function Recorder({ onFile }) {
  const [mic, setMic] = useState(false),
    [state, setState] = useState('idle'),
    [sec, setSec] = useState(0),
    [url, setUrl] = useState(''),
    [error, setError] = useState('')
  const ref = useRef({ streams: [], rec: null, alive: true }),
    preview = useRef()
  useEffect(() => {
    const r = ref.current
    r.alive = true
    return () => {
      r.alive = false
      if (r.rec?.state === 'recording' || r.rec?.state === 'paused')
        r.rec.stop()
      r.streams.forEach((s) => s.getTracks().forEach((t) => t.stop()))
    }
  }, [])
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  useEffect(() => {
    if (state !== 'recording') return
    const id = setInterval(() => setSec((s) => s + 1), 1000)
    return () => clearInterval(id)
  }, [state])
  async function start() {
    const r = ref.current
    setError('')
    setState('requesting')
    try {
      if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder)
        throw Error(
          'Screen capture requires a supported browser on HTTPS or localhost.',
        )
      const screen = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      })
      r.streams = [screen]
      let tracks = screen.getVideoTracks()
      if (mic) {
        const m = await navigator.mediaDevices.getUserMedia({ audio: true })
        r.streams.push(m)
        tracks = [...tracks, ...m.getAudioTracks()]
      }
      if (!r.alive) {
        r.streams.forEach((s) => s.getTracks().forEach((t) => t.stop()))
        return
      }
      const stream = new MediaStream(tracks),
        mime = ['video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4'].find(
          (s) => MediaRecorder.isTypeSupported(s),
        )
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : {})
      r.rec = rec
      const chunks = []
      let bytes = 0
      rec.ondataavailable = (e) => {
        chunks.push(e.data)
        bytes += e.data.size
        if (bytes >= 98 * 1024 * 1024 && rec.state === 'recording') rec.stop()
      }
      rec.onstop = () => {
        r.streams.forEach((s) => s.getTracks().forEach((t) => t.stop()))
        if (!r.alive) return
        const ext = rec.mimeType.includes('mp4') ? 'mp4' : 'webm',
          f = new File(chunks, 'demonstration.' + ext, { type: rec.mimeType })
        onFile(f)
        setUrl(URL.createObjectURL(f))
        setState('ready')
      }
      screen.getVideoTracks()[0].onended = () => {
        if (rec.state !== 'inactive') rec.stop()
      }
      setUrl('')
      onFile(null)
      setSec(0)
      rec.start(1000)
      setState('recording')
      preview.current.srcObject = stream
    } catch (e) {
      r.streams.forEach((s) => s.getTracks().forEach((t) => t.stop()))
      setError(e.message)
      setState('idle')
    }
  }
  return (
    <div className="recorder">
      <div className="screen">
        {url ? (
          <video controls src={url} />
        ) : (
          <>
            <video
              ref={preview}
              autoPlay
              muted
              hidden={!['recording', 'paused'].includes(state)}
            />
            {['idle', 'requesting'].includes(state) && <Monitor size={48} />}
          </>
        )}
      </div>
      <div className="actions">
        <label className="check">
          <input
            type="checkbox"
            checked={mic}
            disabled={['recording', 'paused', 'requesting'].includes(state)}
            onChange={(e) => setMic(e.target.checked)}
          />
          <Mic size={16} /> Microphone
        </label>
        <b>
          {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}
        </b>
        {['recording', 'paused'].includes(state) ? (
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                if (state === 'paused') {
                  ref.current.rec.resume()
                  setState('recording')
                } else {
                  ref.current.rec.pause()
                  setState('paused')
                }
              }}
            >
              {state === 'paused' ? 'Resume' : 'Pause'}
            </Button>
            <Button type="button" onClick={() => ref.current.rec.stop()}>
              <Square size={14} />
              Stop
            </Button>
          </>
        ) : (
          <Button
            type="button"
            disabled={state === 'requesting'}
            onClick={start}
          >
            <Video size={16} />
            {url ? 'Record again' : 'Start recording'}
          </Button>
        )}
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  )
}
export function Library() {
  const { user } = useApp(),
    [term, search] = useState(''),
    [page, pageTo] = useState(1),
    q = useData('/sources?page=' + page)
  return (
    <>
      <Heading
        title="Knowledge library"
        sub="Documents, recordings, and instructions available to you."
        action={
          user.role !== 'learner' && (
            <BtnLink to="/app/upload">
              <Plus size={16} />
              Add knowledge
            </BtnLink>
          )
        }
      />
      <Card>
        <SearchBox
          value={term}
          set={search}
          placeholder="Filter sources on this page"
        />
        <State query={q}>
          {(rows) => (
            <>
              <SourceRows
                items={rows.filter((s) =>
                  (s.title + ' ' + s.kind + ' ' + s.status)
                    .toLowerCase()
                    .includes(term.toLowerCase()),
                )}
              />
              <Pager page={page} set={pageTo} length={rows.length} />
            </>
          )}
        </State>
      </Card>
    </>
  )
}
export function SourceDetail() {
  const { id } = useParams(),
    q = useData('/sources/' + id),
    { user } = useApp(),
    [run, busy] = useAction(),
    nav = useNavigate()
  const status = q.data?.source.status
  useEffect(() => {
    if (!['processing', 'queued'].includes(status)) return
    const sock = io(),
      update = (e) => {
        if (e.source === id) q.reload()
      }
    sock.on('source:status', update)
    const interval = setInterval(q.reload, 8000)
    return () => {
      sock.disconnect()
      clearInterval(interval)
    }
  }, [status, id, q.reload])
  return (
    <State query={q}>
      {({ source: s, job, chunks, workflows }) => {
        const write = user.role === 'admin' || user.id === s.owner
        return (
          <>
            <Back to="/app/library">Knowledge library</Back>
            <Heading
              title={s.title}
              sub={s.fileName + ' · ' + date(s.createdAt)}
              action={<Badge>{s.status}</Badge>}
            />
            <Card title="Source review">
              <p>{s.description || s.summary}</p>
              {job && (
                <>
                  <progress value={job.percent} max="100" />
                  <p>
                    {job.detail} · {job.percent}%
                  </p>
                </>
              )}
              {s.flags.length > 0 && (
                <p className="error">
                  Publication blocked. Redact and re-upload the source. Detected{' '}
                  {s.flags.join(', ')}.
                </p>
              )}
              <div className="actions">
                <a
                  className="btn secondary"
                  target="_blank"
                  rel="noreferrer"
                  href={'/api/sources/' + id + '/file'}
                >
                  Open original
                </a>
                {write && s.status === 'review' && (
                  <Button
                    disabled={busy || !!s.flags.length}
                    onClick={() =>
                      run(async () => {
                        await api.post('/sources/' + id + '/publish')
                        q.reload()
                      }, 'Source published')
                    }
                  >
                    Approve and publish
                  </Button>
                )}
                {write && s.status === 'failed' && (
                  <Button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await api.post('/sources/' + id + '/retry')
                        q.reload()
                      }, 'Retry requested')
                    }
                  >
                    Retry processing
                  </Button>
                )}
                {write && (
                  <Button
                    variant="danger"
                    disabled={busy || status === 'processing'}
                    onClick={() => {
                      if (
                        window.confirm(
                          'Delete this source, its embeddings, workflows, and linked training records?',
                        )
                      )
                        run(async () => {
                          await api.delete('/sources/' + id)
                          nav('/app/library')
                        }, 'Source deleted')
                    }}
                  >
                    <Trash2 size={15} /> Delete
                  </Button>
                )}
              </div>
            </Card>
            {write &&
              s.kind === 'Note' &&
              ['review', 'published', 'failed'].includes(s.status) && (
                <EditNote source={s} reload={q.reload} />
              )}{' '}
            {s.kind === 'Video' && (
              <Card title="Recording">
                <video controls src={'/api/sources/' + id + '/file'} />
              </Card>
            )}
            {workflows.length > 0 && (
              <Card title="Extracted workflows">
                {workflows.map((w) => (
                  <Link
                    key={w._id}
                    className="simple-row"
                    to={'/app/workflows/' + w._id}
                  >
                    {w.title}
                    <Badge>{w.published ? 'Published' : 'Draft'}</Badge>
                  </Link>
                ))}
              </Card>
            )}
            <Card title="Extracted evidence">
              {chunks.length ? (
                chunks.map((c, i) => (
                  <article className="evidence" key={c._id}>
                    <small>
                      {c.page
                        ? 'Page ' + c.page
                        : c.seconds != null
                          ? c.seconds + ' seconds'
                          : 'Passage ' + (i + 1)}
                    </small>
                    <p>{c.text}</p>
                  </article>
                ))
              ) : (
                <Empty>No extracted passages yet.</Empty>
              )}
            </Card>
          </>
        )
      }}
    </State>
  )
}
