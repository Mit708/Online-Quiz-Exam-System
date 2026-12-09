import nodemailer from 'nodemailer'
import mongoose from 'mongoose'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import EmailLog from './models/EmailLog.js'
import QuizResult from './models/QuizResult.js'
import Certificate from './models/Certificate.js'
import { generateCertificatePdfBuffer } from './generateCertificatePdf.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const envFilePath = path.resolve(__dirname, '../.env')

// In-memory fallback for email logs and certificates if MongoDB is offline
export const memEmailLogs = []
export const memCertificates = []

const isMongoReady = () => Boolean(mongoose.connection && mongoose.connection.readyState === 1)

/**
 * Check if SMTP credentials are provided in the environment
 */
export function isEmailConfigured() {
  const user = process.env.EMAIL_USER
  const pass = process.env.EMAIL_PASSWORD
  return Boolean(user && user.trim() && pass && pass.trim())
}

/**
 * Return safe email configuration status (no sensitive passwords exposed)
 */
export function getEmailConfigStatus() {
  const configured = isEmailConfigured()
  const user = process.env.EMAIL_USER ? process.env.EMAIL_USER.trim() : ''
  const hasPassword = Boolean(process.env.EMAIL_PASSWORD && process.env.EMAIL_PASSWORD.trim())

  return {
    configured,
    mode: configured ? 'Live SMTP Active' : 'Simulated Test Delivery Mode (Active)',
    host: process.env.EMAIL_HOST ? process.env.EMAIL_HOST.trim() : 'smtp.gmail.com',
    port: Number(process.env.EMAIL_PORT) || 587,
    secure: process.env.EMAIL_SECURE === 'true',
    from: process.env.EMAIL_FROM || user || 'no-reply@oqes.com',
    fromName: process.env.EMAIL_FROM_NAME || 'OQES Online Quiz & Exam System',
    user,
    userMasked: user ? user.replace(/(.{2})(.*)(@.*)/, '$1***$3') : 'Not Configured (Using Simulation Mode)',
    hasPassword,
    status: configured ? 'Active & Configured (Live Delivery)' : 'Simulated Test Mode Active (Logs Dispatched Emails)'
  }
}

/**
 * Save SMTP configuration to process.env and persist to .env file
 */
export async function saveEmailConfig({ host, port, secure, user, password, from, fromName }) {
  if (host !== undefined && host !== null) process.env.EMAIL_HOST = String(host).trim()
  if (port !== undefined && port !== null) process.env.EMAIL_PORT = String(port).trim()
  if (secure !== undefined && secure !== null) process.env.EMAIL_SECURE = String(Boolean(secure))
  if (user !== undefined && user !== null) process.env.EMAIL_USER = String(user).trim()
  if (password && password.trim()) process.env.EMAIL_PASSWORD = String(password).trim()
  if (from !== undefined && from !== null) process.env.EMAIL_FROM = String(from).trim() || process.env.EMAIL_USER
  if (fromName !== undefined && fromName !== null) process.env.EMAIL_FROM_NAME = String(fromName).trim()

  // Persist to .env file on disk
  try {
    let envContent = ''
    if (fs.existsSync(envFilePath)) {
      envContent = fs.readFileSync(envFilePath, 'utf8')
    }

    const keyValues = {
      EMAIL_HOST: process.env.EMAIL_HOST || 'smtp.gmail.com',
      EMAIL_PORT: process.env.EMAIL_PORT || '587',
      EMAIL_SECURE: process.env.EMAIL_SECURE || 'false',
      EMAIL_USER: process.env.EMAIL_USER || '',
      EMAIL_PASSWORD: process.env.EMAIL_PASSWORD || '',
      EMAIL_FROM: process.env.EMAIL_FROM || process.env.EMAIL_USER || '',
      EMAIL_FROM_NAME: process.env.EMAIL_FROM_NAME || 'OQES Online Quiz & Exam System'
    }

    for (const [key, val] of Object.entries(keyValues)) {
      const regex = new RegExp(`^${key}=.*$`, 'm')
      if (regex.test(envContent)) {
        envContent = envContent.replace(regex, `${key}=${val}`)
      } else {
        envContent += `\n${key}=${val}`
      }
    }

    fs.writeFileSync(envFilePath, envContent.trim() + '\n', 'utf8')
    console.log('✅ Updated and saved email configuration to .env')
  } catch (fileErr) {
    console.warn('⚠️ Could not write to .env file, updated in-memory environment only:', fileErr.message)
  }

  return getEmailConfigStatus()
}

/**
 * Test SMTP connection using nodemailer verify()
 */
