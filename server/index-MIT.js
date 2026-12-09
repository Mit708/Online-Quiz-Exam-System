import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'

import User from './models/User.js'
import Quiz from './models/Quiz.js'
import QuizResult from './models/QuizResult.js'
import ProctorSession from './models/ProctorSession.js'
import EmailLog from './models/EmailLog.js'
import Certificate from './models/Certificate.js'
import ActivityLog from './models/ActivityLog.js'
import { ensureMongoRunning } from './mongoAutoStart.js'
import {
  getEmailConfigStatus,
  saveEmailConfig,
  testSmtpConnection,
  generateTestAccount,
  sendQuizResultEmail,
  sendTestEmail,
  sendPasswordResetEmail,
  sendWelcomeEmail,
  retryEmailLog,
  memEmailLogs,
  memCertificates
} from './emailService.js'
import { generateCertificatePdfBuffer } from './generateCertificatePdf.js'
import { DEFAULT_SEED_QUIZZES } from './seedQuizzes.js'

const app = express()
const PORT = process.env.PORT || 5000
const JWT_SECRET = process.env.JWT_SECRET || 'oqes_super_secret_jwt_key_2025'
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/quiz_db'

app.use(cors())
app.use(express.json({ limit: '10mb' }))

// Fallback in-memory DB if MongoDB service is offline
let isMongoConnected = false
const memDB = {
  users: [
    {
      _id: 'admin_main_001',
      name: 'Main Admin',
      email: 'admin@oqes.com',
      password: bcrypt.hashSync('admin123', 10),
      role: 'admin',
      status: 'active',
      isSuperAdmin: true,
      createdAt: new Date().toISOString()
    }
  ],
  quizzes: DEFAULT_SEED_QUIZZES.map((q, i) => ({
    _id: 'seed_mem_' + (i + 1),
    ...q,
    published: true,
    passingMarks: 50,
    totalMarks: 100,
    category: q.subject || 'Computer Science',
    createdAt: new Date().toISOString()
  })),
  quizResults: [],
  proctorSessions: [],
  emailLogs: memEmailLogs,
  certificates: memCertificates
}

// Display-safe URI (hides credentials in logs if present)
const maskedMongoUri = MONGO_URI.replace(/:([^@/]+)@/, ':****@')

// Monitor connection events
mongoose.connection.on('disconnected', () => {
  console.warn('⚠️ MongoDB connection lost. Attempting auto-reconnection...')
  isMongoConnected = false
  setTimeout(connectToMongo, 3000)
})

mongoose.connection.on('reconnected', () => {
  console.log('🔄 Reconnected to MongoDB successfully!')
  isMongoConnected = true
})

// Initialize Mongo connection with auto-start and resilience
export async function connectToMongo() {
  if (mongoose.connection && mongoose.connection.readyState === 1) {
    isMongoConnected = true
    return
  }

  try {
    if (MONGO_URI.includes('127.0.0.1') || MONGO_URI.includes('localhost')) {
      await ensureMongoRunning(27017)
    }

    await mongoose.connect(MONGO_URI, {
      serverSelectionTimeoutMS: 5000
    })

    isMongoConnected = true
    console.log('✅ Connected to MongoDB database successfully at', maskedMongoUri)

    // Seed default main admin user if missing
    try {
      const adminExists = await User.findOne({ email: 'admin@oqes.com' })
      if (!adminExists) {
        await User.create({
          name: 'Main Admin',
          email: 'admin@oqes.com',
          password: bcrypt.hashSync('admin123', 10),
          role: 'admin',
          status: 'active',
          isSuperAdmin: true
        })
        console.log('👑 Main Admin verified/created in MongoDB: admin@oqes.com / admin123')
      }
    } catch (e) {
      console.warn('Admin seeding notice:', e.message)
    }

    // Seed default quizzes in MongoDB if collection is empty
    try {
      const quizCount = await Quiz.countDocuments()
      if (quizCount === 0) {
        const enrichedSeeds = DEFAULT_SEED_QUIZZES.map(q => ({
          ...q,
          published: true,
          passingMarks: 50,
          totalMarks: 100,
          category: q.subject || 'Computer Science'
        }))
        await Quiz.insertMany(enrichedSeeds)
        console.log(`📚 Successfully seeded ${enrichedSeeds.length} initial quizzes into MongoDB database!`)
      }
    } catch (e) {
      console.warn('Quiz seeding notice:', e.message)
    }

    // Seed initial activity log in MongoDB
    try {
      const actCount = await ActivityLog.countDocuments()
      if (actCount === 0) {
        await ActivityLog.create({
          userId: 'admin_main_001',
          userName: 'Main Admin',
          userEmail: 'admin@oqes.com',
          role: 'admin',
          action: 'database_connected',
          category: 'admin',
          icon: '🍃',
          title: 'MongoDB Database Connected',
          description: 'Platform persistence engine established connection with MongoDB.',
          metadata: { uri: maskedMongoUri }
        })
      }
    } catch (e) {
      console.warn('ActivityLog init notice:', e.message)
    }
  } catch (err) {
    console.warn(`⚠️ Could not connect to MongoDB (${maskedMongoUri}). Retrying in 4 seconds...`, err.message)
    isMongoConnected = false
    setTimeout(connectToMongo, 4000)
  }
}

connectToMongo()

/**
 * Universal Activity Logger: persists all user and admin actions into MongoDB
 */
export async function logActivityHelper({
  userId = 'guest',
  userName = 'User',
  userEmail = '',
  role = 'user',
  action,
  category = 'quiz',
  icon = '📝',
  title,
  description = '',
  metadata = {}
}) {
  const logData = {
    userId: String(userId || 'guest'),
    userName: String(userName || 'User'),
    userEmail: String(userEmail || ''),
    role: String(role || 'user'),
    action: String(action || 'action'),
    category: String(category || 'quiz'),
    icon: String(icon || '📝'),
    title: String(title || action),
    description: String(description || ''),
    metadata: metadata || {},
    createdAt: new Date()
  }

  if (isMongoConnected) {
    try {
      return await ActivityLog.create(logData)
    } catch (err) {
      console.warn('ActivityLog write error:', err.message)
    }
  }

  if (!memDB.activityLogs) memDB.activityLogs = []
  const memLog = { _id: 'act_' + Date.now(), ...logData }
  memDB.activityLogs.unshift(memLog)
  return memLog
}

// Middleware to authenticate JWT token
const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authorization token required' })
  }
  const token = authHeader.split(' ')[1]
  try {
    const decoded = jwt.verify(token, JWT_SECRET)
    req.user = decoded
    next()
  } catch {
    return res.status(403).json({ message: 'Invalid or expired token' })
  }
}

// Optional Auth Middleware (attaches req.user if token is present and valid, otherwise proceeds)
const optionalAuthMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1]
    try {
      const decoded = jwt.verify(token, JWT_SECRET)
      req.user = decoded
    } catch {
      // Proceed unauthenticated
    }
  }
  next()
}

// Middleware to enforce Admin role
const adminMiddleware = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required' })
  }
  next()
}

// --- AUTH ROUTES ---

// POST /api/auth/register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, role } = req.body
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' })
    }

    const assignedRole = role === 'admin' ? 'admin' : 'user'
    const accountStatus = assignedRole === 'admin' ? 'pending' : 'active'
    const hashedPassword = await bcrypt.hash(password, 10)

    if (isMongoConnected) {
      const existing = await User.findOne({ email })
      if (existing) {
        return res.status(400).json({ message: 'Email is already registered' })
      }
      const user = await User.create({
        name,
        email,
        password: hashedPassword,
        role: assignedRole,
        status: accountStatus
      })

      sendWelcomeEmail({ recipientEmail: email, userName: name, role: assignedRole }).catch(() => {})

      logActivityHelper({
        userId: user._id,
        userName: name,
        userEmail: email,
        role: assignedRole,
        action: 'user_registered',
        category: 'auth',
        icon: '👤',
        title: assignedRole === 'admin' ? 'Admin Registration Requested' : 'New Candidate Registered',
        description: `Candidate "${name}" (${email}) created an account as ${assignedRole}`
      }).catch(() => {})

      if (assignedRole === 'admin') {
        return res.json({
          pendingApproval: true,
          message: '📩 Admin Registration Request submitted to Main Admin! Your account is pending approval.'
        })
      }
      const token = jwt.sign({ id: user._id, name: user.name, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '7d' })
      return res.json({
        token,
        user: { id: user._id, name: user.name, email: user.email, role: user.role }
      })
    } else {
      const existing = memDB.users.find(u => u.email === email)
      if (existing) {
        return res.status(400).json({ message: 'Email is already registered' })
      }
      const newUser = {
        _id: 'user_' + Date.now(),
        name,
        email,
        password: hashedPassword,
        role: assignedRole,
        status: accountStatus,
        createdAt: new Date().toISOString()
      }
      memDB.users.push(newUser)

      sendWelcomeEmail({ recipientEmail: email, userName: name, role: assignedRole }).catch(() => {})

      logActivityHelper({
        userId: user._id,
        userName: name,
        userEmail: email,
        role: assignedRole,
        action: 'user_registered',
        category: 'auth',
        icon: '👤',
        title: assignedRole === 'admin' ? 'Admin Registration Requested' : 'New Candidate Registered',
        description: `Candidate "${name}" (${email}) created an account as ${assignedRole}`
      }).catch(() => {})

      if (assignedRole === 'admin') {
        return res.json({
          pendingApproval: true,
          message: '📩 Admin Registration Request submitted to Main Admin! Your account is pending approval.'
        })
      }
      const token = jwt.sign({ id: newUser._id, name: newUser.name, email: newUser.email, role: newUser.role }, JWT_SECRET, { expiresIn: '7d' })
      return res.json({
        token,
        user: { id: newUser._id, name: newUser.name, email: newUser.email, role: newUser.role }
      })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' })
    }

    let user = null
    if (isMongoConnected) {
      user = await User.findOne({ email })
    } else {
      user = memDB.users.find(u => u.email === email)
    }

    if (!user) {
      return res.status(400).json({ message: 'Invalid email or password' })
    }

    if (user.status === 'pending') {
      return res.status(403).json({ message: '⏳ Your Admin Account request is pending approval by the Main Admin.' })
    }

    if (user.status === 'rejected') {
      return res.status(403).json({ message: '❌ Your Admin Account request was declined by the Main Admin.' })
    }

    const isValid = await bcrypt.compare(password, user.password)
    if (!isValid) {
      return res.status(400).json({ message: 'Invalid email or password' })
    }

    const userId = user._id || user.id
    const token = jwt.sign({ id: userId, name: user.name, email: user.email, role: user.role, isSuperAdmin: !!user.isSuperAdmin }, JWT_SECRET, { expiresIn: '7d' })

    logActivityHelper({
      userId: userId,
      userName: user.name,
      userEmail: user.email,
      role: user.role,
      action: 'user_login',
      category: 'auth',
      icon: '🔑',
      title: 'User Authenticated',
      description: `"${user.name}" (${user.role}) signed in successfully`
    }).catch(() => {})

    res.json({
      token,
      user: { id: userId, name: user.name, email: user.email, role: user.role, isSuperAdmin: !!user.isSuperAdmin }
    })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// GET /api/auth/me
