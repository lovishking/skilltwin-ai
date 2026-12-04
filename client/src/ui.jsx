import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'
import axios from 'axios'
import { Link } from 'react-router-dom'
import {
  Layers3,
  Search,
  Inbox,
  RefreshCw,
  AlertCircle,
  ChevronLeft,
} from 'lucide-react'
import { Button } from './components/ui/button'
export { Button }
export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 150000,
})
export const AppContext = createContext(null),
  useApp = () => useContext(AppContext)
export function message(e) {
  return (
    e.response?.data?.error ||
    (e.code === 'ECONNABORTED'
      ? 'The request timed out. Check its status before retrying.'
      : e.message) ||
    'Request failed'
  )
}
export function useData(url) {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [revision, setRev] = useState(0)
  const reload = useCallback(() => setRev((x) => x + 1), [])
  useEffect(() => {
    setData(null)
    setError('')
    if (!url) return
    let active = true
    const controller = new AbortController()
    api
      .get(url, { signal: controller.signal })
      .then((r) => active && setData(r.data))
      .catch((e) => active && setError(message(e)))
    return () => {
      active = false
      controller.abort()
    }
  }, [url, revision])
  return { data, error, reload }
}
export function useAction() {
  const { toast } = useApp(),
    [busy, setBusy] = useState(false)
  const lock = React.useRef(false)
  return [
    async (fn, success) => {
      if (lock.current) return
      lock.current = true
      setBusy(true)
      try {
        await fn()
        if (success) toast(success)
      } catch (e) {
        toast(message(e), true)
      } finally {
        lock.current = false
        setBusy(false)
      }
    },
    busy,
  ]
}
export function State({ query, children }) {
  if (query.error)
    return (
      <div className="empty">
        <AlertCircle />
        <p>{query.error}</p>
        <Button variant="secondary" onClick={query.reload}>
          <RefreshCw size={16} /> Retry
        </Button>
      </div>
    )
  if (query.data === null)
    return (
      <div className="skeleton" role="status" aria-label="Loading records">
        <i />
        <i />
        <i />
      </div>
    )
  return children(query.data)
}
export function Empty({ children }) {
  return (
    <div className="empty">
      <Inbox size={23} />
      <p>{children}</p>
    </div>
  )
}
export function Brand() {
  return (
    <span className="brand">
      <i>
        <Layers3 size={23} strokeWidth={2.3} />
      </i>
      SkillTwin <small>AI</small>
    </span>
  )
}
export function Heading({ title, sub, action }) {
  return (
    <div className="heading">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {action}
    </div>
  )
}
export function BtnLink({ to, children, secondary }) {
  return (
    <Button asChild variant={secondary ? 'secondary' : 'default'}>
      <Link to={to}>{children}</Link>
    </Button>
  )
}
export function Back({ to, children }) {
  return (
    <Link className="back" to={to}>
      <ChevronLeft size={15} />
      {children}
    </Link>
  )
}
export function Card({ title, action, children, className = '' }) {
  return (
    <section className={'card ' + className}>
      {title && (
        <div className="card-head">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}
export function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}
export function SearchBox({ value, set, placeholder = 'Search records' }) {
  return (
    <label className="search">
      <Search size={17} />
      <input
        type="search"
        value={value}
        onChange={(e) => set(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </label>
  )
}
export const date = (d) =>
  new Date(d).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
export const initials = (s) =>
  (s || '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0])
    .join('')
    .toUpperCase()
export function Badge({ children }) {
  return (
    <span className={'badge ' + String(children).toLowerCase()}>
      {children}
    </span>
  )
}
export function Pager({ page, set, length }) {
  return (
    (page > 1 || length === 30) && (
      <div className="actions">
        <Button
          variant="secondary"
          disabled={page === 1}
          onClick={() => set(page - 1)}
        >
          Previous
        </Button>
        <span>Page {page}</span>
        <Button
          variant="secondary"
          disabled={length < 30}
          onClick={() => set(page + 1)}
        >
          Next
        </Button>
      </div>
    )
  )
}
