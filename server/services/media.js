import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import path from 'node:path'
import fs from 'node:fs/promises'
const run = promisify(execFile)
export async function videoMedia(file, dir) {
  const { stdout } = await run(
    process.env.FFPROBE_PATH || 'ffprobe',
    [
      '-v',
      'error',
      '-protocol_whitelist',
      'file,pipe',
      '-show_format',
      '-show_streams',
      '-of',
      'json',
      file,
    ],
    { timeout: 30000 },
  )
  const info = JSON.parse(stdout),
    duration = Number(info.format.duration) || 0
  if (duration > 3600) throw Error('Recordings must be one hour or shorter')
  const interval = Math.max(10, Math.ceil(duration / 16)),
    pattern = path.join(dir, 'frame-%03d.jpg')
  const args = [
    '-nostdin',
    '-v',
    'error',
    '-protocol_whitelist',
    'file,pipe',
    '-i',
    file,
  ]
  await run(
    process.env.FFMPEG_PATH || 'ffmpeg',
    [
      ...args,
      '-vf',
      'fps=1/' + interval + ':round=up,scale=640:-2',
      '-frames:v',
      '16',
      pattern,
    ],
    { timeout: 240000 },
  )
  let audio
  if (info.streams.some((s) => s.codec_type === 'audio')) {
    audio = path.join(dir, 'audio.mp3')
    await run(
      process.env.FFMPEG_PATH || 'ffmpeg',
      [...args, '-vn', '-ac', '1', '-ar', '16000', '-t', '3600', audio],
      { timeout: 180000 },
    )
  }
  const frames = (await fs.readdir(dir))
    .filter((n) => n.startsWith('frame-'))
    .sort()
    .map((name, i) => ({ file: path.join(dir, name), seconds: i * interval }))
  return { audio, frames, duration }
}