app.get('/api/auth/me', authMiddleware, async (req, res) => {
  res.json({ user: req.user, mongoConnected: isMongoConnected })
})

// POST /api/auth/forgot-password - Request password reset code
app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const { email } = req.body
    if (!email) {
      return res.status(400).json({ message: 'Email address is required' })
    }

    const cleanEmail = email.toLowerCase().trim()
    let user = null
    if (isMongoConnected) {
      user = await User.findOne({ email: cleanEmail })
    } else {
      user = memDB.users.find(u => u.email.toLowerCase() === cleanEmail)
    }

    if (!user) {
      return res.status(404).json({ message: 'No registered account found with that email address.' })
    }

    const resetToken = Math.floor(100000 + Math.random() * 900000).toString()
    const expires = new Date(Date.now() + 15 * 60 * 1000) // 15 mins expiry

    if (isMongoConnected) {
      user.resetPasswordToken = resetToken
      user.resetPasswordExpires = expires
      await user.save()
    } else {
      user.resetPasswordToken = resetToken
      user.resetPasswordExpires = expires
    }

    const emailResult = await sendPasswordResetEmail({
      recipientEmail: user.email,
      resetToken,
      userName: user.name
    })

    return res.json({
      success: true,
      message: `Password reset verification code sent to ${user.email}. Please check your inbox.`,
      emailResult
    })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// POST /api/auth/reset-password - Verify code and set new password
app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const { email, token, newPassword } = req.body
    if (!email || !token || !newPassword) {
      return res.status(400).json({ message: 'Email, verification code, and new password are required' })
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' })
    }

    const cleanEmail = email.toLowerCase().trim()
    const cleanToken = String(token).trim()

    let user = null
    if (isMongoConnected) {
      user = await User.findOne({
        email: cleanEmail,
        resetPasswordToken: cleanToken,
        resetPasswordExpires: { $gt: new Date() }
      })
    } else {
      user = memDB.users.find(u =>
        u.email.toLowerCase() === cleanEmail &&
        String(u.resetPasswordToken).trim() === cleanToken &&
        new Date(u.resetPasswordExpires) > new Date()
      )
    }

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired password reset verification code' })
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10)
    if (isMongoConnected) {
      user.password = hashedPassword
      user.resetPasswordToken = null
      user.resetPasswordExpires = null
      await user.save()
    } else {
      user.password = hashedPassword
      user.resetPasswordToken = null
      user.resetPasswordExpires = null
    }

    return res.json({
      success: true,
      message: 'Password reset successful! You can now log in with your new password.'
    })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// --- ADMIN ROUTES ---

