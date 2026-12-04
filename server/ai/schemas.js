const string = { type: 'string' },
  strings = { type: 'array', items: string },
  number = { type: 'number' }
function object(properties, required = Object.keys(properties)) {
  return { type: 'object', properties, required }
}
const nullable = (schema) => ({ anyOf: [schema, { type: 'null' }] })
const step = object(
  {
    key: string,
    title: string,
    instruction: string,
    expected: string,
    tools: strings,
    mistake: string,
    troubleshooting: string,
    choices: strings,
    next: strings,
    page: { type: 'integer' },
    seconds: number,
    frame: { type: 'integer' },
  },
  ['key', 'title', 'instruction', 'expected', 'choices', 'next'],
)
const flow = object({
  title: string,
  description: string,
  tools: strings,
  prerequisites: strings,
  steps: { type: 'array', items: step },
})
export const extractSchema = object({
  summary: string,
  tags: strings,
  segments: {
    type: 'array',
    items: object({
      text: string,
      page: nullable({ type: 'integer' }),
      seconds: nullable(number),
    }),
  },
  workflow: nullable(flow),
})
export const transcriptSchema = object({
  segments: { type: 'array', items: object({ seconds: number, text: string }) },
})
export const answerSchema = object({
  passages: {
    type: 'array',
    items: object({ i: { type: 'integer' }, quote: string }),
  },
})