export async function testSmtpConnection(config = null) {
  const user = (config?.user || process.env.EMAIL_USER || '').trim()
  const pass = (config?.password || config?.pass || process.env.EMAIL_PASSWORD || '').trim()
  const host = (config?.host || process.env.EMAIL_HOST || 'smtp.gmail.com').trim()
  const port = Number(config?.port || process.env.EMAIL_PORT) || 587
  const secure = config?.secure !== undefined
    ? Boolean(config.secure)
    : (process.env.EMAIL_SECURE === 'true' || port === 465)

  if (!user || !pass) {
    return {
      success: false,
      code: 'MISSING_CREDENTIALS',
      error: 'Email username and password are required to test SMTP connectivity.'
    }
  }

  try {
    let transporter
    if (host.toLowerCase().includes('gmail.com')) {
      transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass }
      })
    } else {
      transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
        tls: { rejectUnauthorized: false }
      })
    }

    await transporter.verify()
    return {
      success: true,
      message: `Successfully connected and authenticated with ${host}:${port} as "${user}".`
    }
  } catch (err) {
    console.error('SMTP Connection Verify Error:', err)
    let errorMessage = err.message || 'Failed to authenticate with SMTP server'
    const isAuthError = err.code === 'EAUTH' || (err.response && err.response.includes('535')) || errorMessage.includes('535') || errorMessage.toLowerCase().includes('badcredentials')

    if (isAuthError && host.toLowerCase().includes('gmail.com')) {
      errorMessage = 'Gmail authentication failed (535): Google requires a 16-character App Password when connecting via SMTP. Your normal Google password will be rejected. Please create an App Password at https://myaccount.google.com/apppasswords and paste it here.'
    } else if (isAuthError) {
      errorMessage = `Authentication failed for ${user}: Please check that your username and password/app-token are correct.`
    } else if (err.code === 'ESOCKET' || err.code === 'ETIMEDOUT' || err.code === 'ECONNREFUSED') {
      errorMessage = `Could not establish connection to ${host}:${port}. Please verify the host, port (587 or 465), SSL/TLS setting, and network connection.`
    }

    return {
      success: false,
      code: err.code || 'SMTP_ERROR',
      error: errorMessage
    }
  }
}

/**
 * Automatically create a free disposable test account using Ethereal Email
 */
export async function generateTestAccount() {
  const account = await nodemailer.createTestAccount()
  const updatedConfig = await saveEmailConfig({
    host: account.smtp.host,
    port: account.smtp.port,
    secure: account.smtp.secure,
    user: account.user,
    password: account.pass,
    from: account.user,
    fromName: 'OQES Exam Platform (Ethereal Test)'
  })
  return {
    account,
    config: updatedConfig
  }
}

/**
 * Create nodemailer transporter
 */
export function createTransporter(customConfig = null) {
  const host = (customConfig?.host || process.env.EMAIL_HOST || 'smtp.gmail.com').trim()
  const port = Number(customConfig?.port || process.env.EMAIL_PORT) || 587
  const secure = customConfig?.secure !== undefined
    ? Boolean(customConfig.secure)
    : (process.env.EMAIL_SECURE === 'true' || port === 465)
  const user = (customConfig?.user || process.env.EMAIL_USER || '').trim()
  const pass = (customConfig?.password || customConfig?.pass || process.env.EMAIL_PASSWORD || '').trim()

  if (user && pass) {
    if (host.toLowerCase().includes('gmail.com')) {
      return nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass }
      })
    }

    return nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
      tls: {
        rejectUnauthorized: false
      }
    })
  }

  // Safe fallback simulated transporter when no live credentials are configured
  return nodemailer.createTransport({
    jsonTransport: true
  })
}

/**
 * Format duration helper
 */
function formatTime(seconds) {
  if (!seconds || isNaN(seconds)) return '0s'
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  if (m === 0) return `${s}s`
  return `${m}m ${s}s`
}

/**
 * Generate responsive, modern HTML email template with Certificate notification
 */
