import React, { useEffect, useState, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Link,
  Navigate,
  useNavigate,
  useLocation,
} from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  LayoutDashboard,
  UsersRound,
  LibraryBig,
  Workflow,
  Network,
  GraduationCap,
  ChartNoAxesCombined,
  MessageSquareText,
  Video,
  Upload,
  Bell,
  Settings,
  LogOut,
  Building2,
  ChevronRight,
  Sun,
  Moon,
  CheckCircle2,
  AlertCircle,
  X,
  BookOpenCheck,
  ContactRound,
} from 'lucide-react'
import { api, AppContext, useApp, Brand, Button, initials, Empty } from './ui'
import { Landing, AuthForm } from './Auth'
const Dashboard = lazy(() =>
  import('./Dashboard').then((m) => ({ default: m.Dashboard })),
)
import { Onboard, Employees, Notifications, SettingsPage } from './Workspace'
import {
  TwinDirectory,
  TwinForm,
  TwinProfile,
  Upload as UploadPage,
  Library,
  SourceDetail,
} from './Knowledge'
import { Chat, Training, Attempt, Progress } from './Learning'
import './style.css'
const loadFlow = (name) =>
  lazy(() => import('./Workflows').then((m) => ({ default: m[name] })))
const Workflows = loadFlow('Workflows'),
  WorkflowDetail = loadFlow('WorkflowDetail'),
  Builder = loadFlow('Builder'),
  Graph = loadFlow('Graph')
const sections = [
  [
    'Workspace',
    [
      [LayoutDashboard, 'Overview', ''],
      [UsersRound, 'Digital twins', 'twins'],
      [LibraryBig, 'Knowledge library', 'library'],
      [Workflow, 'Workflows', 'workflows'],
      [Network, 'Knowledge graph', 'graph'],
    ],
  ],
  [
    'Learning',
    [
      [MessageSquareText, 'Twin assistant', 'chat'],
      [GraduationCap, 'Training simulator', 'training'],
      [BookOpenCheck, 'Learning progress', 'progress'],
    ],
  ],
  [
    'Contribute',
    [
      [Video, 'Recording studio', 'studio', 'write'],
      [Upload, 'Upload center', 'upload', 'write'],
    ],
  ],
  [
    'Organization',
    [
      [ContactRound, 'Employees', 'employees', 'admin'],
      [ChartNoAxesCombined, 'Analytics', 'analytics'],
      [Bell, 'Notifications', 'notifications'],
      [Settings, 'Settings', 'settings'],
    ],
  ],
]
const permitted = (role, rule) =>
  !rule ||
  (rule === 'write' && role !== 'learner') ||
  (rule === 'admin' && role === 'admin')
