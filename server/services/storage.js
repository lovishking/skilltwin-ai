import fs from 'node:fs/promises'
import path from 'node:path'
import { createReadStream, createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { config } from '../config.js'
const s3 = new S3Client({ region: config.region })
function local(key) {
  if (!/^[a-z0-9/-]+$/i.test(key)) throw Error('Invalid storage key')
  return path.join(config.storage, key)
}
const params = (key) => ({ Bucket: config.bucket, Key: key })
export async function saveFile(key, file, mime) {
  if (config.driver === 's3') {
    await s3.send(
      new PutObjectCommand({
        ...params(key),
        Body: createReadStream(file),
        ContentType: mime,
        ServerSideEncryption: 'AES256',
      }),
    )
    return
  }
  const target = local(key)
  await fs.mkdir(path.dirname(target), { recursive: true })
  await fs.copyFile(file, target)
}
export async function fetchFile(key, target) {
  if (config.driver === 's3') {
    const r = await s3.send(new GetObjectCommand(params(key)))
    await pipeline(r.Body, createWriteStream(target))
  } else await fs.copyFile(local(key), target)
}
export async function removeFile(key) {
  if (!key) return
  if (config.driver === 's3')
    await s3.send(new DeleteObjectCommand(params(key)))
  else await fs.rm(local(key), { force: true })
}
export async function serveFile(res, key, mime) {
  res.set('Cache-Control', 'private, no-store')
  if (config.driver === 's3') {
    const url = await getSignedUrl(
      s3,
      new GetObjectCommand({
        ...params(key),
        ResponseContentDisposition: 'inline',
      }),
      { expiresIn: 90 },
    )
    res.redirect(url)
  } else res.type(mime).sendFile(local(key))
}
