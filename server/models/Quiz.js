import mongoose from 'mongoose'

const questionSchema = new mongoose.Schema({
  question: { type: String, required: true },
  options: [{ type: String, required: true }],
  correct: { type: Number, required: true },
  explanation: { type: String, default: '' },
  marks: { type: Number, default: 1 }
}, { _id: false })

const quizSchema = new mongoose.Schema({
  title: { type: String, required: true },
  subject: { type: String, required: true },
  category: { type: String, default: '' },
  eduLevel: { type: String, default: 'Bachelor’s / Undergraduate' },
  difficulty: { type: String, default: 'Medium' },
  instructions: { type: String, default: '' },
  numQuestions: { type: Number },
  timeLimit: { type: Number, default: 300 }, // seconds
  passingMarks: { type: Number, default: 50 }, // percentage
  totalMarks: { type: Number, default: 100 },
  published: { type: Boolean, default: true },
  isPublic: { type: Boolean, default: true }, // admin quizzes public; user quizzes private unless shared
  questions: [questionSchema],
  createdBy: { type: String, default: 'system' }, // userId or 'system'
  createdByName: { type: String, default: 'System Admin' },
  createdByRole: { type: String, default: 'admin' }, // 'admin' | 'user'
  createdAt: { type: Date, default: Date.now }
})

export default mongoose.models.Quiz || mongoose.model('Quiz', quizSchema)
