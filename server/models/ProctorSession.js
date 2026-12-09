import mongoose from 'mongoose'

const proctorSessionSchema = new mongoose.Schema({
  quizId: { type: String, required: true },
  userId: { type: String, required: true },
  userName: { type: String, required: true },
  frame: { type: String, required: true }, // Base64 JPEG data URL of live webcam frame
  status: { type: String, default: 'Active Proctoring' },
  lastUpdated: { type: Date, default: Date.now }
})

proctorSessionSchema.index({ quizId: 1, userId: 1 }, { unique: true })

export default mongoose.models.ProctorSession || mongoose.model('ProctorSession', proctorSessionSchema)
