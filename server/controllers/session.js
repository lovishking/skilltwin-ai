import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import { Organization, User } from '../models/index.js'
import { register, login } from '../validators.js'
import { issue, cookieOptions, safeUser, fail } from '../middleware.js'
function session(res, user) {
  res.cookie('skilltwin', issue(user), { ...cookieOptions, maxAge: 28800000 })
  return safeUser(user)
}

export async function signUp(req, res) {
  const v = register.parse(req.body),
    password = await bcrypt.hash(v.password, 12)
  const { org, user } = await mongoose.connection.transaction(
    async (transaction) => {
      const [org] = await Organization.create([{ name: v.organization }], {
        session: transaction,
      })
      const [user] = await User.create(
        [
          {
            org: org._id,
            name: v.name,
            email: v.email,
            password,
            role: 'admin',
            department: 'Operations',
          },
        ],
        { session: transaction },
      )
      return { org, user }
    },
  )
  res.status(201).json({ user: session(res, user), organization: org })
}
export async function signIn(req, res) {
  const v = login.parse(req.body),
    u = await User.findOne({ email: v.email, active: true }).select('+password')
  if (
    !(await bcrypt.compare(
      v.password,
      u?.password ||
        '$2b$12$3Zlj8d2WGfJf4iAxA1/5y.nXNZj7e4wGpQr0Rn2C7Pbr.OvnC1/7O',
    )) ||
    !u
  )
    fail(401, 'Email or password is incorrect')
  res.json({
    user: session(res, u),
    organization: await Organization.findById(u.org),
  })
}
