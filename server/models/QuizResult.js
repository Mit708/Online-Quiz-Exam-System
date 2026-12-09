import mongoose from 'mongoose'

const quizResultSchema = new mongoose.Schema({
  userId: { type: String, default: 'guest' },
  userName: { type: String, default: 'Student' },
  userEmail: { type: String, default: '' },
  quizId: { type: String, required: true },
  quizTitle: { type: String, required: true },
  subject: { type: String, default: 'General Knowledge' },
  difficulty: { type: String, default: 'Medium' },
  eduLevel: { type: String, default: 'Bachelor’s / Undergraduate' },
  score: { type: Number, required: true }, // 0 to 100 percentage
  correct: { type: Number, required: true },
  total: { type: Number, required: true },
  wrong: { type: Number, default: 0 },
  skipped: { type: Number, default: 0 },
  accuracy: { type: Number, default: 0 },
  totalTime: { type: Number, default: 0 }, // seconds
  avgTime: { type: String, default: '0' },
  grade: { type: String, default: 'F' },
  status: { type: String, default: 'Moderate' }, // Good, Moderate, Poor
  passed: { type: Boolean, default: false },
  passingMarks: { type: Number, default: 50 },
  totalMarks: { type: Number, default: 100 },
  obtainedMarks: { type: Number, default: 0 },
  violations: { type: Number, default: 0 }, // Proctor violations
  selectedAnswers: { type: mongoose.Schema.Types.Mixed, default: {} },
  questions: [{
    question: String,
    options: [String],
    answer: Number,
    explanation: String,
    marks: Number
  }],
  attemptId: { type: String, default: '' },
  certificateId: { type: String, default: '' },
  certificateIssued: { type: Boolean, default: false },
  emailStatus: {
    type: String,
    enum: ['sent', 'failed', 'pending', 'not_configured', 'skipped'],
    default: 'pending'
  },
  emailSentAt: { type: Date },
  emailError: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now }
})

export default mongoose.models.QuizResult || mongoose.model('QuizResult', quizResultSchema)
