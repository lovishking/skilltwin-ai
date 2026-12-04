import React, { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import {
  Plus,
  UserRound,
  UsersRound,
  Bell,
  Settings,
  Database,
  Building2,
} from 'lucide-react'
import {
  api,
  useApp,
  useData,
  State,
  useAction,
  Heading,
  Card,
  Back,
  BtnLink,
  Button,
  Field,
  SearchBox,
  Empty,
  Badge,
  initials,
  Pager,
  date,
} from './ui'
export function Onboard() {
  return (
    <>
      <Heading
        title="Set up your organization"
        sub="Start with the people and knowledge your workspace will hold."
      />
      <div className="feature-grid">
        {[
          [
            UsersRound,
            'Add employees',
            'Create contributor and learner accounts.',
            '/app/employees',
          ],
          [
            UserRound,
            'Create a twin',
            'Document a contributor’s area of expertise.',
            '/app/twins/new',
          ],
          [
            Database,
            'Add a source',
            'Capture instructions for review.',
            '/app/upload',
          ],
        ].map(([Icon, t, d, to]) => (
          <Card key={t}>
            <Icon />
            <h2>{t}</h2>
            <p>{d}</p>
            <BtnLink secondary to={to}>
              {t}
            </BtnLink>
          </Card>
        ))}
      </div>
      <BtnLink to="/app">Go to dashboard</BtnLink>
    </>
  )
}
export function Employees() {
  const [page, setPage] = useState(1),
    q = useData('/members?page=' + page),
    [adding, add] = useState(false),
    [run, busy] = useAction(),
    [term, search] = useState('')
  return (
    <>
      <Heading
        title="Employee management"
        sub="Manage team roles and workspace access."
        action={
          <Button onClick={() => add(!adding)}>
            <Plus size={16} />
            {adding ? 'Close form' : 'Add employee'}
          </Button>
        }
      />
      {adding && (
        <Card title="New employee">
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault()
              const v = Object.fromEntries(new FormData(e.currentTarget))
              run(async () => {
                await api.post('/members', v)
                add(false)
                q.reload()
              }, 'Employee added')
            }}
          >
            {[
              ['Name', 'name', 'text'],
              ['Work email', 'email', 'email'],
              ['Department', 'department', 'text'],
              ['Initial password', 'password', 'password'],
            ].map(([l, n, t]) => (
              <Field label={l} key={n}>
                <input
                  name={n}
                  type={t}
                  minLength={n === 'password' ? 12 : 1}
                  required
                />
              </Field>
            ))}
            <Field label="Role">
              <select name="role">
                <option>learner</option>
                <option>contributor</option>
                <option>admin</option>
              </select>
            </Field>
            <Button disabled={busy}>Create employee</Button>
          </form>
        </Card>
      )}
      <Card>
        <SearchBox
          value={term}
          set={search}
          placeholder="Filter this page by name or email"
        />
        <State query={q}>
          {(rows) => (
            <>
              {rows
                .filter((u) =>
                  (u.name + u.email).toLowerCase().includes(term.toLowerCase()),
                )
                .map((u) => (
                  <MemberRow key={u._id} u={u} reload={q.reload} />
                ))}
              <Pager page={page} set={setPage} length={rows.length} />
            </>
          )}
        </State>
      </Card>
    </>
  )
}
function MemberRow({ u, reload }) {
  const { user } = useApp(),
    [run, busy] = useAction()
  const update = (v) =>
    run(async () => {
      await api.patch('/members/' + u._id, v)
      reload()
    }, 'Member updated')
  return (
    <div className="member-row">
      <i className="avatar">{initials(u.name)}</i>
      <div>
        <strong>{u.name}</strong>
        <small>
          {u.email} · {u.department}
        </small>
      </div>
      <select
        aria-label={'Role for ' + u.name}
        disabled={busy || u._id === user.id}
        value={u.role}
        onChange={(e) => update({ role: e.target.value })}
      >
        {['admin', 'contributor', 'learner'].map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      <Button
        variant="secondary"
        disabled={busy || u._id === user.id}
        onClick={() => update({ active: !u.active })}
      >
        {u.active ? 'Deactivate' : 'Reactivate'}
      </Button>
    </div>
  )
}
export function SettingsPage() {
  const { user, organization, accept, theme, toggle } = useApp(),
    [run, busy] = useAction()
  return (
    <>
      <Heading title="Profile & settings" />
      <Card title="Your profile">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const v = Object.fromEntries(new FormData(e.currentTarget))
            run(async () => {
              const { data } = await api.patch('/profile', v)
              accept({ user: data, organization })
            }, 'Profile saved')
          }}
        >
          <Field label="Full name">
            <input name="name" defaultValue={user.name} required />
          </Field>
          <Field label="Department">
            <input name="department" defaultValue={user.department} required />
          </Field>
          <Button disabled={busy}>Save profile</Button>
        </form>
      </Card>
      <Card title="Appearance">
        <Button variant="secondary" onClick={toggle}>
          Use {theme === 'dark' ? 'light' : 'dark'} theme
        </Button>
      </Card>
      {user.role === 'admin' && (
        <Card title="Organization settings">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const v = Object.fromEntries(new FormData(e.currentTarget))
              run(async () => {
                const { data } = await api.patch('/organization', {
                  ...v,
                  retentionDays: Number(v.retentionDays),
                })
                accept({ user, organization: data })
              }, 'Organization saved')
            }}
          >
            <Field label="Organization name">
              <input name="name" defaultValue={organization.name} required />
            </Field>
            <Field label="Delete sources after this many days (0 keeps them indefinitely)">
              <input
                name="retentionDays"
                type="number"
                min="0"
                max="3650"
                defaultValue={organization.retentionDays}
              />
            </Field>
            <Button disabled={busy}>Save organization</Button>
          </form>
        </Card>
      )}
    </>
  )
}
export function Notifications() {
  const q = useData('/notifications'),
    [run, busy] = useAction()
  return (
    <>
      <Heading
        title="Notifications"
        action={
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api.post('/notifications/read')
                q.reload()
              }, 'Notifications marked as read')
            }
          >
            Mark all as read
          </Button>
        }
      />
      <Card>
        <State query={q}>
          {(rows) =>
            rows.length ? (
              rows.map((n) => (
                <Link className="simple-row" key={n._id} to={n.path}>
                  <div>
                    <strong>{n.text}</strong>
                    <small>{date(n.createdAt)}</small>
                  </div>
                  <Badge>{n.read ? 'Read' : 'New'}</Badge>
                </Link>
              ))
            ) : (
              <Empty>You’re all caught up.</Empty>
            )
          }
        </State>
      </Card>
    </>
  )
}
