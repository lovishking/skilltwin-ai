import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BookOpen, GitBranch, ScanLine, Blocks, LogIn } from 'lucide-react'
import { Brand, BtnLink, Button, Field, api, useApp, useAction } from './ui'
import { TwinConstellation } from './Visuals'
export function Landing() {
  const { user } = useApp()
  return (
    <main className="landing">
      <header>
        <Link to="/">
          <Brand />
        </Link>
        <nav>
          <a href="#platform">Platform</a>
          <BtnLink secondary to={user ? '/app' : '/login'}>
            {user ? 'Workspace' : 'Sign in'}
          </BtnLink>
        </nav>
      </header>
      <section className="landing-hero">
        <div>
          <p className="eyebrow">
            <span className="live-dot" /> Organizational knowledge
          </p>
          <h1>
            Keep the expertise.
            <br />
            <em>Grow the team.</em>
          </h1>
          <p>
            Turn employee demonstrations, documents, and workflows into a
            knowledge twin your team can learn from.
          </p>
          <div className="actions">
            <BtnLink to="/register">Create a workspace</BtnLink>
            <BtnLink secondary to="/login">
              Open workspace
            </BtnLink>
          </div>
        </div>
        <div className="landing-art">
          <TwinConstellation />
          <span>
            <ScanLine size={17} /> Professional knowledge twin
          </span>
        </div>
      </section>
      <section id="platform" className="feature-grid">
        {[
          [
            ScanLine,
            'Capture expertise',
            'Record a demonstration or add the documents your team already uses.',
          ],
          [
            GitBranch,
            'Connect the steps',
            'Review extracted workflows and explore the evidence behind each connection.',
          ],
          [
            BookOpen,
            'Practice a workflow',
            'Ask a twin for guidance and test your decisions in a training sandbox.',
          ],
        ].map(([Icon, t, d]) => (
          <article key={t}>
            <Icon />
            <h2>{t}</h2>
            <p>{d}</p>
          </article>
        ))}
      </section>
    </main>
  )
}
export function AuthForm({ register = false }) {
  const nav = useNavigate(),
    { accept } = useApp(),
    [run, busy] = useAction(),
    [err, setErr] = useState('')
  async function submit(e) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    setErr('')
    run(async () => {
      try {
        const r = await api.post(
          '/auth/' + (register ? 'register' : 'login'),
          data,
        )
        accept(r.data)
        nav(register ? '/app/onboarding' : '/app')
      } catch (ex) {
        setErr(ex.response?.data?.error || 'Could not reach the workspace')
      }
    })
  }
  return (
    <div className="auth">
      <Link to="/">
        <Brand />
      </Link>
      <section className="auth-card">
        <div className="auth-icon">{register ? <Blocks /> : <LogIn />}</div>
        <h1>{register ? 'Create your workspace' : 'Welcome back'}</h1>
        <p>
          {register
            ? 'Set up your organization and administrator account.'
            : 'Sign in to your SkillTwin workspace.'}
        </p>
        <form onSubmit={submit}>
          {register && (
            <>
              <Field label="Full name">
                <input name="name" autoComplete="name" required />
              </Field>
              <Field label="Organization">
                <input name="organization" required />
              </Field>
            </>
          )}
          <Field label="Work email">
            <input name="email" type="email" autoComplete="username" required />
          </Field>
          <Field label="Password">
            <input
              name="password"
              type="password"
              minLength={register ? 12 : 1}
              autoComplete={register ? 'new-password' : 'current-password'}
              required
            />
          </Field>
          {register && <small>Use at least 12 characters.</small>}
          {err && (
            <p role="alert" className="error">
              {err}
            </p>
          )}
          <Button disabled={busy}>
            {busy ? 'Please wait…' : register ? 'Create workspace' : 'Sign in'}
          </Button>
        </form>
        <p>
          {register ? 'Already have an account?' : 'New to SkillTwin?'}{' '}
          <Link to={register ? '/login' : '/register'}>
            {register ? 'Sign in' : 'Create a workspace'}
          </Link>
        </p>
      </section>
    </div>
  )
}