export function generateQuizResultHtml(result, certId = '') {
  const score = Math.round(Number(result.score) || 0)
  const total = Number(result.total) || 1
  const correct = Number(result.correct) || 0
  const wrong = result.wrong !== undefined ? Number(result.wrong) : Math.max(0, total - correct)
  const skipped = Number(result.skipped) || 0
  const timeTaken = formatTime(result.totalTime)
  const isPass = result.passed !== undefined ? result.passed : (score >= (result.passingMarks || 50))
  const studentName = result.userName || 'Student'
  const quizTitle = result.quizTitle || 'Quiz Exam'
  const dateStr = result.createdAt
    ? new Date(result.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
    : new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })

  const grade = result.grade || (score >= 90 ? 'A+' : score >= 75 ? 'A' : score >= 60 ? 'B' : score >= 50 ? 'C' : 'F')
  const statusColor = isPass ? '#10b981' : '#f43f5e'
  const badgeText = isPass ? 'PASS' : 'FAIL'

  const encouragingNote = isPass
    ? '🎉 Outstanding achievement! You have successfully passed this examination. Your official Certificate of Achievement has been issued and is attached to this email as a PDF.'
    : '💡 Good effort! Review the subject areas and take another attempt to improve your knowledge and earn your certificate.'

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Quiz Results & Certificate - ${quizTitle}</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      background-color: #0a0b1a;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #f1f5f9;
      -webkit-font-smoothing: antialiased;
    }
    .wrapper {
      width: 100%;
      background-color: #0a0b1a;
      padding: 32px 12px;
    }
    .card {
      max-width: 600px;
      margin: 0 auto;
      background: #141530;
      border: 1px solid rgba(99, 102, 241, 0.25);
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
    }
    .header {
      background: linear-gradient(135deg, #1e1b4b 0%, #312e81 100%);
      padding: 32px 24px;
      text-align: center;
      border-bottom: 1px solid rgba(99, 102, 241, 0.3);
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 20px;
      font-weight: 800;
      color: #818cf8;
      letter-spacing: 1px;
      margin-bottom: 8px;
    }
    .header h1 {
      margin: 8px 0 4px;
      font-size: 24px;
      color: #ffffff;
      font-weight: 700;
    }
    .header p {
      margin: 0;
      color: #cbd5e1;
      font-size: 14px;
    }
    .body {
      padding: 32px 28px;
    }
    .score-circle-container {
      text-align: center;
      margin: 20px 0 28px;
    }
    .score-circle {
      display: inline-block;
      width: 120px;
      height: 120px;
      line-height: 120px;
      border-radius: 50%;
      background: #0f1030;
      border: 4px solid ${statusColor};
      color: #ffffff;
      font-size: 36px;
      font-weight: 800;
      box-shadow: 0 0 20px rgba(99, 102, 241, 0.25);
    }
    .badge {
      display: inline-block;
      padding: 6px 18px;
      border-radius: 20px;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.5px;
      text-transform: uppercase;
      background-color: ${isPass ? 'rgba(16, 185, 129, 0.2)' : 'rgba(244, 63, 94, 0.2)'};
      color: ${statusColor};
      border: 1px solid ${statusColor};
      margin-top: 12px;
    }
    .cert-box {
      background: rgba(245, 158, 11, 0.12);
      border: 1.5px solid rgba(245, 158, 11, 0.4);
      border-radius: 12px;
      padding: 16px 20px;
      margin: 22px 0;
      text-align: center;
    }
    .cert-box-title {
      font-weight: 800;
      color: #fbbf24;
      font-size: 16px;
      margin-bottom: 6px;
    }
    .cert-box-desc {
      font-size: 13px;
      color: #f1f5f9;
      line-height: 1.5;
      margin: 0;
    }
    .stats-table {
      width: 100%;
      border-collapse: collapse;
      margin: 24px 0;
      background: #0f1030;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.08);
    }
    .stats-table td {
      padding: 12px 18px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      font-size: 14px;
    }
    .stats-table tr:last-child td {
      border-bottom: none;
    }
    .label {
      color: #94a3b8;
    }
    .val {
      text-align: right;
      font-weight: 600;
      color: #f8fafc;
    }
    .encouragement {
      background: rgba(99, 102, 241, 0.1);
      border-left: 4px solid #6366f1;
      padding: 14px 18px;
      border-radius: 8px;
      font-size: 14px;
      line-height: 1.5;
      color: #cbd5e1;
      margin: 24px 0;
    }
    .cta-container {
      text-align: center;
      margin: 32px 0 16px;
    }
    .btn {
      display: inline-block;
      background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%);
      color: #ffffff !important;
      text-decoration: none;
      padding: 12px 28px;
      border-radius: 8px;
      font-weight: 600;
      font-size: 15px;
    }
    .footer {
      background: #0d0e22;
      padding: 24px;
      text-align: center;
      border-top: 1px solid rgba(255, 255, 255, 0.06);
      font-size: 12px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="card">
      <div class="header">
        <div class="brand">OQES ACADEMIC EXAM SYSTEM</div>
        <h1>Quiz Performance & Certificate</h1>
        <p>Official Record of Examination Completion</p>
      </div>
      <div class="body">
        <p style="font-size: 16px; color: #f1f5f9; margin-top: 0;">
          Hello <strong>${studentName}</strong>,
        </p>
        <p style="font-size: 14px; color: #94a3b8; line-height: 1.6;">
          Thank you for completing your examination! Here is your verified performance record for <strong>${quizTitle}</strong>.
        </p>

        <div class="score-circle-container">
          <div class="score-circle">${score}%</div>
          <div>
            <span class="badge">${badgeText} • Grade ${grade}</span>
          </div>
        </div>

        ${isPass ? `
        <div class="cert-box">
          <div class="cert-box-title">📜 Official Certificate of Achievement Attached</div>
          <p class="cert-box-desc">
            You met the passing criteria (≥${result.passingMarks || 50}%)! Your official verified certificate has been attached to this email as a PDF (<strong>OQES-Certificate-${certId || 'VERIFIED'}.pdf</strong>).
          </p>
        </div>` : ''}

        <table class="stats-table">
          <tr>
            <td class="label">Quiz Title</td>
            <td class="val">${quizTitle}</td>
          </tr>
          <tr>
            <td class="label">Completion Date</td>
            <td class="val">${dateStr}</td>
          </tr>
          <tr>
            <td class="label">Total Questions</td>
            <td class="val">${total}</td>
          </tr>
          <tr>
            <td class="label" style="color: #34d399;">Correct Answers</td>
            <td class="val" style="color: #34d399;">${correct}</td>
          </tr>
          <tr>
            <td class="label" style="color: #f87171;">Incorrect Answers</td>
            <td class="val" style="color: #f87171;">${wrong}</td>
          </tr>
          <tr>
            <td class="label">Unanswered / Skipped</td>
            <td class="val">${skipped}</td>
          </tr>
          <tr>
            <td class="label">Time Taken</td>
            <td class="val">${timeTaken}</td>
          </tr>
          <tr>
            <td class="label">Result Status</td>
            <td class="val" style="color: ${statusColor};">${badgeText}</td>
          </tr>
          ${isPass && certId ? `
          <tr>
            <td class="label">Certificate ID</td>
            <td class="val" style="color: #fbbf24;">OQES-CERT-${String(certId).slice(-8).toUpperCase()}</td>
          </tr>` : ''}
        </table>

        <div class="encouragement">
          💡 <em>${encouragingNote}</em>
        </div>

        <div class="cta-container">
          <a href="http://localhost:5173" class="btn" target="_blank">
            Log in to OQES Student Portal
          </a>
        </div>
      </div>
      <div class="footer">
        <p>This automated result email and certificate was dispatched by the Online Quiz & Exam System (OQES).</p>
        <p>© 2025–26 Online Quiz & Exam System. All rights reserved.</p>
      </div>
    </div>
  </div>
</body>
</html>`
}

/**
 * Generate plain-text alternative for email clients that do not render HTML
 */
export function generateQuizResultText(result, certId = '') {
  const score = Math.round(Number(result.score) || 0)
  const total = Number(result.total) || 1
  const correct = Number(result.correct) || 0
  const wrong = result.wrong !== undefined ? Number(result.wrong) : Math.max(0, total - correct)
  const skipped = Number(result.skipped) || 0
  const timeTaken = formatTime(result.totalTime)
  const isPass = result.passed !== undefined ? result.passed : (score >= (result.passingMarks || 50))
  const studentName = result.userName || 'Student'
  const quizTitle = result.quizTitle || 'Quiz Exam'
  const dateStr = result.createdAt
    ? new Date(result.createdAt).toLocaleString('en-US')
    : new Date().toLocaleString('en-US')

  return `Hello ${studentName},

Congratulations on completing your quiz!

Here is your quiz performance summary:

Quiz: ${quizTitle}
Date: ${dateStr}
Total Questions: ${total}
Correct Answers: ${correct}
Incorrect Answers: ${wrong}
Unanswered Questions: ${skipped}
Your Score: ${correct} / ${total} (${score}%)
Result: ${isPass ? 'PASS' : 'FAIL'}
Time Taken: ${timeTaken}
${isPass ? `Official Certificate ID: OQES-CERT-${String(certId || 'VERIFIED').slice(-8).toUpperCase()}\nYour Certificate of Achievement is attached to this email as a PDF.` : ''}

Thank you for participating!

You can log in to your account at http://localhost:5173 to review your detailed question-by-question performance and certificates.

Best regards,
OQES Quiz Platform Team`
}

/**
 * Send automatic quiz result email after quiz completion with Certificate PDF attachment
 */
export async function sendQuizResultEmail(resultDoc, { isRetry = false } = {}) {
  const recipientEmail = resultDoc.userEmail
  const attemptId = resultDoc.attemptId || String(resultDoc._id || resultDoc.id || Date.now())

  if (!recipientEmail || !recipientEmail.includes('@')) {
    console.log(`ℹ️ Email skipped: No valid recipient email address for attempt ${attemptId}`)
    return { success: false, status: 'skipped', message: 'No recipient email associated with quiz submission' }
  }

  // Idempotency check: prevent duplicate emails for the same attempt unless explicit retry
  if (!isRetry && resultDoc.emailStatus === 'sent') {
    console.log(`ℹ️ Email skipped: Result email already sent for attempt ${attemptId}`)
    return { success: true, status: 'already_sent' }
  }

  const score = Number(resultDoc.score) || 0
  const passingMarks = Number(resultDoc.passingMarks) || 50
  const isPass = resultDoc.passed !== undefined ? Boolean(resultDoc.passed) : (score >= passingMarks)
  const certId = String(resultDoc._id || resultDoc.id || attemptId).slice(-8).toUpperCase()
  const subject = isPass
    ? `🎓 Congratulations! Your Certificate & Quiz Results: ${resultDoc.quizTitle}`
    : `Your Quiz Results Are Ready - ${resultDoc.quizTitle}`

  // 1. If passed, create / ensure Certificate record
  let certRecord = null
  if (isPass) {
    const certData = {
      certificateId: `OQES-CERT-${certId}`,
      quizResultId: String(resultDoc._id || resultDoc.id || attemptId),
      userId: String(resultDoc.userId || 'guest'),
      userName: resultDoc.userName || 'Student Candidate',
      userEmail: recipientEmail,
      quizId: String(resultDoc.quizId || 'quiz'),
      quizTitle: resultDoc.quizTitle || 'Academic Examination',
      subject: resultDoc.subject || 'General Knowledge',
      score,
      percentage: score,
      grade: resultDoc.grade || (score >= 90 ? 'A+' : score >= 75 ? 'A' : score >= 60 ? 'B' : score >= 50 ? 'C' : 'F'),
      accuracy: resultDoc.accuracy || 100,
      passingMarks,
      issueDate: resultDoc.createdAt || new Date(),
      verificationCode: `VERIFY-${certId}-${Date.now().toString(36).toUpperCase()}`,
      emailStatus: 'pending'
    }

    if (isMongoReady()) {
      try {
        const existing = await Certificate.findOne({ quizResultId: certData.quizResultId })
        if (!existing) {
          certRecord = await Certificate.create(certData)
        } else {
          certRecord = existing
        }
      } catch {
        const existingMem = memCertificates.find(c => c.quizResultId === certData.quizResultId)
        if (!existingMem) {
          certRecord = { _id: 'cert_' + Date.now(), ...certData }
          memCertificates.unshift(certRecord)
        } else {
          certRecord = existingMem
        }
      }
    } else {
      const existingMem = memCertificates.find(c => c.quizResultId === certData.quizResultId)
      if (!existingMem) {
        certRecord = { _id: 'cert_' + Date.now(), ...certData }
        memCertificates.unshift(certRecord)
      } else {
        certRecord = existingMem
      }
    }
  }

  const logRecord = {
    recipientEmail,
    recipientName: resultDoc.userName || 'Student',
    quizTitle: resultDoc.quizTitle,
    quizResultId: String(resultDoc._id || resultDoc.id || ''),
    attemptId,
    subject,
    score,
    passed: isPass,
    attemptCount: 1,
    lastAttemptAt: new Date()
  }

  const isLive = isEmailConfigured()

  if (!isLive) {
    console.log(`ℹ️ [Email System] SMTP not configured. Skipping external email transmission for ${recipientEmail}.`)
    logRecord.status = 'not_configured'
    logRecord.error = 'SMTP credentials not configured. Email logged in simulated mode.'
    logRecord.providerMessageId = `sim_${Date.now()}`

    if (isMongoReady()) {
      try {
        await EmailLog.create(logRecord)
      } catch {
        memEmailLogs.unshift({ ...logRecord, _id: 'elog_' + Date.now() })
      }

      try {
        if (resultDoc._id) {
          await QuizResult.findByIdAndUpdate(resultDoc._id, {
            emailStatus: 'not_configured',
            emailError: 'SMTP not configured',
            certificateId: isPass ? `OQES-CERT-${certId}` : '',
            certificateIssued: isPass
          })
        }
      } catch { /* ignore */ }
    } else {
      memEmailLogs.unshift({ ...logRecord, _id: 'elog_' + Date.now() })
    }

    if (certRecord) {
      certRecord.emailStatus = 'not_configured'
      certRecord.emailError = 'SMTP not configured'
      if (certRecord.save) await certRecord.save().catch(() => {})
    }

    return {
      success: false,
      status: 'not_configured',
      message: 'SMTP not configured. Email logged in simulated mode.',
      mode: 'simulated'
    }
  }

  // Proceed with delivery via Live SMTP
  try {
    const transporter = createTransporter()
    const fromAddress = process.env.EMAIL_FROM || process.env.EMAIL_USER || 'no-reply@oqes.com'
    const fromName = process.env.EMAIL_FROM_NAME || 'OQES Online Quiz & Exam System'

    const mailOptions = {
      from: `"${fromName}" <${fromAddress}>`,
      to: recipientEmail,
      subject,
      text: generateQuizResultText(resultDoc, certId),
      html: generateQuizResultHtml(resultDoc, certId)
    }

    // Generate Certificate PDF buffer if student passed and attach to email
    if (isPass) {
      try {
        const pdfBuffer = generateCertificatePdfBuffer({
          candidateName: resultDoc.userName || 'Student Candidate',
          quizTitle: resultDoc.quizTitle || 'Academic Examination',
          score,
          grade: resultDoc.grade || 'A',
          accuracy: resultDoc.accuracy || 100,
          subject: resultDoc.subject || 'General Knowledge',
          dateStr: resultDoc.createdAt
            ? new Date(resultDoc.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
            : new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
          certId
        })

        mailOptions.attachments = [
          {
            filename: `OQES-Certificate-${certId}.pdf`,
            content: pdfBuffer,
            contentType: 'application/pdf'
          }
        ]
        console.log(`📄 Generated certificate PDF attachment for ${recipientEmail} (OQES-Certificate-${certId}.pdf)`)
      } catch (pdfErr) {
        console.warn('PDF generation error for email attachment:', pdfErr.message)
      }
    }

    const info = await transporter.sendMail(mailOptions)
    console.log(`✉️ [Email System] Live SMTP delivered to ${recipientEmail} (Message ID: ${info.messageId || 'sim'})`)

    logRecord.status = 'sent'
    logRecord.providerMessageId = info.messageId || `msg_${Date.now()}`
    logRecord.error = ''

    if (isMongoReady()) {
      try {
        await EmailLog.create(logRecord)
      } catch {
        memEmailLogs.unshift({ ...logRecord, _id: 'elog_' + Date.now() })
      }

      try {
        if (resultDoc._id) {
          await QuizResult.findByIdAndUpdate(resultDoc._id, {
            emailStatus: 'sent',
            emailSentAt: new Date(),
            emailError: '',
            certificateId: isPass ? `OQES-CERT-${certId}` : '',
            certificateIssued: isPass
          })
        }
      } catch { /* ignore */ }
    } else {
      memEmailLogs.unshift({ ...logRecord, _id: 'elog_' + Date.now() })
    }

    if (certRecord) {
      certRecord.emailStatus = 'sent'
      certRecord.emailSentAt = new Date()
      certRecord.emailError = ''
      if (certRecord.save) await certRecord.save().catch(() => {})
    }

    return {
      success: true,
      status: 'sent',
      messageId: info.messageId,
      mode: 'live'
    }
  } catch (err) {
    let errorText = err.message
    if (err.code === 'EAUTH' || errorText.includes('535') || errorText.toLowerCase().includes('badcredentials')) {
      errorText = 'Gmail authentication failed (535): Google requires a 16-character App Password when connecting via SMTP. Please create an App Password at https://myaccount.google.com/apppasswords.'
    }
    console.error(`❌ [Email System] Delivery failed for ${recipientEmail}:`, errorText)

    logRecord.status = 'failed'
    logRecord.error = errorText

    if (isMongoReady()) {
      try {
        await EmailLog.create(logRecord)
      } catch {
        memEmailLogs.unshift({ ...logRecord, _id: 'elog_' + Date.now() })
      }

      try {
        if (resultDoc._id) {
          await QuizResult.findByIdAndUpdate(resultDoc._id, {
            emailStatus: 'failed',
            emailError: errorText,
            certificateId: isPass ? `OQES-CERT-${certId}` : '',
            certificateIssued: isPass
          })
        }
      } catch { /* ignore */ }
    } else {
      memEmailLogs.unshift({ ...logRecord, _id: 'elog_' + Date.now() })
    }

    if (certRecord) {
      certRecord.emailStatus = 'failed'
      certRecord.emailError = errorText
      if (certRecord.save) await certRecord.save().catch(() => {})
    }

    return {
      success: false,
      status: 'failed',
      error: errorText
    }
  }
}

/**
 * Send an administrator verification test email
 */
export async function sendTestEmail({ recipientEmail, adminName }) {
  if (!recipientEmail || !recipientEmail.includes('@')) {
    throw new Error('Valid recipient email address is required')
  }

  const isLive = isEmailConfigured()
  if (!isLive) {
    const errorMsg = 'SMTP credentials are not configured. To send real emails to inboxes, please enter and save your SMTP Host, Email User, and Password / App Password in the SMTP Settings section.'

    const testLog = {
      recipientEmail,
      recipientName: adminName || 'Admin',
      quizTitle: 'System Test Verification (Not Configured)',
      attemptId: 'test_' + Date.now(),
      subject: 'OQES Email Test (Unconfigured)',
      score: 100,
      passed: true,
      status: 'not_configured',
      error: errorMsg,
      attemptCount: 1,
      lastAttemptAt: new Date(),
      providerMessageId: `skip_${Date.now()}`
    }

    if (isMongoReady()) {
      try { await EmailLog.create(testLog) } catch { memEmailLogs.unshift({ ...testLog, _id: 'elog_' + Date.now() }) }
    } else {
      memEmailLogs.unshift({ ...testLog, _id: 'elog_' + Date.now() })
    }

    const err = new Error(errorMsg)
    err.notConfigured = true
    throw err
  }

  const transporter = createTransporter()
  const fromAddress = process.env.EMAIL_FROM || process.env.EMAIL_USER || 'system@oqes.com'
  const fromName = process.env.EMAIL_FROM_NAME || 'OQES Online Quiz & Exam System'

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="background:#0a0b1a; font-family:sans-serif; color:#f1f5f9; padding:24px;">
  <div style="max-width:550px; margin:0 auto; background:#141530; border:1px solid rgba(99,102,241,0.3); border-radius:12px; padding:24px;">
    <h2 style="color:#6366f1; margin-top:0;">OQES Email Delivery Test</h2>
    <p>Hello <strong>${adminName || 'Administrator'}</strong>,</p>
    <p>This is a verification email from your <strong>Online Quiz & Exam System</strong>.</p>
    <div style="background:#0f1030; border-left:4px solid #10b981; padding:12px; margin:16px 0; border-radius:6px;">
      <p style="margin:0; color:#10b981; font-weight:600;">✅ SMTP Live Connection Successful</p>
      <p style="margin:4px 0 0; font-size:13px; color:#94a3b8;">
        Your live SMTP credentials (${process.env.EMAIL_HOST}:${process.env.EMAIL_PORT}) are functioning properly. Transactional emails and PDF certificates will be delivered directly to user inboxes.
      </p>
    </div>
    <p style="font-size:12px; color:#64748b;">Dispatched at ${new Date().toISOString()}</p>
  </div>
</body>
</html>`

  try {
    const info = await transporter.sendMail({
      from: `"${fromName}" <${fromAddress}>`,
      to: recipientEmail,
      subject: `OQES System Verification - Email Test at ${new Date().toLocaleTimeString()}`,
      text: `OQES System Verification: Email delivery test successful! (Live SMTP via ${process.env.EMAIL_HOST})`,
      html
    })

    const testLog = {
      recipientEmail,
      recipientName: adminName || 'Admin',
      quizTitle: 'System Test Verification',
      attemptId: 'test_' + Date.now(),
      subject: 'OQES Email Test',
      score: 100,
      passed: true,
      status: 'sent',
      attemptCount: 1,
      lastAttemptAt: new Date(),
      providerMessageId: info.messageId || `test_${Date.now()}`
    }

    if (isMongoReady()) {
      try {
        await EmailLog.create(testLog)
      } catch {
        memEmailLogs.unshift({ ...testLog, _id: 'elog_' + Date.now() })
      }
    } else {
      memEmailLogs.unshift({ ...testLog, _id: 'elog_' + Date.now() })
    }

    const previewUrl = nodemailer.getTestMessageUrl(info) || null

    return {
      success: true,
      messageId: info.messageId,
      accepted: info.accepted || [recipientEmail],
      previewUrl,
      mode: 'live'
    }
  } catch (err) {
    console.error(`❌ [Email System] Test email failed for ${recipientEmail}:`, err)
    let errorText = err.message
    if (err.code === 'EAUTH' || errorText.includes('535') || errorText.toLowerCase().includes('badcredentials')) {
      errorText = 'Gmail authentication failed (535): Google requires a 16-character App Password when connecting via SMTP. Please create an App Password at https://myaccount.google.com/apppasswords and paste it in SMTP settings.'
    }

    const testLog = {
      recipientEmail,
      recipientName: adminName || 'Admin',
      quizTitle: 'System Test Verification (Failed)',
      attemptId: 'test_' + Date.now(),
      subject: 'OQES Email Test (Failed)',
      score: 100,
      passed: false,
      status: 'failed',
      error: errorText,
      attemptCount: 1,
      lastAttemptAt: new Date(),
      providerMessageId: `fail_${Date.now()}`
    }

    if (isMongoReady()) {
      try {
        await EmailLog.create(testLog)
      } catch {
        memEmailLogs.unshift({ ...testLog, _id: 'elog_' + Date.now() })
      }
    } else {
      memEmailLogs.unshift({ ...testLog, _id: 'elog_' + Date.now() })
    }

    throw new Error(errorText)
  }
}

