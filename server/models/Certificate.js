import mongoose from 'mongoose'

const certificateSchema = new mongoose.Schema({
  certificateId: { type: String, required: true, unique: true },
  quizResultId: { type: String, required: true },
  userId: { type: String, default: 'guest' },
  userName: { type: String, required: true },
  userEmail: { type: String, default: '' },
  quizId: { type: String, required: true },
  quizTitle: { type: String, required: true },
  subject: { type: String, default: 'General Knowledge' },
  score: { type: Number, required: true },
  percentage: { type: Number, required: true },
  grade: { type: String, default: 'A' },
  accuracy: { type: Number, default: 100 },
  passingMarks: { type: Number, default: 50 },
  issueDate: { type: Date, default: Date.now },
  verificationCode: { type: String, required: true },
  emailStatus: {
    type: String,
    enum: ['sent', 'failed', 'pending', 'not_configured', 'skipped'],
    default: 'pending'
  },
  emailSentAt: { type: Date },
  emailError: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now }
})

export default mongoose.models.Certificate || mongoose.model('Certificate', certificateSchema)