function Shell() {
  const { user, organization, accept, toggle, theme, toast } = useApp(),
    nav = useNavigate(),
    loc = useLocation(),
    [collapse, setCollapse] = useState(false),
    [mobile, setMobile] = useState(false)
  const current = loc.pathname.split('/')[2] || '',
    label =
      sections.flatMap((s) => s[1]).find((i) => i[2] === current)?.[1] ||
      'Workspace'
  if (!user) return <Navigate replace to="/login" />
  const gated = (rule, elem) =>
    permitted(user.role, rule) ? elem : <Navigate to="/app" replace />
  return (
    <div
      className={
        'shell ' +
        (collapse ? 'collapsed ' : '') +
        (mobile ? 'mobile-open' : '')
      }
    >
      <aside>
        <div className="sidebrand">
          <Link to="/app">
            <Brand />
          </Link>
          <button
            className="icon-only"
            aria-label="Close navigation"
            onClick={() => setMobile(false)}
          >
            <X size={18} />
          </button>
        </div>
        <div className="org">
          <i>
            <Building2 size={20} />
          </i>
          <div>
            <strong>{organization.name}</strong>
            <small>
              {organization.demo
                ? 'Demonstration workspace'
                : 'Organization workspace'}
            </small>
          </div>
        </div>
        <nav>
          {sections.map(
            ([title, links]) =>
              links.some(([, , , rule]) => permitted(user.role, rule)) && (
                <section key={title}>
                  <h3>{title}</h3>
                  {links
                    .filter(([, , , rule]) => permitted(user.role, rule))
                    .map(([Icon, text, path]) => (
                      <NavLink
                        end={!path}
                        to={'/app' + (path ? '/' + path : '')}
                        key={text}
                        title={text}
                        onClick={() => setMobile(false)}
                      >
                        <Icon size={18} />
                        <span>{text}</span>
                      </NavLink>
                    ))}
                </section>
              ),
          )}
        </nav>
        <div className="identity">
          <i className="avatar">{initials(user.name)}</i>
          <div>
            <strong>{user.name}</strong>
            <small>{user.role}</small>
          </div>
          <button
            className="icon-only"
            title="Sign out"
            aria-label="Sign out"
            onClick={async () => {
              try {
                await api.post('/auth/logout')
                accept({})
                nav('/login')
              } catch {
                toast('Could not sign out. Try again.', true)
              }
            }}
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      {mobile && (
        <button
          className="scrim"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <div className="main">
        <header className="topbar">
          <button
            className="icon-only"
            aria-label="Toggle navigation"
            onClick={() =>
              window.innerWidth < 850
                ? setMobile(!mobile)
                : setCollapse(!collapse)
            }
          >
            {collapse ? (
              <PanelLeftOpen size={19} />
            ) : (
              <PanelLeftClose size={19} />
            )}
          </button>
          <span>Workspace</span>
          <ChevronRight size={14} />
          <b>{label}</b>
          <div className="top-actions">
            <button
              className="icon-only"
              aria-label="Toggle theme"
              onClick={toggle}
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <Link
              className="icon-only"
              aria-label="Notifications"
              to="/app/notifications"
            >
              <Bell size={17} />
            </Link>
            <Link
              className="avatar"
              aria-label="Profile settings"
              to="/app/settings"
            >
              {initials(user.name)}
            </Link>
          </div>
        </header>
        <motion.main
          className="content"
          key={loc.pathname}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15 }}
        >
          <Suspense fallback={<p>Loading workspace…</p>}>
            <Routes>
              <Route index element={<Dashboard />} />
              <Route path="analytics" element={<Dashboard analytics />} />
              <Route path="onboarding" element={gated('admin', <Onboard />)} />
              <Route path="employees" element={gated('admin', <Employees />)} />
              <Route path="twins" element={<TwinDirectory />} />
              <Route path="twins/new" element={gated('write', <TwinForm />)} />
              <Route path="twins/:id" element={<TwinProfile />} />
              <Route
                path="twins/:id/edit"
                element={gated('write', <TwinForm />)}
              />
              <Route
                path="studio"
                element={gated('write', <UploadPage key="record" recording />)}
              />
              <Route
                path="upload"
                element={gated('write', <UploadPage key="upload" />)}
              />
              <Route path="library" element={<Library />} />
              <Route path="library/:id" element={<SourceDetail />} />
              <Route path="chat/:id?" element={<Chat />} />
              <Route path="workflows" element={<Workflows />} />
              <Route
                path="workflows/new"
                element={gated('write', <Builder />)}
              />
              <Route path="workflows/:id" element={<WorkflowDetail />} />
              <Route
                path="workflows/:id/edit"
                element={gated('write', <Builder />)}
              />
              <Route path="graph" element={<Graph />} />
              <Route path="training" element={<Workflows training />} />
              <Route path="training/:id" element={<Training />} />
              <Route path="attempt/:id" element={<Attempt />} />
              <Route path="progress" element={<Progress />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </motion.main>
      </div>
    </div>
  )
}
function NotFound() {
  return (
    <div className="empty">
      <h1>Page not found</h1>
      <Link to="/app">Return to workspace</Link>
    </div>
  )
}
function App() {
  const [session, accept] = useState({}),
    [ready, setReady] = useState(false),
    [notice, setNotice] = useState(null),
    [theme, setTheme] = useState(
      () => localStorage.getItem('skilltwin-theme') || 'light',
    )
  useEffect(() => {
    api
      .get('/auth/me')
      .then((r) => accept(r.data))
      .catch(() => {})
      .finally(() => setReady(true))
    const id = api.interceptors.response.use(
      (r) => r,
      (e) => {
        if (e.response?.status === 401 && !e.config.url.startsWith('/auth/'))
          accept({})
        return Promise.reject(e)
      },
    )
    return () => api.interceptors.response.eject(id)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('skilltwin-theme', theme)
  }, [theme])
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(null), 7000)
    return () => clearTimeout(id)
  }, [notice])
  return (
    <AppContext.Provider
      value={{
        ...session,
        accept,
        theme,
        toggle: () => setTheme((t) => (t === 'light' ? 'dark' : 'light')),
        toast: (text, error = false) => setNotice({ text, error }),
      }}
    >
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<AuthForm key="login" />} />
        <Route
          path="/register"
          element={<AuthForm key="register" register />}
        />
        <Route
          path="/app/*"
          element={
            ready ? <Shell /> : <div className="empty">Opening workspace…</div>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
      {notice && (
        <div
          className={'toast ' + (notice.error ? 'bad' : '')}
          role={notice.error ? 'alert' : 'status'}
        >
          {notice.error ? (
            <AlertCircle size={18} />
          ) : (
            <CheckCircle2 size={18} />
          )}{' '}
          {notice.text}
          <button onClick={() => setNotice(null)} aria-label="Dismiss">
            <X size={15} />
          </button>
        </div>
      )}
    </AppContext.Provider>
  )
}
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