/**
 * Send password reset email with secure token / PIN
 */
export async function sendPasswordResetEmail({ recipientEmail, resetToken, userName }) {
  if (!recipientEmail || !recipientEmail.includes('@')) {
    throw new Error('Valid recipient email address is required')
  }

  const transporter = createTransporter()
  const fromAddress = process.env.EMAIL_FROM || process.env.EMAIL_USER || 'no-reply@oqes.com'
  const fromName = process.env.EMAIL_FROM_NAME || 'OQES Security Team'

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="background:#0a0b1a; font-family:sans-serif; color:#f1f5f9; padding:24px;">
  <div style="max-width:540px; margin:0 auto; background:#141530; border:1px solid rgba(239,68,68,0.3); border-radius:12px; padding:24px;">
    <h2 style="color:#f43f5e; margin-top:0;">🔒 Password Reset Request</h2>
    <p>Hello <strong>${userName || 'Student'}</strong>,</p>
    <p style="color:#cbd5e1; font-size:14px; line-height:1.6;">
      We received a request to reset the password for your Online Quiz & Exam System (OQES) account.
    </p>
    <div style="background:#0f1030; border-radius:8px; padding:16px; margin:20px 0; text-align:center;">
      <div style="font-size:12px; color:#94a3b8; margin-bottom:6px;">YOUR PASSWORD RESET PIN CODE:</div>
      <div style="font-size:26px; font-weight:800; letter-spacing:4px; color:#38bdf8;">${resetToken}</div>
      <div style="font-size:11px; color:#64748b; margin-top:6px;">Valid for 15 minutes</div>
    </div>
    <p style="font-size:13px; color:#94a3b8;">
      If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.
    </p>
    <p style="font-size:11px; color:#64748b; border-top:1px solid rgba(255,255,255,0.06); padding-top:12px;">
      Online Quiz & Exam System • Automated Security Service
    </p>
  </div>
</body>
</html>`

  try {
    const info = await transporter.sendMail({
      from: `"${fromName}" <${fromAddress}>`,
      to: recipientEmail,
      subject: `[OQES Security] Password Reset Verification Code: ${resetToken}`,
      text: `Your OQES Password Reset Code is: ${resetToken}. Enter this code to reset your password.`,
      html
    })

    // Log in email logs
    const resetLog = {
      recipientEmail,
      recipientName: userName || 'Student',
      quizTitle: 'Account Security: Password Reset',
      attemptId: 'reset_' + Date.now(),
      subject: 'Password Reset Code',
      score: 0,
      passed: false,
      status: 'sent',
      attemptCount: 1,
      lastAttemptAt: new Date(),
      providerMessageId: info.messageId || `rst_${Date.now()}`
    }

    if (isMongoReady()) {
      try {
        await EmailLog.create(resetLog)
      } catch {
        memEmailLogs.unshift({ ...resetLog, _id: 'elog_' + Date.now() })
      }
    } else {
      memEmailLogs.unshift({ ...resetLog, _id: 'elog_' + Date.now() })
    }

    const isSimulated = !isEmailConfigured() || String(info.messageId || '').includes('jsonTransport')
    return {
      success: true,
      deliveredViaSmtp: !isSimulated,
      messageId: info.messageId || 'sim'
    }
  } catch (err) {
    console.warn(`⚠️ [Email System] Password reset SMTP warning for ${recipientEmail}:`, err.message)
    const failLog = {
      recipientEmail,
      recipientName: userName || 'Student',
      quizTitle: 'Account Security: Password Reset (Fallback)',
      attemptId: 'reset_' + Date.now(),
      subject: 'Password Reset Code',
      score: 0,
      passed: false,
      status: 'failed',
      error: err.message,
      attemptCount: 1,
      lastAttemptAt: new Date(),
      providerMessageId: `rst_fail_${Date.now()}`
    }
    if (isMongoReady()) {
      try { await EmailLog.create(failLog) } catch { memEmailLogs.unshift({ ...failLog, _id: 'elog_' + Date.now() }) }
    } else {
      memEmailLogs.unshift({ ...failLog, _id: 'elog_' + Date.now() })
    }
    return {
      success: false,
      deliveredViaSmtp: false,
      simulatedFallback: true,
      error: err.message
    }
  }
}

/**
 * Send account verification email
 */
export async function sendVerificationEmail({ recipientEmail, verificationCode, userName }) {
  if (!recipientEmail || !recipientEmail.includes('@')) {
    throw new Error('Valid recipient email address is required')
  }

  const transporter = createTransporter()
  const fromAddress = process.env.EMAIL_FROM || process.env.EMAIL_USER || 'no-reply@oqes.com'
  const fromName = process.env.EMAIL_FROM_NAME || 'OQES Verification'

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="background:#0a0b1a; font-family:sans-serif; color:#f1f5f9; padding:24px;">
  <div style="max-width:540px; margin:0 auto; background:#141530; border:1px solid rgba(16,185,129,0.3); border-radius:12px; padding:24px;">
    <h2 style="color:#10b981; margin-top:0;">✅ Verify Your Email Address</h2>
    <p>Hello <strong>${userName || 'Student'}</strong>,</p>
    <p style="color:#cbd5e1; font-size:14px; line-height:1.6;">
      Thank you for registering on the Online Quiz & Exam System! Please verify your email address to activate your full examination privileges.
    </p>
    <div style="background:#0f1030; border-radius:8px; padding:16px; margin:20px 0; text-align:center;">
      <div style="font-size:12px; color:#94a3b8; margin-bottom:6px;">VERIFICATION CODE:</div>
      <div style="font-size:26px; font-weight:800; letter-spacing:4px; color:#10b981;">${verificationCode}</div>
    </div>
    <p style="font-size:11px; color:#64748b; border-top:1px solid rgba(255,255,255,0.06); padding-top:12px;">
      Online Quiz & Exam System • Student Verification Board
    </p>
  </div>
</body>
</html>`

  const info = await transporter.sendMail({
    from: `"${fromName}" <${fromAddress}>`,
    to: recipientEmail,
    subject: `[OQES] Verify Your Email Address (Code: ${verificationCode})`,
    text: `Your OQES verification code is: ${verificationCode}`,
    html
  })

  return { success: true, messageId: info.messageId || 'sim' }
}

