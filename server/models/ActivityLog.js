import mongoose from 'mongoose'

const activityLogSchema = new mongoose.Schema(
  {
    userId: { type: String, default: 'guest' },
    userName: { type: String, default: 'Anonymous User' },
    userEmail: { type: String, default: '' },
    role: { type: String, enum: ['user', 'student', 'admin', 'guest'], default: 'user' },
    action: { type: String, required: true }, // e.g., 'quiz_started', 'quiz_completed', 'user_registered', 'admin_quiz_created', etc.
    category: {
      type: String,
      enum: ['quiz', 'auth', 'admin', 'certificate', 'email', 'user'],
      default: 'quiz'
    },
    icon: { type: String, default: '📝' },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    ipAddress: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
)

// Index for fast activity queries by user and category
activityLogSchema.index({ userId: 1, createdAt: -1 })
activityLogSchema.index({ category: 1, createdAt: -1 })
activityLogSchema.index({ createdAt: -1 })

export default mongoose.models.ActivityLog || mongoose.model('ActivityLog', activityLogSchema)
