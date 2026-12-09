import mongoose from 'mongoose'

const emailLogSchema = new mongoose.Schema({
  recipientEmail: { type: String, required: true },
  recipientName: { type: String, default: 'Student' },
  quizTitle: { type: String, required: true },
  quizResultId: { type: String, default: '' },
  attemptId: { type: String, default: '' },
  subject: { type: String, default: 'Quiz Results' },
  score: { type: Number, default: 0 },
  passed: { type: Boolean, default: false },
  status: {
    type: String,
    enum: ['sent', 'failed', 'simulated', 'not_configured'],
    default: 'pending'
  },
  attemptCount: { type: Number, default: 1 },
  lastAttemptAt: { type: Date, default: Date.now },
  error: { type: String, default: '' },
  providerMessageId: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now }
})

export default mongoose.models.EmailLog || mongoose.model('EmailLog', emailLogSchema)
