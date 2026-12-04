import { GoogleGenAI, createPartFromUri } from '@google/genai'
import { config } from '../config.js'
import { setTimeout as delay } from 'node:timers/promises'
export function gemini() {
  if (!process.env.GEMINI_API_KEY)
    throw Object.assign(
      Error('GEMINI_API_KEY is missing. Configure the AI service and retry.'),
      { status: 503, expose: true },
    )
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { timeout: 120000 },
  })
}
export async function withFile(ai, path, mime, fn) {
  let file = await ai.files.upload({ file: path, config: { mimeType: mime } })
  try {
    const deadline = Date.now() + 180000
    while (file.state === 'PROCESSING' && Date.now() < deadline) {
      await delay(1500)
      file = await ai.files.get({ name: file.name })
    }
    if (file.state !== 'ACTIVE') throw Error('Provider could not prepare media')
    return await fn(createPartFromUri(file.uri, mime))
  } finally {
    await ai.files.delete({ name: file.name })
  }
}
export async function jsonAnswer(ai, parts, system, schema) {
  const answer = await ai.models.generateContent({
    model: config.model,
    contents: [{ role: 'user', parts }],
    config: {
      temperature: 0.1,
      systemInstruction: system,
      responseMimeType: 'application/json',
      ...(schema ? { responseJsonSchema: schema } : {}),
    },
  })
  return JSON.parse(answer.text)
}
export async function embedding(text, query = false, title = '') {
  const input = query
    ? 'task: question answering | query: ' + text
    : 'title: ' + title + ' | text: ' + text
  const out = await gemini().models.embedContent({
    model: config.embed,
    contents: input,
    config: { outputDimensionality: 768 },
  })
  const v = out.embeddings?.[0]?.values
  if (v?.length !== 768 || !v.every(Number.isFinite))
    throw Error('Embedding service returned an invalid vector')
  return v
}
