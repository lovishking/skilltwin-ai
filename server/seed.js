import mongoose from 'mongoose'
import { config } from './config.js'
import { seedDemo } from './services/demo-data.js'
await mongoose.connect(config.mongo)
try {
  await seedDemo(process.env.DEMO_PASSWORD, {
    embed: process.argv.includes('--embed'),
  })
  console.log(
    'Northstar Studio demonstration workspace is available. See README for account names.',
  )
} finally {
  await mongoose.disconnect()
}