// GET /api/admin/requests - Fetch pending admin registration requests
app.get('/api/admin/requests', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    if (isMongoConnected) {
      const requests = await User.find({ role: 'admin', status: 'pending' }, '-password').sort({ createdAt: -1 })
      return res.json({ requests })
    } else {
      const requests = memDB.users.filter(u => u.role === 'admin' && u.status === 'pending').map(({ password: _p, ...u }) => u)
      return res.json({ requests })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// PUT /api/admin/requests/:id/approve - Main Admin approves an Admin registration
app.put('/api/admin/requests/:id/approve', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params
    if (isMongoConnected) {
      await User.findByIdAndUpdate(id, { status: 'active' })
    } else {
      const idx = memDB.users.findIndex(u => u._id === id || u.id === id)
      if (idx !== -1) memDB.users[idx].status = 'active'
    }
    res.json({ message: 'Admin Registration Approved successfully!' })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// PUT /api/admin/requests/:id/reject - Main Admin rejects an Admin registration
app.put('/api/admin/requests/:id/reject', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params
    if (isMongoConnected) {
      await User.findByIdAndUpdate(id, { status: 'rejected' })
    } else {
      const idx = memDB.users.findIndex(u => u._id === id || u.id === id)
      if (idx !== -1) memDB.users[idx].status = 'rejected'
    }
    logActivityHelper({
      userId: req.user?.id || 'admin',
      userName: req.user?.name || 'Administrator',
      userEmail: req.user?.email || '',
      role: 'admin',
      action: 'admin_request_rejected',
      category: 'admin',
      icon: '❌',
      title: 'Admin Access Request Declined',
      description: `Declined admin access request for user ID: ${id}`
    }).catch(() => {})
    res.json({ message: 'Admin Registration Request declined.' })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// --- ACTIVITY & AUDIT LOG ROUTES ---

// GET /api/admin/activity - Get system-wide audit activity stream from MongoDB
app.get('/api/admin/activity', optionalAuthMiddleware, async (req, res) => {
  try {
    if (isMongoConnected) {
      const logs = await ActivityLog.find().sort({ createdAt: -1 }).limit(100)
      return res.json({ success: true, logs, dbSource: 'MongoDB' })
    } else {
      const logs = memDB.activityLogs || []
      return res.json({ success: true, logs, dbSource: 'Memory' })
    }
  } catch (err) {
    res.status(500).json({ success: false, message: err.message })
  }
})

// POST /api/activity/log - Universal endpoint for logging user & admin events
app.post('/api/activity/log', optionalAuthMiddleware, async (req, res) => {
  try {
    const { action, category, icon, title, description, metadata } = req.body
    if (!action || !title) {
      return res.status(400).json({ message: 'Action and title are required' })
    }
    const logged = await logActivityHelper({
      userId: req.user?.id || req.body.userId || 'guest',
      userName: req.user?.name || req.body.userName || 'User',
      userEmail: req.user?.email || req.body.userEmail || '',
      role: req.user?.role || req.body.role || 'user',
      action,
      category: category || 'quiz',
      icon: icon || '📝',
      title,
      description: description || '',
      metadata: metadata || {}
    })
    return res.json({ success: true, log: logged })
  } catch (err) {
    res.status(500).json({ success: false, message: err.message })
  }
})

// GET /api/activity/user - Get current user's activity logs
app.get('/api/activity/user', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id
    if (isMongoConnected) {
      const logs = await ActivityLog.find({ userId }).sort({ createdAt: -1 }).limit(50)
      return res.json({ success: true, logs, dbSource: 'MongoDB' })
    } else {
      const logs = (memDB.activityLogs || []).filter(l => l.userId === userId)
      return res.json({ success: true, logs, dbSource: 'Memory' })
    }
  } catch (err) {
    res.status(500).json({ success: false, message: err.message })
  }
})

// GET /api/admin/users - List all registered active users with their quiz attempt metrics
app.get('/api/admin/users', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    if (isMongoConnected) {
      const users = await User.find({ status: { $ne: 'pending' } }, '-password').sort({ createdAt: -1 })
      const results = await QuizResult.find({}, 'userId userEmail score')
      const attemptsCountMap = {}
      const userScoresMap = {}
      results.forEach(r => {
        if (r.userId && r.userId !== 'guest') {
          attemptsCountMap[String(r.userId)] = (attemptsCountMap[String(r.userId)] || 0) + 1
          if (!userScoresMap[String(r.userId)]) userScoresMap[String(r.userId)] = []
          userScoresMap[String(r.userId)].push(Number(r.score) || 0)
        }
        if (r.userEmail) {
          attemptsCountMap[r.userEmail] = (attemptsCountMap[r.userEmail] || 0) + 1
          if (!userScoresMap[r.userEmail]) userScoresMap[r.userEmail] = []
          userScoresMap[r.userEmail].push(Number(r.score) || 0)
        }
      })
      const usersWithStats = users.map(u => {
        const uObj = u.toObject ? u.toObject() : { ...u }
        const attempts = attemptsCountMap[String(uObj._id)] || attemptsCountMap[uObj.email] || 0
        const scores = userScoresMap[String(uObj._id)] || userScoresMap[uObj.email] || []
        const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0
        return {
          ...uObj,
          totalAttempts: attempts,
          quizCount: attempts,
          avgScore
        }
      })
      return res.json({ users: usersWithStats, dbSource: 'MongoDB' })
    } else {
      const users = memDB.users.filter(u => u.status !== 'pending').map(({ password: _p, ...u }) => u)
      const attemptsCountMap = {}
      const userScoresMap = {}
      memDB.quizResults.forEach(r => {
        if (r.userId && r.userId !== 'guest') {
          attemptsCountMap[String(r.userId)] = (attemptsCountMap[String(r.userId)] || 0) + 1
          if (!userScoresMap[String(r.userId)]) userScoresMap[String(r.userId)] = []
          userScoresMap[String(r.userId)].push(Number(r.score) || 0)
        }
        if (r.userEmail) {
          attemptsCountMap[r.userEmail] = (attemptsCountMap[r.userEmail] || 0) + 1
          if (!userScoresMap[r.userEmail]) userScoresMap[r.userEmail] = []
          userScoresMap[r.userEmail].push(Number(r.score) || 0)
        }
      })
      const usersWithStats = users.map(u => {
        const attempts = attemptsCountMap[String(u._id || u.id)] || attemptsCountMap[u.email] || 0
        const scores = userScoresMap[String(u._id || u.id)] || userScoresMap[u.email] || []
        const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0
        return {
          ...u,
          totalAttempts: attempts,
          quizCount: attempts,
          avgScore
        }
      })
      return res.json({ users: usersWithStats, dbSource: 'Memory' })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// DELETE /api/admin/users/:id - Delete user by Admin
app.delete('/api/admin/users/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params
    if (isMongoConnected) {
      await User.findByIdAndDelete(id)
    } else {
      memDB.users = memDB.users.filter(u => u._id !== id && u.id !== id)
    }
    res.json({ message: 'User deleted successfully' })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// PUT /api/admin/users/:id/role - Toggle user role by Admin
app.put('/api/admin/users/:id/role', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params
    const { role } = req.body
    if (isMongoConnected) {
      const updated = await User.findByIdAndUpdate(id, { role }, { new: true }).select('-password')
      return res.json({ user: updated })
    } else {
      const idx = memDB.users.findIndex(u => u._id === id || u.id === id)
      if (idx !== -1) {
        memDB.users[idx].role = role
        const { password: _p, ...rest } = memDB.users[idx]
        return res.json({ user: rest })
      }
      return res.status(404).json({ message: 'User not found' })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// PUT /api/admin/users/:id - Update user details (Name, Email, Role, Status)
app.put('/api/admin/users/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params
    const { name, email, role, status } = req.body

    const updateFields = {}
    if (name && name.trim()) updateFields.name = name.trim()
    if (email && email.trim()) updateFields.email = email.trim().toLowerCase()
    if (role && ['user', 'admin'].includes(role)) updateFields.role = role
    if (status && ['active', 'pending', 'rejected'].includes(status)) updateFields.status = status

    if (isMongoConnected) {
      const updated = await User.findByIdAndUpdate(id, updateFields, { new: true }).select('-password')
      if (!updated) return res.status(404).json({ message: 'User not found' })
      return res.json({ success: true, user: updated, message: 'User updated successfully' })
    } else {
      const idx = memDB.users.findIndex(u => u._id === id || u.id === id)
      if (idx === -1) return res.status(404).json({ message: 'User not found' })
      memDB.users[idx] = { ...memDB.users[idx], ...updateFields }
      const { password: _p, ...rest } = memDB.users[idx]
      return res.json({ success: true, user: rest, message: 'User updated successfully' })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// --- QUIZ ROUTES ---

// Helper function to format and save a quiz
const saveQuizRecord = async (quizInput, userObj) => {
  const {
    title,
    subject,
    category,
    eduLevel,
    difficulty,
    instructions,
    numQuestions,
    timeLimit,
    passingMarks,
    totalMarks,
    published,
    isPublic,
    questions,
    createdByName,
    createdByRole
  } = quizInput

  if (!title || !title.trim()) {
    throw new Error('Quiz title is required')
  }

  if (!questions || !Array.isArray(questions) || !questions.length) {
    throw new Error('At least one question is required')
  }

  const role = userObj?.role || createdByRole || 'user'
  // Both admins and teachers/users creating quizzes want them live unless explicitly turned off
  const isDefaultPublished = published !== undefined ? Boolean(published) : true
  const isDefaultPublic = isPublic !== undefined ? Boolean(isPublic) : true

  const formattedQuestions = questions.map((q, idx) => {
    const rawQuestion = (q.question || '').trim()
    if (!rawQuestion) {
      throw new Error(`Question #${idx + 1} text cannot be empty`)
    }
    const cleanOptions = Array.isArray(q.options)
      ? q.options.map(opt => String(opt || '').trim()).filter(Boolean)
      : []
    if (cleanOptions.length < 2) {
      throw new Error(`Question #${idx + 1} must have at least 2 non-empty options`)
    }
    let correct = Number(q.correct !== undefined ? q.correct : (q.answer !== undefined ? q.answer : 0))
    if (isNaN(correct) || correct < 0 || correct >= cleanOptions.length) {
      correct = 0
    }
    return {
      question: rawQuestion,
      options: cleanOptions,
      correct,
      explanation: (q.explanation || '').trim(),
      marks: Math.max(1, Number(q.marks) || 1)
    }
  })

  const quizData = {
    title: title.trim(),
    subject: (subject || 'General Knowledge').trim(),
    category: (category || subject || 'General').trim(),
    eduLevel: eduLevel || 'Bachelor’s / Undergraduate',
    difficulty: difficulty || 'Medium',
    instructions: (instructions || '').trim(),
    numQuestions: numQuestions || formattedQuestions.length,
    timeLimit: Math.max(30, Number(timeLimit) || (formattedQuestions.length * 60)),
    passingMarks: Math.max(1, Math.min(100, Number(passingMarks) || 50)),
    totalMarks: Number(totalMarks) || (formattedQuestions.reduce((sum, q) => sum + q.marks, 0) * 10),
    published: isDefaultPublished,
    isPublic: isDefaultPublic,
    questions: formattedQuestions,
    createdBy: userObj?.id || userObj?._id || quizInput.createdBy || 'system',
    createdByName: userObj?.name || createdByName || (role === 'admin' ? 'System Admin' : 'Student User'),
    createdByRole: role,
    createdAt: new Date()
  }

  let createdQuiz = null
  if (isMongoConnected) {
    createdQuiz = await Quiz.create(quizData)
  } else {
    createdQuiz = { _id: 'quiz_' + Date.now(), ...quizData, createdAt: new Date().toISOString() }
    memDB.quizzes.unshift(createdQuiz)
  }

  logActivityHelper({
    userId: quizData.createdBy,
    userName: quizData.createdByName,
    role: quizData.createdByRole || 'user',
    action: 'quiz_created',
    category: 'quiz',
    icon: '📝',
    title: 'Quiz Added & Published',
    description: `Quiz "${quizData.title}" (${quizData.questions.length} questions, ${quizData.subject}) was created and is live`,
    metadata: { quizId: createdQuiz._id, subject: quizData.subject }
  }).catch(() => {})

  return createdQuiz
}

// GET /api/quizzes - Fetch quizzes with filtering and role-based visibility
app.get('/api/quizzes', optionalAuthMiddleware, async (req, res) => {
  try {
    const { publishedOnly, myOnly, category, difficulty, search } = req.query
    const currentUserId = req.user?.id
    const isAdmin = req.user?.role === 'admin'

    let queryFilter = {}

    // If requesting user's own quizzes
    if (myOnly === 'true' && currentUserId) {
      queryFilter.createdBy = currentUserId
    } else if (publishedOnly === 'true' && !isAdmin) {
      // Regular user taking a quiz: show published admin quizzes OR public quizzes OR user's own quizzes
      if (currentUserId) {
        queryFilter.$or = [
          { published: { $ne: false }, createdByRole: 'admin' },
          { published: { $ne: false }, isPublic: true },
          { createdBy: currentUserId }
        ]
      } else {
        queryFilter.published = { $ne: false }
      }
    }

    if (category && category !== 'all') {
      queryFilter.category = category
    }

    if (difficulty && difficulty !== 'all') {
      queryFilter.difficulty = difficulty
    }

    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i')
      queryFilter.$or = [
        { title: searchRegex },
        { subject: searchRegex },
        { category: searchRegex }
      ]
    }

    if (isMongoConnected) {
      const dbQuizzes = await Quiz.find(queryFilter).sort({ createdAt: -1 })
      return res.json({ quizzes: dbQuizzes, source: 'MongoDB' })
    } else {
      let filtered = [...memDB.quizzes]

      if (myOnly === 'true' && currentUserId) {
        filtered = filtered.filter(q => q.createdBy === currentUserId)
      } else if (publishedOnly === 'true' && !isAdmin) {
        filtered = filtered.filter(q => {
          if (q.published === false) return false
          if (q.createdByRole === 'admin' || !q.createdByRole || q.isPublic !== false) return true
          if (currentUserId && q.createdBy === currentUserId) return true
          return false
        })
      }

      if (category && category !== 'all') {
        filtered = filtered.filter(q => (q.category || q.subject) === category)
      }

      if (difficulty && difficulty !== 'all') {
        filtered = filtered.filter(q => q.difficulty === difficulty)
      }

      if (search && search.trim()) {
        const s = search.toLowerCase()
        filtered = filtered.filter(q =>
          q.title?.toLowerCase().includes(s) ||
          q.subject?.toLowerCase().includes(s) ||
          q.category?.toLowerCase().includes(s)
        )
      }

      return res.json({ quizzes: filtered, source: 'Memory' })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// GET /api/quizzes/:id - Fetch single quiz by ID
app.get('/api/quizzes/:id', async (req, res) => {
  try {
    const { id } = req.params
    if (isMongoConnected) {
      const quiz = await Quiz.findById(id)
      if (!quiz) return res.status(404).json({ message: 'Quiz not found' })
      return res.json({ quiz })
    } else {
      const quiz = memDB.quizzes.find(q => q._id === id || q.id === id)
      if (!quiz) return res.status(404).json({ message: 'Quiz not found' })
      return res.json({ quiz })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// GET /api/quizzes/user/my - Fetch quizzes created by the current authenticated user
app.get('/api/quizzes/user/my', authMiddleware, async (req, res) => {
  try {
    const userId = String(req.user.id || req.user._id || '')
    const userEmail = req.user.email || ''
    const userName = req.user.name || ''

    if (isMongoConnected) {
      const myQuizzes = await Quiz.find({
        $or: [
          { createdBy: userId },
          { createdBy: userEmail },
          { createdByName: userName }
        ].filter(Boolean)
      }).sort({ createdAt: -1 })
      return res.json({ quizzes: myQuizzes, source: 'MongoDB' })
    } else {
      const myQuizzes = memDB.quizzes.filter(q =>
        q.createdBy === userId ||
        q.createdBy === userEmail ||
        (userName && q.createdByName === userName)
      )
      return res.json({ quizzes: myQuizzes, source: 'Memory' })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// POST /api/quizzes - Save a new quiz
app.post('/api/quizzes', optionalAuthMiddleware, async (req, res) => {
  try {
    const created = await saveQuizRecord(req.body, req.user)
    console.log(`✅ Stored quiz: "${created.title}" (ID: ${created._id})`)
    return res.json({
      success: true,
      quiz: created,
      message: 'Quiz saved successfully'
    })
  } catch (err) {
    res.status(400).json({ message: err.message })
  }
})

// PUT /api/quizzes/:id - Update an existing quiz
app.put('/api/quizzes/:id', optionalAuthMiddleware, async (req, res) => {
  try {
    const { id } = req.params
    const updateData = { ...req.body }

    if (updateData.questions && Array.isArray(updateData.questions)) {
      updateData.questions = updateData.questions.map(q => ({
        question: q.question,
        options: Array.isArray(q.options) ? q.options : [],
        correct: q.correct !== undefined ? Number(q.correct) : (q.answer !== undefined ? Number(q.answer) : 0),
        explanation: q.explanation || '',
        marks: Number(q.marks) || 1
      }))
      updateData.numQuestions = updateData.questions.length
    }

    if (isMongoConnected) {
      const updated = await Quiz.findByIdAndUpdate(id, updateData, { new: true })
      if (!updated) return res.status(404).json({ message: 'Quiz not found' })
      return res.json({ success: true, quiz: updated, message: 'Quiz updated successfully' })
    } else {
      const idx = memDB.quizzes.findIndex(q => q._id === id || q.id === id)
      if (idx === -1) return res.status(404).json({ message: 'Quiz not found' })
      memDB.quizzes[idx] = { ...memDB.quizzes[idx], ...updateData }
      return res.json({ success: true, quiz: memDB.quizzes[idx], message: 'Quiz updated in memory' })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// PATCH /api/quizzes/:id/publish - Toggle publish/unpublish status
app.patch('/api/quizzes/:id/publish', optionalAuthMiddleware, async (req, res) => {
  try {
    const { id } = req.params
    const { published } = req.body

    if (isMongoConnected) {
      const current = await Quiz.findById(id)
      if (!current) return res.status(404).json({ message: 'Quiz not found' })
      const newStatus = published !== undefined ? Boolean(published) : !current.published
      current.published = newStatus
      await current.save()
      return res.json({ success: true, published: newStatus, message: `Quiz is now ${newStatus ? 'Published' : 'Unpublished'}` })
    } else {
      const idx = memDB.quizzes.findIndex(q => q._id === id || q.id === id)
      if (idx === -1) return res.status(404).json({ message: 'Quiz not found' })
      const newStatus = published !== undefined ? Boolean(published) : !memDB.quizzes[idx].published
      memDB.quizzes[idx].published = newStatus
      return res.json({ success: true, published: newStatus, message: `Quiz is now ${newStatus ? 'Published' : 'Unpublished'}` })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// POST /api/quizzes/generate - Backward compatible endpoint
app.post('/api/quizzes/generate', optionalAuthMiddleware, async (req, res) => {
  try {
    const created = await saveQuizRecord(req.body, req.user)
    return res.json({
      success: true,
      quiz: created,
      message: 'Quiz generated and saved'
    })
  } catch (err) {
    res.status(400).json({ message: err.message })
  }
})

// POST /api/quizzes/sync - Sync quizzes from Take Quiz section / localStorage
app.post('/api/quizzes/sync', optionalAuthMiddleware, async (req, res) => {
  try {
    const { quizzes } = req.body
    if (!Array.isArray(quizzes) || quizzes.length === 0) {
      return res.json({ success: true, synced: 0, message: 'No quizzes to sync' })
    }

    let insertedCount = 0
    if (isMongoConnected) {
      for (const q of quizzes) {
        if (!q.title || !q.questions || !q.questions.length) continue
        const existing = await Quiz.findOne({ title: q.title.trim() })
        if (!existing) {
          await saveQuizRecord(q, req.user)
          insertedCount++
        }
      }
      const allDbQuizzes = await Quiz.find().sort({ createdAt: -1 })
      return res.json({
        success: true,
        synced: insertedCount,
        quizzes: allDbQuizzes,
        message: `Synced ${insertedCount} quizzes to MongoDB`
      })
    } else {
      for (const q of quizzes) {
        if (!memDB.quizzes.some(m => m.title === q.title)) {
          memDB.quizzes.unshift({ _id: 'mem_' + Date.now() + Math.random(), ...q })
          insertedCount++
        }
      }
      return res.json({
        success: true,
        synced: insertedCount,
        quizzes: memDB.quizzes,
        message: `Synced ${insertedCount} quizzes to memory`
      })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// DELETE /api/quizzes/:id - Delete a quiz
app.delete('/api/quizzes/:id', optionalAuthMiddleware, async (req, res) => {
  try {
    const { id } = req.params
    if (isMongoConnected) {
      await Quiz.findByIdAndDelete(id)
    } else {
      memDB.quizzes = memDB.quizzes.filter(q => q._id !== id && q.id !== id)
    }
    return res.json({ message: 'Quiz deleted successfully' })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// --- QUESTION BANK ROUTES ---

// GET /api/admin/questions - Aggregate all questions across quizzes with quiz metadata
app.get('/api/admin/questions', optionalAuthMiddleware, async (req, res) => {
  try {
    let allQuizzes = []
    if (isMongoConnected) {
      allQuizzes = await Quiz.find().sort({ createdAt: -1 })
    } else {
      allQuizzes = memDB.quizzes
    }

    const questionBank = []
    allQuizzes.forEach(quiz => {
      if (Array.isArray(quiz.questions)) {
        quiz.questions.forEach((q, idx) => {
          questionBank.push({
            id: `${quiz._id}_${idx}`,
            quizId: quiz._id || quiz.id,
            quizTitle: quiz.title,
            subject: quiz.subject,
            category: quiz.category || quiz.subject || 'General',
            questionIndex: idx,
            question: q.question,
            options: q.options || [],
            correct: q.correct !== undefined ? q.correct : (q.answer !== undefined ? q.answer : 0),
            explanation: q.explanation || '',
            marks: q.marks || 1
          })
        })
      }
    })

    res.json({ questions: questionBank, total: questionBank.length })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// POST /api/admin/questions - Add question to a quiz
app.post('/api/admin/questions', optionalAuthMiddleware, async (req, res) => {
  try {
    const { quizId, question, options, correct, explanation, marks } = req.body
    if (!quizId || !question || !options || !Array.isArray(options) || options.length < 2) {
      return res.status(400).json({ message: 'Quiz ID, question text, and at least 2 options are required' })
    }

    const newQ = {
      question: question.trim(),
      options: options.map(o => String(o).trim()),
      correct: Number(correct) || 0,
      explanation: explanation || '',
      marks: Number(marks) || 1
    }

    if (isMongoConnected) {
      const quiz = await Quiz.findById(quizId)
      if (!quiz) return res.status(404).json({ message: 'Quiz not found' })
      quiz.questions.push(newQ)
      quiz.numQuestions = quiz.questions.length
      await quiz.save()
      return res.json({ success: true, question: newQ, message: 'Question added to question bank successfully' })
    } else {
      const quiz = memDB.quizzes.find(q => q._id === quizId || q.id === quizId)
      if (!quiz) return res.status(404).json({ message: 'Quiz not found' })
      quiz.questions.push(newQ)
      quiz.numQuestions = quiz.questions.length
      return res.json({ success: true, question: newQ, message: 'Question added to memory store' })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// PUT /api/admin/questions/:quizId/:questionIndex - Update a question
app.put('/api/admin/questions/:quizId/:questionIndex', optionalAuthMiddleware, async (req, res) => {
  try {
    const { quizId, questionIndex } = req.params
    const { question, options, correct, explanation, marks } = req.body
    const idx = Number(questionIndex)

    if (isMongoConnected) {
      const quiz = await Quiz.findById(quizId)
      if (!quiz) return res.status(404).json({ message: 'Quiz not found' })
      if (!quiz.questions[idx]) return res.status(404).json({ message: 'Question not found at that index' })

      if (question) quiz.questions[idx].question = question.trim()
      if (options && Array.isArray(options)) quiz.questions[idx].options = options
      if (correct !== undefined) quiz.questions[idx].correct = Number(correct)
      if (explanation !== undefined) quiz.questions[idx].explanation = explanation
      if (marks !== undefined) quiz.questions[idx].marks = Number(marks)

      await quiz.save()
      return res.json({ success: true, question: quiz.questions[idx], message: 'Question updated successfully' })
    } else {
      const quiz = memDB.quizzes.find(q => q._id === quizId || q.id === quizId)
      if (!quiz || !quiz.questions[idx]) return res.status(404).json({ message: 'Question not found' })

      if (question) quiz.questions[idx].question = question.trim()
      if (options && Array.isArray(options)) quiz.questions[idx].options = options
      if (correct !== undefined) quiz.questions[idx].correct = Number(correct)
      if (explanation !== undefined) quiz.questions[idx].explanation = explanation
      if (marks !== undefined) quiz.questions[idx].marks = Number(marks)

      return res.json({ success: true, question: quiz.questions[idx], message: 'Question updated in memory' })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// DELETE /api/admin/questions/:quizId/:questionIndex - Delete a question
app.delete('/api/admin/questions/:quizId/:questionIndex', optionalAuthMiddleware, async (req, res) => {
  try {
    const { quizId, questionIndex } = req.params
    const idx = Number(questionIndex)

    if (isMongoConnected) {
      const quiz = await Quiz.findById(quizId)
      if (!quiz) return res.status(404).json({ message: 'Quiz not found' })
      if (!quiz.questions[idx]) return res.status(404).json({ message: 'Question not found at index' })

      quiz.questions.splice(idx, 1)
      quiz.numQuestions = quiz.questions.length
      await quiz.save()
      return res.json({ success: true, message: 'Question deleted successfully' })
    } else {
      const quiz = memDB.quizzes.find(q => q._id === quizId || q.id === quizId)
      if (!quiz || !quiz.questions[idx]) return res.status(404).json({ message: 'Question not found' })

      quiz.questions.splice(idx, 1)
      quiz.numQuestions = quiz.questions.length
      return res.json({ success: true, message: 'Question deleted from memory' })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// --- SERVER-SIDE SCORE CALCULATION & RESULT PROCESSING ---

// Core evaluator that computes genuine score from answer key and saves result
async function processAndSaveQuizSubmission({
  quizId,
  selectedAnswers = {},
  totalTime = 0,
  violations = 0,
  clientQuestions = [],
  userObj = null,
  overrideBody = {}
}) {
  let targetQuiz = null

  // 1. Look up quiz in MongoDB or memory
  if (quizId) {
    if (isMongoConnected) {
      try {
        targetQuiz = await Quiz.findById(quizId)
      } catch { /* ignore */ }
    }
    if (!targetQuiz) {
      targetQuiz = memDB.quizzes.find(q => q._id === quizId || q.id === quizId)
    }
  }

  // 2. Determine questions pool to score against
  let questionsToScore = []
  if (targetQuiz && Array.isArray(targetQuiz.questions) && targetQuiz.questions.length > 0) {
    questionsToScore = targetQuiz.questions
  } else if (Array.isArray(clientQuestions) && clientQuestions.length > 0) {
    questionsToScore = clientQuestions
  }

  const total = questionsToScore.length || Number(overrideBody.total) || 1
  let correct = 0
  let totalPossibleMarks = 0
  let obtainedMarks = 0

  // 3. Server-side score verification against answer key
  questionsToScore.forEach((q, idx) => {
    const keyAnswer = q.correct !== undefined ? Number(q.correct) : (q.answer !== undefined ? Number(q.answer) : 0)
    const userAnswer = selectedAnswers[idx] !== undefined ? Number(selectedAnswers[idx]) : -1
    const questionMarks = Number(q.marks) || 1
    totalPossibleMarks += questionMarks

    if (userAnswer === keyAnswer) {
      correct++
      obtainedMarks += questionMarks
    }
  })

  // Fallback to provided score only if questions were completely unavailable (offline client emergency)
  if (questionsToScore.length === 0 && overrideBody.score !== undefined) {
    correct = Number(overrideBody.correct) || 0
    obtainedMarks = Number(overrideBody.obtainedMarks) || correct
    totalPossibleMarks = Number(overrideBody.totalMarks) || (total * 10)
  }

  const score = Math.round((correct / total) * 100)
  const wrong = Math.max(0, total - correct)
  const skipped = Math.max(0, total - Object.keys(selectedAnswers).length)
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0
  const passingMarks = targetQuiz?.passingMarks || Number(overrideBody.passingMarks) || 50
  const isPassed = score >= passingMarks
  const grade = score >= 90 ? 'A+' : score >= 75 ? 'A' : score >= 60 ? 'B' : score >= 50 ? 'C' : 'F'
  const status = score >= 75 ? 'Good' : score >= 50 ? 'Moderate' : 'Poor'

  const quizTitle = targetQuiz?.title || overrideBody.quizTitle || 'Quiz Exam'
  const subject = targetQuiz?.subject || overrideBody.subject || 'General Knowledge'
  const difficulty = targetQuiz?.difficulty || overrideBody.difficulty || 'Medium'
  const eduLevel = targetQuiz?.eduLevel || overrideBody.eduLevel || 'Bachelor’s / Undergraduate'

  const userEmail = userObj?.email || overrideBody.userEmail || ''
  const userName = userObj?.name || overrideBody.userName || 'Student'
  const userId = userObj?.id || overrideBody.userId || 'guest'
  const attemptId = overrideBody.attemptId || 'att_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7)

  const resultDoc = {
    userId,
    userName,
    userEmail,
    quizId: String(targetQuiz?._id || quizId || 'quiz_custom'),
    quizTitle,
    subject,
    difficulty,
    eduLevel,
    score,
    correct,
    total,
    wrong,
    skipped,
    accuracy,
    totalTime: Number(totalTime) || 0,
    avgTime: (totalTime / total).toFixed(1),
    grade,
    status,
    passed: isPassed,
    passingMarks,
    totalMarks: totalPossibleMarks || (total * 10),
    obtainedMarks: obtainedMarks || (correct * 10),
    violations: Number(violations) || 0,
    selectedAnswers,
    attemptId,
    certificateId: isPassed ? `OQES-CERT-${attemptId.slice(-8).toUpperCase()}` : '',
    certificateIssued: isPassed,
    emailStatus: userEmail ? 'pending' : 'skipped',
    questions: questionsToScore.map(q => ({
      question: q.question,
      options: q.options || [],
      answer: q.correct !== undefined ? q.correct : (q.answer !== undefined ? q.answer : 0),
      explanation: q.explanation || '',
      marks: q.marks || 1
    })),
    createdAt: new Date()
  }

  let savedDoc = null
  if (isMongoConnected) {
    savedDoc = await QuizResult.create(resultDoc)
    console.log(`💾 Stored Quiz Result in MongoDB: ${savedDoc.userName} scored ${savedDoc.score}% on "${savedDoc.quizTitle}" (ID: ${savedDoc._id})`)
  } else {
    savedDoc = {
      _id: 'res_' + Date.now(),
      ...resultDoc,
      createdAt: new Date().toISOString()
    }
    memDB.quizResults.unshift(savedDoc)
    console.log(`💾 Stored Quiz Result in Memory Store: ${savedDoc.userName} scored ${savedDoc.score}%`)
  }

  // 3b. Ensure Certificate Record in MongoDB whenever candidate passes
  if (isPassed) {
    const certCode = resultDoc.certificateId || `OQES-CERT-${String(savedDoc._id || attemptId).slice(-8).toUpperCase()}`
    const certData = {
      certificateId: certCode,
      quizResultId: String(savedDoc._id),
      userId: String(savedDoc.userId || 'guest'),
      userName: savedDoc.userName || 'Student Candidate',
      userEmail: savedDoc.userEmail || '',
      quizId: String(savedDoc.quizId),
      quizTitle: savedDoc.quizTitle || 'Academic Examination',
      subject: savedDoc.subject || 'General Knowledge',
      score: savedDoc.score,
      percentage: savedDoc.score,
      grade: savedDoc.grade || 'A',
      accuracy: savedDoc.accuracy || 100,
      passingMarks: savedDoc.passingMarks || 50,
      issueDate: savedDoc.createdAt || new Date(),
      verificationCode: `VERIFY-${certCode.replace(/[^A-Za-z0-9]/g, '')}`,
      emailStatus: userEmail ? 'pending' : 'skipped',
      createdAt: new Date()
    }

    if (isMongoConnected) {
      Certificate.findOneAndUpdate(
        { quizResultId: certData.quizResultId },
        { $set: certData },
        { upsert: true, new: true }
      ).catch(e => console.warn('Certificate upsert error:', e.message))
    } else {
      const idx = memDB.certificates.findIndex(c => c.quizResultId === certData.quizResultId)
      if (idx !== -1) {
        memDB.certificates[idx] = { ...memDB.certificates[idx], ...certData }
      } else {
        memDB.certificates.unshift({ _id: 'cert_' + Date.now(), ...certData })
      }
    }
  }

  // 4. Log User Quiz Activity in MongoDB
  logActivityHelper({
    userId: savedDoc.userId || 'guest',
    userName: savedDoc.userName || 'Student',
    userEmail: savedDoc.userEmail || '',
    role: 'user',
    action: 'quiz_submitted',
    category: 'quiz',
    icon: isPassed ? '🏆' : '📝',
    title: `Quiz Submitted: ${savedDoc.quizTitle}`,
    description: `${savedDoc.userName} completed "${savedDoc.quizTitle}" with ${savedDoc.score}% (${isPassed ? 'PASSED' : 'FAILED'})`,
    metadata: { score: savedDoc.score, total: savedDoc.total, correct: savedDoc.correct, passed: isPassed, quizId: savedDoc.quizId }
  }).catch(() => {})

  // 5. Trigger Automatic Email Delivery in background
  if (userEmail && userEmail.includes('@')) {
    // Run asynchronously without blocking the user response
    sendQuizResultEmail(savedDoc).catch(err => {
      console.warn('Background result email error:', err.message)
    })
  }

  return savedDoc
}

// POST /api/results/submit - Modern endpoint for quiz submission with server scoring & email
app.post('/api/results/submit', optionalAuthMiddleware, async (req, res) => {
  try {
    const {
      quizId,
      selectedAnswers,
      totalTime,
      violations,
      questions,
      userName,
      userEmail,
      attemptId
    } = req.body

    const saved = await processAndSaveQuizSubmission({
      quizId,
      selectedAnswers: selectedAnswers || {},
      totalTime,
      violations,
      clientQuestions: questions || [],
      userObj: req.user,
      overrideBody: {
        userName,
        userEmail,
        attemptId,
        ...req.body
      }
    })

    return res.json({
      success: true,
      result: saved,
      emailStatus: saved.emailStatus,
      message: 'Quiz evaluated, result saved, and result email scheduled'
    })
  } catch (err) {
    console.error('Quiz submit error:', err)
    res.status(500).json({ message: err.message })
  }
})

// POST /api/quizzes/submit - Alias endpoint for quiz submission
app.post('/api/quizzes/submit', optionalAuthMiddleware, async (req, res) => {
  try {
    const saved = await processAndSaveQuizSubmission({
      quizId: req.body.quizId,
      selectedAnswers: req.body.selectedAnswers || req.body.selected || {},
      totalTime: req.body.totalTime,
      violations: req.body.violations,
      clientQuestions: req.body.questions || [],
      userObj: req.user,
      overrideBody: req.body
    })

    return res.json({
      success: true,
      result: saved,
      emailStatus: saved.emailStatus,
      message: 'Quiz evaluated, result saved, and result email scheduled'
    })
  } catch (err) {
    console.error('Quiz submit error:', err)
    res.status(500).json({ message: err.message })
  }
})

// POST /api/results - Backward-compatible endpoint that also supports legacy clients
app.post('/api/results', optionalAuthMiddleware, async (req, res) => {
  try {
    const saved = await processAndSaveQuizSubmission({
      quizId: req.body.quizId,
      selectedAnswers: req.body.selected || req.body.selectedAnswers || {},
      totalTime: req.body.totalTime,
      violations: req.body.violations,
      clientQuestions: req.body.questions || [],
      userObj: req.user,
      overrideBody: req.body
    })

    return res.json({
      success: true,
      result: saved,
      source: isMongoConnected ? 'MongoDB' : 'Memory',
      message: 'Quiz result saved successfully'
    })
  } catch (err) {
    console.error('Save result error:', err)
    res.status(500).json({ message: err.message })
  }
})

// GET /api/results - Fetch quiz results
app.get('/api/results', optionalAuthMiddleware, async (req, res) => {
  try {
    const filter = {}
    if (req.query.userId) {
      filter.userId = req.query.userId
    } else if (req.query.my && req.user) {
      filter.userId = req.user.id
    }
    if (req.query.quizId) {
      filter.quizId = req.query.quizId
    }

    if (isMongoConnected) {
      const results = await QuizResult.find(filter).sort({ createdAt: -1 }).limit(100)
      return res.json({ results, source: 'MongoDB' })
    } else {
      let results = [...memDB.quizResults]
      if (filter.userId) {
        results = results.filter(r => r.userId === filter.userId)
      }
      if (filter.quizId) {
        results = results.filter(r => r.quizId === filter.quizId)
      }
      return res.json({ results, source: 'Memory' })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// GET /api/results/my - Fetch current authenticated user's results
app.get('/api/results/my', authMiddleware, async (req, res) => {
  try {
    if (isMongoConnected) {
      const results = await QuizResult.find({ userId: req.user.id }).sort({ createdAt: -1 })
      return res.json({ results, source: 'MongoDB' })
    } else {
      const results = memDB.quizResults.filter(r => r.userId === req.user.id)
      return res.json({ results, source: 'Memory' })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// GET /api/results/stats - Fetch stats
app.get('/api/results/stats', async (req, res) => {
  try {
    if (isMongoConnected) {
      const results = await QuizResult.find()
      const totalAttempts = results.length
      const avgScore = totalAttempts > 0 ? Math.round(results.reduce((s, r) => s + (r.score || 0), 0) / totalAttempts) : 0
      return res.json({
        totalAttempts,
        avgScore,
        results: results.slice(0, 10),
        source: 'MongoDB'
      })
    } else {
      const totalAttempts = memDB.quizResults.length
      const avgScore = totalAttempts > 0 ? Math.round(memDB.quizResults.reduce((s, r) => s + (r.score || 0), 0) / totalAttempts) : 0
      return res.json({
        totalAttempts,
        avgScore,
        results: memDB.quizResults.slice(0, 10),
        source: 'Memory'
      })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// DELETE /api/results/:id - Delete result
app.delete('/api/results/:id', optionalAuthMiddleware, async (req, res) => {
  try {
    const { id } = req.params
    if (isMongoConnected) {
      await QuizResult.findByIdAndDelete(id)
    } else {
      memDB.quizResults = memDB.quizResults.filter(r => r._id !== id && r.id !== id)
    }
    return res.json({ message: 'Result deleted successfully' })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// --- EMAIL MANAGEMENT ROUTES ---

// GET /api/admin/email-config - Safe status of email configuration
app.get('/api/admin/email-config', optionalAuthMiddleware, async (req, res) => {
  res.json({ config: getEmailConfigStatus() })
})

// POST /api/admin/email-config/verify - Test SMTP connection before saving
app.post('/api/admin/email-config/verify', optionalAuthMiddleware, async (req, res) => {
  try {
    const { host, port, secure, user, password } = req.body
    const result = await testSmtpConnection({ host, port, secure, user, password })
    if (result.success) {
      return res.json({ success: true, message: result.message })
    } else {
      return res.status(400).json({ success: false, message: result.error, code: result.code })
    }
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message })
  }
})

// POST /api/admin/email-config - Save SMTP settings to process.env and .env
app.post('/api/admin/email-config', optionalAuthMiddleware, async (req, res) => {
  try {
    const { host, port, secure, user, password, from, fromName, testConnection } = req.body

    // Optional connection verification
    let testResult = null
    if (testConnection && user && (password || process.env.EMAIL_PASSWORD)) {
      testResult = await testSmtpConnection({ host, port, secure, user, password })
      if (!testResult.success) {
        return res.status(400).json({
          success: false,
          message: `Connection test failed: ${testResult.error}`,
          error: testResult.error
        })
      }
    }

    const updatedConfig = await saveEmailConfig({
      host,
      port,
      secure,
      user,
      password,
      from,
      fromName
    })

    return res.json({
      success: true,
      message: 'SMTP email configuration updated and persisted successfully!',
      config: updatedConfig,
      testResult
    })
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message })
  }
})

// POST /api/admin/email-config/generate-test-account - Auto-create free Ethereal test inbox
app.post('/api/admin/email-config/generate-test-account', optionalAuthMiddleware, async (req, res) => {
  try {
    const { account, config } = await generateTestAccount()
    return res.json({
      success: true,
      message: 'Free Ethereal SMTP test account generated and activated successfully!',
      account,
      config
    })
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Could not generate test account: ' + err.message })
  }
})

// GET /api/admin/emails - List all email logs
app.get('/api/admin/emails', optionalAuthMiddleware, async (req, res) => {
  try {
    if (isMongoConnected) {
      const logs = await EmailLog.find().sort({ createdAt: -1 }).limit(100)
      const total = await EmailLog.countDocuments()
      const sent = await EmailLog.countDocuments({ status: 'sent' })
      const failed = await EmailLog.countDocuments({ status: 'failed' })
      const notConfigured = await EmailLog.countDocuments({ status: 'not_configured' })
      return res.json({ logs, stats: { total, sent, failed, notConfigured }, source: 'MongoDB' })
    } else {
      const logs = memDB.emailLogs
      const total = logs.length
      const sent = logs.filter(l => l.status === 'sent').length
      const failed = logs.filter(l => l.status === 'failed').length
      const notConfigured = logs.filter(l => l.status === 'not_configured').length
      return res.json({ logs, stats: { total, sent, failed, notConfigured }, source: 'Memory' })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// POST /api/admin/emails/test - Send test verification email
app.post('/api/admin/emails/test', optionalAuthMiddleware, async (req, res) => {
  try {
    const { recipientEmail } = req.body
    const targetEmail = recipientEmail || req.user?.email || process.env.EMAIL_USER
    if (!targetEmail) {
      return res.status(400).json({ message: 'Recipient email address is required' })
    }
    const result = await sendTestEmail({
      recipientEmail: targetEmail,
      adminName: req.user?.name || 'Administrator'
    })
    res.json({ success: true, message: `Verification email delivered successfully to ${targetEmail}`, result })
  } catch (err) {
    res.status(err.notConfigured ? 400 : 500).json({ success: false, message: err.message, notConfigured: err.notConfigured })
  }
})

// POST /api/admin/emails/:id/retry - Retry sending a failed result email
app.post('/api/admin/emails/:id/retry', optionalAuthMiddleware, async (req, res) => {
  try {
    const { id } = req.params
    const result = await retryEmailLog(id)
    if (result.success) {
      res.json({ success: true, message: 'Email re-dispatched successfully!', result })
    } else {
      res.status(500).json({ success: false, message: result.message || result.error || 'Retry delivery failed', result })
    }
  } catch (err) {
    res.status(500).json({ success: false, message: err.message })
  }
})

// --- CERTIFICATE ROUTES ---

// GET /api/certificates/my - Fetch all certificates earned by logged-in user
app.get('/api/certificates/my', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id
    const userEmail = req.user.email

    if (isMongoConnected) {
      const certs = await Certificate.find({
        $or: [
          { userId },
          { userEmail: userEmail ? userEmail.toLowerCase() : '' }
        ]
      }).sort({ createdAt: -1 })
      return res.json({ certificates: certs, source: 'MongoDB' })
    } else {
      const certs = memDB.certificates.filter(c =>
        c.userId === userId || (userEmail && c.userEmail?.toLowerCase() === userEmail.toLowerCase())
      )
      return res.json({ certificates: certs, source: 'Memory' })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// GET /api/certificates/:id - Fetch single certificate by ID or verification code
app.get('/api/certificates/:id', optionalAuthMiddleware, async (req, res) => {
  try {
    const { id } = req.params
    let cert = null

    if (isMongoConnected) {
      cert = await Certificate.findOne({
        $or: [
          { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null },
          { certificateId: id },
          { quizResultId: id }
        ].filter(Boolean)
      })
    } else {
      cert = memDB.certificates.find(c => c._id === id || c.certificateId === id || c.quizResultId === id)
    }

    if (!cert) {
      return res.status(404).json({ message: 'Certificate not found' })
    }

    return res.json({ certificate: cert })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// GET /api/certificates/:id/pdf - Download or stream complete vector PDF
app.get('/api/certificates/:id/pdf', optionalAuthMiddleware, async (req, res) => {
  try {
    const { id } = req.params
    let cert = null

    if (isMongoConnected) {
      cert = await Certificate.findOne({
        $or: [
          { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null },
          { certificateId: id },
          { quizResultId: id }
        ].filter(Boolean)
      })
    } else {
      cert = memDB.certificates.find(c => c._id === id || c.certificateId === id || c.quizResultId === id)
    }

    // Fallback: check if id is a QuizResult ID directly
    if (!cert) {
      let result = null
      if (isMongoConnected) {
        try { result = await QuizResult.findById(id) } catch { /* ignore */ }
      } else {
        result = memDB.quizResults.find(r => r._id === id || r.id === id)
      }

      if (result && (result.passed || result.score >= (result.passingMarks || 50))) {
        cert = {
          certificateId: `OQES-CERT-${String(result._id || result.id).slice(-8).toUpperCase()}`,
          userName: result.userName || 'Student Candidate',
          quizTitle: result.quizTitle || 'Academic Examination',
          score: result.score || 100,
          grade: result.grade || 'A',
          accuracy: result.accuracy || 100,
          subject: result.subject || 'General Knowledge',
          createdAt: result.createdAt
        }
      }
    }

    if (!cert) {
      cert = {
        certificateId: `OQES-CERT-${String(id || 'OQESVERIFIED').slice(-8).toUpperCase()}`,
        userName: req.query.userName || req.user?.name || 'Student Candidate',
        quizTitle: req.query.quizTitle || 'Academic Examination',
        score: Number(req.query.score) || 100,
        grade: req.query.grade || 'A+',
        accuracy: Number(req.query.accuracy) || 100,
        subject: req.query.subject || 'General Knowledge',
        createdAt: new Date()
      }
    }

    const certId = cert.certificateId?.replace('OQES-CERT-', '') || String(cert._id || 'CERT').slice(-8).toUpperCase()
    const pdfBuffer = generateCertificatePdfBuffer({
      candidateName: cert.userName || 'Student Candidate',
      quizTitle: cert.quizTitle || 'Academic Examination',
      score: cert.score || 100,
      grade: cert.grade || 'A',
      accuracy: cert.accuracy || 100,
      subject: cert.subject || 'General Knowledge',
      dateStr: cert.issueDate || cert.createdAt
        ? new Date(cert.issueDate || cert.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
        : new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      certId
    })

    const filename = `OQES-Certificate-${certId}.pdf`
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.setHeader('Content-Length', pdfBuffer.length)
    return res.end(pdfBuffer)
  } catch (err) {
    console.error('PDF delivery error:', err)
    res.status(500).json({ message: 'Failed to generate certificate PDF: ' + err.message })
  }
})

// GET /api/admin/certificates - All certificates for Admin Console
app.get('/api/admin/certificates', optionalAuthMiddleware, async (req, res) => {
  try {
    let certificates = []
    if (isMongoConnected) {
      certificates = await Certificate.find().sort({ createdAt: -1 })

      // Auto-sync from passing QuizResults to ensure no passed quizzes are missing
      const passingResults = await QuizResult.find({
        $or: [{ passed: true }, { score: { $gte: 50 } }]
      }).sort({ createdAt: -1 })

      const existingCertIds = new Set(certificates.map(c => c.certificateId || c.quizResultId))
      const toInsert = []

      for (const pr of passingResults) {
        const certId = pr.certificateId || `OQES-CERT-${String(pr._id).slice(-8).toUpperCase()}`
        if (!existingCertIds.has(certId) && !existingCertIds.has(String(pr._id))) {
          existingCertIds.add(certId)
          toInsert.push({
            certificateId: certId,
            quizResultId: String(pr._id),
            userId: pr.userId || 'guest',
            userName: pr.userName || 'Student',
            userEmail: pr.userEmail || '',
            quizId: String(pr.quizId),
            quizTitle: pr.quizTitle || 'Academic Exam',
            subject: pr.subject || 'General Knowledge',
            score: pr.score,
            percentage: pr.score,
            grade: pr.grade || (pr.score >= 90 ? 'A+' : pr.score >= 75 ? 'A' : 'B'),
            accuracy: pr.accuracy || 100,
            passingMarks: pr.passingMarks || 50,
            issueDate: pr.createdAt || new Date(),
            verificationCode: `VERIFY-${certId.replace(/[^A-Za-z0-9]/g, '')}`,
            emailStatus: pr.emailStatus || (pr.userEmail ? 'sent' : 'skipped'),
            createdAt: pr.createdAt || new Date()
          })
        }
      }

      if (toInsert.length > 0) {
        try {
          await Certificate.insertMany(toInsert, { ordered: false })
          certificates = await Certificate.find().sort({ createdAt: -1 })
        } catch {}
      }
    } else {
      certificates = memDB.certificates
    }

    const total = certificates.length
    const sent = certificates.filter(c => c.emailStatus === 'sent').length
    const failed = certificates.filter(c => c.emailStatus === 'failed').length
    const pending = certificates.filter(c => c.emailStatus === 'pending').length

    return res.json({
      certificates,
      stats: { total, sent, failed, pending },
      source: isMongoConnected ? 'MongoDB' : 'Memory'
    })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// POST /api/admin/certificates/:id/resend - Admin re-sends certificate email
app.post('/api/admin/certificates/:id/resend', optionalAuthMiddleware, async (req, res) => {
  try {
    const { id } = req.params
    let cert = null

    if (isMongoConnected) {
      cert = await Certificate.findOne({
        $or: [
          { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null },
          { certificateId: id }
        ].filter(Boolean)
      })
    } else {
      cert = memDB.certificates.find(c => c._id === id || c.certificateId === id)
    }

    if (!cert) {
      return res.status(404).json({ message: 'Certificate record not found' })
    }

    // Find result doc
    let resultDoc = null
    if (cert.quizResultId) {
      if (isMongoConnected) {
        try { resultDoc = await QuizResult.findById(cert.quizResultId) } catch { /* ignore */ }
      } else {
        resultDoc = memDB.quizResults.find(r => r._id === cert.quizResultId || r.id === cert.quizResultId)
      }
    }

    if (!resultDoc) {
      resultDoc = {
        _id: cert.quizResultId,
        userName: cert.userName,
        userEmail: cert.userEmail,
        quizTitle: cert.quizTitle,
        score: cert.score,
        total: 10,
        correct: Math.round((cert.score / 100) * 10),
        passed: true,
        grade: cert.grade,
        accuracy: cert.accuracy,
        subject: cert.subject,
        createdAt: cert.issueDate || cert.createdAt
      }
    }

    const emailResult = await sendQuizResultEmail(resultDoc, { isRetry: true })
    if (emailResult.success) {
      if (cert.save) {
        cert.emailStatus = 'sent'
        cert.emailSentAt = new Date()
        cert.emailError = ''
        await cert.save()
      } else {
        cert.emailStatus = 'sent'
        cert.emailSentAt = new Date()
        cert.emailError = ''
      }
      return res.json({ success: true, message: `Certificate email successfully re-sent to ${cert.userEmail}!`, emailResult })
    } else {
      return res.status(500).json({ success: false, message: emailResult.message || emailResult.error || 'Failed to dispatch email', emailResult })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// --- ADMIN DASHBOARD REAL STATISTICS ---

// GET /api/admin/dashboard-stats
app.get('/api/admin/dashboard-stats', optionalAuthMiddleware, async (req, res) => {
  try {
    let usersList = []
    let quizzesList = []
    let resultsList = []
    let emailLogsList = []
    let certificatesList = []

    if (isMongoConnected) {
      [usersList, quizzesList, resultsList, emailLogsList, certificatesList] = await Promise.all([
        User.find({ status: { $ne: 'pending' } }, '-password').sort({ createdAt: -1 }),
        Quiz.find().sort({ createdAt: -1 }),
        QuizResult.find().sort({ createdAt: -1 }),
        EmailLog.find().sort({ createdAt: -1 }),
        Certificate.find().sort({ createdAt: -1 })
      ])
    } else {
      usersList = memDB.users.filter(u => u.status !== 'pending')
      quizzesList = memDB.quizzes
      resultsList = memDB.quizResults
      emailLogsList = memDB.emailLogs
      certificatesList = memDB.certificates
    }

    const totalUsers = usersList.length
    const totalQuizzes = quizzesList.length
    const totalAttempts = resultsList.length
    const completedQuizzes = resultsList.filter(r => r.score !== undefined).length
    const totalQuestions = quizzesList.reduce((sum, q) => sum + (q.questions ? q.questions.length : 0), 0)

    const avgScore = totalAttempts > 0
      ? Math.round(resultsList.reduce((acc, r) => acc + (Number(r.score) || 0), 0) / totalAttempts)
      : 0

    const passCount = resultsList.filter(r => r.passed || (Number(r.score) >= (r.passingMarks || 50))).length
    const failCount = Math.max(0, totalAttempts - passCount)
    const passRate = totalAttempts > 0 ? Math.round((passCount / totalAttempts) * 100) : 0
    const totalCertificates = certificatesList.length

    // Recent user registrations
    const recentUsers = usersList.slice(0, 5)

    // Recent completed quizzes
    const recentAttempts = resultsList.slice(0, 6)

    // Quiz popularity grouping
    const popMap = {}
    resultsList.forEach(r => {
      const qTitle = r.quizTitle || 'Exam'
      if (!popMap[qTitle]) {
        popMap[qTitle] = { title: qTitle, attempts: 0, totalScore: 0, subject: r.subject || 'General' }
      }
      popMap[qTitle].attempts += 1
      popMap[qTitle].totalScore += (Number(r.score) || 0)
    })

    const popularQuizzes = Object.values(popMap)
      .map(item => ({
        ...item,
        avgScore: Math.round(item.totalScore / (item.attempts || 1))
      }))
      .sort((a, b) => b.attempts - a.attempts)
      .slice(0, 5)

    // Attempts over time (last 7 days)
    const trendMap = {}
    const now = new Date()
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(d.getDate() - i)
      const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' })
      trendMap[dayLabel] = 0
    }

    resultsList.forEach(r => {
      if (r.createdAt) {
        const d = new Date(r.createdAt)
        const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' })
        if (trendMap[dayLabel] !== undefined) {
          trendMap[dayLabel] += 1
        }
      }
    })

    const attemptsTrend = Object.entries(trendMap).map(([day, count]) => ({ day, count }))

    // Subject breakdown
    const subjectMap = {}
    quizzesList.forEach(q => {
      const s = q.subject || 'General'
      subjectMap[s] = (subjectMap[s] || 0) + 1
    })

    // Email stats
    const emailStats = {
      total: emailLogsList.length,
      sent: emailLogsList.filter(l => l.status === 'sent').length,
      failed: emailLogsList.filter(l => l.status === 'failed').length,
      notConfigured: emailLogsList.filter(l => l.status === 'not_configured').length
    }

    res.json({
      stats: {
        totalUsers,
        totalQuizzes,
        totalQuestions,
        totalAttempts,
        completedQuizzes,
        avgScore,
        passRate,
        passCount,
        failCount,
        passedUsers: passCount,
        failedUsers: failCount,
        totalCertificates
      },
      recentUsers,
      recentAttempts,
      popularQuizzes,
      attemptsTrend,
      subjectBreakdown: subjectMap,
      emailStats,
      dbSource: isMongoConnected ? 'MongoDB' : 'Memory'
    })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// GET /api/leaderboard - Top performers
app.get('/api/leaderboard', async (req, res) => {
  try {
    const { subject, quizId, timeframe } = req.query
    let results = []
    if (isMongoConnected) {
      results = await QuizResult.find().sort({ score: -1, createdAt: -1 })
    } else {
      results = [...memDB.quizResults]
    }

    // Apply filters if provided
    if (subject && subject !== 'all') {
      results = results.filter(r => (r.subject || '').toLowerCase() === subject.toLowerCase())
    }
    if (quizId && quizId !== 'all') {
      results = results.filter(r => String(r.quizId) === String(quizId))
    }
    if (timeframe && timeframe !== 'all') {
      const now = Date.now()
      let cutoff = 0
      if (timeframe === 'today') cutoff = now - 24 * 60 * 60 * 1000
      else if (timeframe === 'week') cutoff = now - 7 * 24 * 60 * 60 * 1000
      else if (timeframe === 'month') cutoff = now - 30 * 24 * 60 * 60 * 1000
      if (cutoff > 0) {
        results = results.filter(r => new Date(r.createdAt || Date.now()).getTime() >= cutoff)
      }
    }

    // Group by user
    const userMap = {}
    results.forEach(r => {
      const key = r.userId && r.userId !== 'guest' ? r.userId : r.userEmail || r.userName || 'student'
      if (!userMap[key]) {
        userMap[key] = {
          userId: key,
          name: r.userName || 'Student',
          email: r.userEmail || '',
          attempts: 0,
          totalScore: 0,
          highestScore: 0,
          totalCorrect: 0
        }
      }
      userMap[key].attempts++
      userMap[key].totalScore += (Number(r.score) || 0)
      userMap[key].totalCorrect += (Number(r.correct) || 0)
      if (r.score > userMap[key].highestScore) {
        userMap[key].highestScore = r.score
      }
    })

    const leaderboard = Object.values(userMap)
      .map(u => ({
        ...u,
        avgScore: Math.round(u.totalScore / (u.attempts || 1)),
        rankScore: u.highestScore * 0.7 + (u.totalScore / (u.attempts || 1)) * 0.3
      }))
      .sort((a, b) => b.highestScore - a.highestScore || b.avgScore - a.avgScore)
      .slice(0, 50)
      .map((entry, index) => ({
        rank: index + 1,
        ...entry
      }))

    res.json({ leaderboard })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// --- PROCTORING CAMERA ROUTES ---

// POST /api/proctor/stream - Student sends live webcam frame snapshot
app.post('/api/proctor/stream', authMiddleware, async (req, res) => {
  try {
    const { quizId, frame, status } = req.body
    if (!quizId || !frame) {
      return res.status(400).json({ message: 'quizId and frame required' })
    }

    const sessionData = {
      quizId,
      userId: req.user.id,
      userName: req.user.name,
      frame,
      status: status || 'Active Proctoring',
      lastUpdated: new Date()
    }

    if (isMongoConnected) {
      await ProctorSession.findOneAndUpdate(
        { quizId, userId: req.user.id },
        sessionData,
        { upsert: true, new: true }
      )
    } else {
      const idx = memDB.proctorSessions.findIndex(s => s.quizId === quizId && s.userId === req.user.id)
      if (idx !== -1) {
        memDB.proctorSessions[idx] = sessionData
      } else {
        memDB.proctorSessions.push(sessionData)
      }
    }
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// GET /api/proctor/spectate/:quizId - Quiz creator/Admin spectates camera feeds
app.get('/api/proctor/spectate/:quizId', authMiddleware, async (req, res) => {
  try {
    const { quizId } = req.params
    const activeCutoff = new Date(Date.now() - 15000)

    if (isMongoConnected) {
      const sessions = await ProctorSession.find({
        quizId,
        lastUpdated: { $gte: activeCutoff }
      })
      return res.json({ sessions })
    } else {
      const sessions = memDB.proctorSessions.filter(s =>
        s.quizId === quizId && new Date(s.lastUpdated) >= activeCutoff
      )
      return res.json({ sessions })
    }
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// POST /api/proctor/stop - Stop proctoring when quiz ends
app.post('/api/proctor/stop', authMiddleware, async (req, res) => {
  try {
    const { quizId } = req.body
    if (isMongoConnected) {
      await ProctorSession.deleteOne({ quizId, userId: req.user.id })
    } else {
      memDB.proctorSessions = memDB.proctorSessions.filter(s => !(s.quizId === quizId && s.userId === req.user.id))
    }
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

app.listen(PORT, () => {
  console.log(`🚀 Quiz Server running on http://localhost:${PORT}`)
})

export { app, memDB, saveQuizRecord }
export default app
