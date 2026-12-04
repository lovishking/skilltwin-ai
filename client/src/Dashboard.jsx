import React from 'react'
import { Link } from 'react-router-dom'
import {
  UsersRound,
  Workflow,
  LibraryBig,
  GraduationCap,
  ScanLine,
  Plus,
  FolderOpen,
  FileText,
  Video,
  ImageIcon,
  Waypoints,
  CalendarDays,
  MessageSquare,
  ClipboardList,
} from 'lucide-react'
import { ActivityChart, CoverageChart } from './Charts'
import { TwinConstellation } from './Visuals'
import {
  useApp,
  useData,
  State,
  Heading,
  Card,
  BtnLink,
  Empty,
  Badge,
  date,
} from './ui'
import { SourceRows } from './SourceRows'
export function Dashboard({ analytics = false }) {
  const q = useData('/analytics'),
    { user } = useApp(),
    write = user.role !== 'learner'
  return (
    <>
      <Heading
        title={analytics ? 'Workspace analytics' : 'Workspace overview'}
        sub={
          analytics
            ? 'Knowledge coverage, usage, and learning outcomes.'
            : new Date().toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })
        }
        action={
          <BtnLink to={write ? '/app/upload' : '/app/twins'}>
            {write ? <Plus size={17} /> : <UsersRound size={17} />}{' '}
            {write ? 'Add knowledge' : 'Browse twins'}
          </BtnLink>
        }
      />
      {!analytics && (
        <div className="hero">
          <div>
            <span className="hero-label">
              <Waypoints size={15} /> KNOWLEDGE WORKSPACE
            </span>
            <h2>Welcome back, {user.name.split(' ')[0]}.</h2>
            <p>
              {write
                ? 'Capture what your team knows and put it to work.'
                : 'Explore your team’s expertise and practice your next workflow.'}
            </p>
            <Link to={write ? '/app/studio' : '/app/training'}>
              {write ? <ScanLine size={16} /> : <GraduationCap size={16} />}{' '}
              {write ? 'Open recording studio' : 'Open training'}
            </Link>
          </div>
          <TwinConstellation />
        </div>
      )}
      <State query={q}>
        {(a) => (
          <>
            <div className="stats">
              {[
                [
                  UsersRound,
                  'Digital twins',
                  a.totals.twins,
                  '/app/twins',
                  'mint',
                ],
                [
                  Workflow,
                  'Published workflows',
                  a.totals.workflows,
                  '/app/workflows',
                  'violet',
                ],
                [
                  LibraryBig,
                  'Knowledge sources',
                  a.totals.sources,
                  '/app/library',
                  'amber',
                ],
                [
                  GraduationCap,
                  'Training completion',
                  a.totals.completion + '%',
                  '/app/progress',
                  'blue',
                ],
              ].map(([Icon, k, v, url, color]) => (
                <Link to={url} className="stat" key={k}>
                  <i className={'tile-icon ' + color}>
                    <Icon size={19} />
                  </i>
                  <strong>{v}</strong>
                  <span>{k}</span>
                </Link>
              ))}
            </div>
            <div className="columns">
              <Card
                title="Knowledge activity"
                action={
                  <span className="time">
                    <CalendarDays size={14} /> Last 7 days
                  </span>
                }
              >
                <ActivityChart data={a.activity} />
              </Card>
              <Card title="Department coverage">
                <CoverageChart data={a.coverage} />
              </Card>
            </div>
            <div className="columns">
              <Card
                title="Recent contributions"
                action={<Link to="/app/library">View library</Link>}
              >
                <SourceRows items={a.recent} />
              </Card>
              <Card
                title="Knowledge gaps"
                action={!analytics && <Link to="/app/analytics">View all</Link>}
              >
                {a.gaps.length ? (
                  <ul className="detail-list">
                    {a.gaps.slice(0, analytics ? 100 : 3).map((g, i) => (
                      <li key={i}>
                        <small>{g.type}</small>
                        <strong>{g.title}</strong>
                        <p>{g.action}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>No gaps detected.</Empty>
                )}
              </Card>
            </div>
            {analytics && (
              <div className="columns">
                <Card title="Most-used workflows">
                  {a.topWorkflows.length ? (
                    a.topWorkflows.map((w) => (
                      <Link
                        className="simple-row"
                        to={'/app/workflows/' + w._id}
                        key={w._id}
                      >
                        {w.title}
                        <Badge>{w.views + ' views'}</Badge>
                      </Link>
                    ))
                  ) : (
                    <Empty>No published workflows.</Empty>
                  )}
                </Card>
                <Card title="Frequent questions">
                  {a.questions.map(([k, n]) => (
                    <div className="simple-row" key={k}>
                      {k}
                      <Badge>{n}</Badge>
                    </div>
                  ))}
                  <p>
                    {a.totals.unanswered} unanswered questions ·{' '}
                    {a.totals.attempts} training attempts
                  </p>
                </Card>
              </div>
            )}
            {analytics && (
              <Card title="Employee learning progress">
                {a.learning.length ? (
                  a.learning.map((p, i) => (
                    <div className="simple-row" key={i}>
                      <div>
                        <strong>{p.name}</strong>
                        <small>{p.title}</small>
                      </div>
                      <Badge>{p.score + '%'}</Badge>
                    </div>
                  ))
                ) : (
                  <Empty>No completed assessments yet.</Empty>
                )}
              </Card>
            )}
          </>
        )}
      </State>
    </>
  )
}