/**
 * Send welcome email on registration
 */
export async function sendWelcomeEmail({ recipientEmail, userName, role }) {
  if (!recipientEmail || !recipientEmail.includes('@')) return

  try {
    const transporter = createTransporter()
    const fromAddress = process.env.EMAIL_FROM || process.env.EMAIL_USER || 'welcome@oqes.com'
    const fromName = process.env.EMAIL_FROM_NAME || 'OQES Admissions'

    const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="background:#0a0b1a; font-family:sans-serif; color:#f1f5f9; padding:24px;">
  <div style="max-width:540px; margin:0 auto; background:#141530; border:1px solid rgba(99,102,241,0.3); border-radius:12px; padding:24px;">
    <h2 style="color:#6366f1; margin-top:0;">🎓 Welcome to OQES Examination Platform!</h2>
    <p>Hello <strong>${userName}</strong>,</p>
    <p style="color:#cbd5e1; font-size:14px; line-height:1.6;">
      Your account has been registered successfully as a <strong>${role === 'admin' ? 'Administrator' : 'Student Candidate'}</strong>.
    </p>
    <p style="color:#94a3b8; font-size:13px; line-height:1.5;">
      You can now log in to participate in academic quizzes, track your performance index, earn verified certificates, and review your leaderboard rankings.
    </p>
    <div style="text-align:center; margin:24px 0;">
      <a href="http://localhost:5173" style="display:inline-block; background:linear-gradient(135deg, #6366f1, #8b5cf6); color:#fff; text-decoration:none; padding:12px 28px; border-radius:8px; font-weight:700;">
        Launch OQES Portal
      </a>
    </div>
    <p style="font-size:11px; color:#64748b; border-top:1px solid rgba(255,255,255,0.06); padding-top:12px;">
      Online Quiz & Exam System • Admissions & Assessment
    </p>
  </div>
</body>
</html>`

    await transporter.sendMail({
      from: `"${fromName}" <${fromAddress}>`,
      to: recipientEmail,
      subject: `Welcome to Online Quiz & Exam System, ${userName}!`,
      text: `Welcome to OQES, ${userName}! Your account has been registered.`,
      html
    })
  } catch (e) {
    console.warn('Welcome email notice:', e.message)
  }
}

/**
 * Retry sending a previously failed result email
 */
export async function retryEmailLog(logId) {
  let log = null
  let isMongo = true

  try {
    log = await EmailLog.findById(logId)
  } catch {
    isMongo = false
    log = memEmailLogs.find(l => l._id === logId || l.id === logId)
  }

  if (!log) {
    throw new Error('Email log record not found')
  }

  if (log.status === 'sent') {
    return { success: true, message: 'Email was already delivered successfully' }
  }

  // Look up result doc
  let resultDoc = null
  if (log.quizResultId) {
    try {
      resultDoc = await QuizResult.findById(log.quizResultId)
    } catch { /* ignore */ }
  }

  if (!resultDoc) {
    // Reconstruct minimal result doc from log
    resultDoc = {
      _id: log.quizResultId,
      userEmail: log.recipientEmail,
      userName: log.recipientName,
      quizTitle: log.quizTitle,
      score: log.score,
      total: 10,
      correct: Math.round((log.score / 100) * 10),
      passed: log.passed,
      createdAt: log.createdAt || log.lastAttemptAt
    }
  }

  // Increment attempt count
  if (isMongo && log.save) {
    log.attemptCount = (log.attemptCount || 1) + 1
    log.lastAttemptAt = new Date()
    await log.save()
  } else {
    log.attemptCount = (log.attemptCount || 1) + 1
    log.lastAttemptAt = new Date()
  }

  const result = await sendQuizResultEmail(resultDoc, { isRetry: true })
  return result
}
