import { Router } from 'express'
import { signIn, signUp } from '../controllers/session.js'
import { rateLimit } from 'express-rate-limit'
import { Organization, User } from '../models/index.js'
import { auth, safeUser, cookieOptions } from '../middleware.js'
const r = Router(),
  lim = rateLimit({
    windowMs: 900000,
    limit: 35,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many login attempts. Try again later.' },
  })
r.post('/register', lim, signUp)
r.post('/login', lim, signIn)
r.get('/me', auth, async (req, res) =>
  res.json({
    user: safeUser(req.user),
    organization: await Organization.findById(req.org),
  }),
)
r.post('/logout', auth, async (req, res) => {
  await User.updateOne(
    { _id: req.user.id, org: req.org },
    { $inc: { sessionVersion: 1 } },
  )
  res.clearCookie('skilltwin', cookieOptions).sendStatus(204)
})
export default r
