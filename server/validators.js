import { z } from 'zod'
export const line = z.string().trim().min(1).max(200)
export const paragraph = z.string().trim().max(6000)
export const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid record ID')
const email = z.string().trim().email().max(254).toLowerCase()
const password = z
  .string()
  .min(12)
  .max(72)
  .refine((v) => Buffer.byteLength(v) <= 72, 'Use at most 72 password bytes')
export const login = z.object({ email, password: z.string().min(1).max(200) })
export const member = z.object({
  name: line,
  email,
  password,
  role: z.enum(['admin', 'contributor', 'learner']),
  department: line,
})
export const register = member
  .pick({ name: true, email: true, password: true })
  .extend({ organization: line })
export const twin = z.object({
  designation: line,
  department: line,
  expertise: paragraph,
  skills: z.array(line).max(30),
  visibility: z.enum(['organization', 'restricted']).default('organization'),
  readers: z.array(oid).max(500).default([]),
})
export const step = z.object({
  key: z.string().regex(/^[\w-]{1,64}$/),
  title: line,
  instruction: paragraph.min(1),
  expected: paragraph.min(1),
  seconds: z.number().nonnegative().optional(),
  page: z.number().int().positive().optional(),
  frame: z.number().int().nonnegative().optional(),
  tools: z.array(line).default([]),
  mistake: paragraph.default(''),
  troubleshooting: paragraph.default(''),
  choices: z.array(line).max(5).default([]),
  next: z.array(z.string()).max(12).default([]),
  position: z
    .object({ x: z.number().finite(), y: z.number().finite() })
    .optional(),
})
export const workflow = z
  .object({
    title: line,
    description: paragraph,
    tools: z.array(line).max(40),
    prerequisites: z.array(line).max(40),
    steps: z.array(step).min(1).max(100),
  })
  .superRefine((v, c) => {
    const keys = new Set(v.steps.map((s) => s.key))
    if (
      keys.size !== v.steps.length ||
      v.steps.some((s) => s.next.some((k) => !keys.has(k)))
    )
      c.addIssue({
        code: 'custom',
        message: 'Step keys and connections must be valid',
      })
  })
export const extraction = z.object({
  summary: paragraph,
  tags: z.array(line).max(40),
  segments: z
    .array(
      z.object({
        text: z.string().trim().min(1).max(12000),
        page: z.number().int().positive().nullable(),
        seconds: z.number().nonnegative().nullable(),
      }),
    )
    .min(1)
    .max(1800),
  workflow: workflow.nullable(),
})
export const titles = z.object({
  title: line,
  description: paragraph.default(''),
  twin: oid,
})
export function sensitive(text) {
  return [
    ...new Set(
      [
        [/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i, 'Private key'],
        [/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/, 'AWS credential'],
        [/\b(?:gh[pousr]_|sk-|AIza)[A-Za-z0-9_-]{18,}/, 'API credential'],
        [
          /(?:password|api[_ -]?key|secret|bearer)\s*[:= ]\s*["']?[^\s"']{8,}/i,
          'Possible secret',
        ],
        [/\b\d{3}-\d{2}-\d{4}\b/, 'Personal identifier'],
      ]
        .filter(([r]) => r.test(text))
        .map(([, label]) => label),
    ),
  ]
}
