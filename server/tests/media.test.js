import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import ffprobe from '@ffprobe-installer/ffprobe'
import { videoMedia } from '../services/media.js'
test('FFmpeg extracts a genuine frame and audio track from a short recording', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'skilltwin-media-test-'))
  try {
    const file = path.join(dir, 'sample.mp4')
    process.env.FFMPEG_PATH = ffmpeg.path
    process.env.FFPROBE_PATH = ffprobe.path
    await promisify(execFile)(
      ffmpeg.path,
      [
        '-nostdin',
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=c=green:s=160x90:d=2',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=2',
        '-c:v',
        'mpeg4',
        '-c:a',
        'aac',
        '-shortest',
        file,
      ],
      { timeout: 30000 },
    )
    const out = await videoMedia(file, dir)
    assert.ok(out.duration > 1)
    assert.ok(out.frames.length)
    assert.ok((await fs.stat(out.audio)).size > 0)
    assert.equal(
      (await fs.readFile(out.frames[0].file)).readUInt16BE(0),
      0xffd8,
    )
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})
