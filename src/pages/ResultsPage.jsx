import { useEffect, useState, useMemo } from 'react'
import { downloadCertificatePdf } from '../utils/certificateDownloader'
import './ResultsPage.css'

function getGrade(score) {
  if (score >= 90) return { grade: 'A+', label: 'Outstanding',  color: '#10b981', status: 'Good',     emoji: '🏆', statusBadge: 'badge-success' }
  if (score >= 75) return { grade: 'A',  label: 'Good',         color: '#10b981', status: 'Good',     emoji: '✅', statusBadge: 'badge-success' }
  if (score >= 60) return { grade: 'B',  label: 'Moderate',     color: '#f59e0b', status: 'Moderate', emoji: '⚠️', statusBadge: 'badge-warning' }
  if (score >= 50) return { grade: 'C',  label: 'Average',      color: '#f59e0b', status: 'Moderate', emoji: '⚠️', statusBadge: 'badge-warning' }
  return                  { grade: 'F',  label: 'Needs Work',   color: '#f43f5e', status: 'Poor',     emoji: '❌', statusBadge: 'badge-danger'  }
}

function formatDate(dateStr) {
  if (!dateStr) return new Date().toLocaleDateString()
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    })
  } catch {
    return dateStr
  }
}

export default function ResultsPage({ navigate, quizResults, currentUser, goBack }) {
  const [animated, setAnimated] = useState(false)
  const [showCertificate, setShowCertificate] = useState(false)

  // Resolve actual quiz results, preferring passed prop, then localStorage last_result, then history[0]
  const data = useMemo(() => {
    if (quizResults) {
      try {
        localStorage.setItem('oqes_last_result', JSON.stringify(quizResults))
      } catch { /* ignore */ }
      return quizResults
    }

    try {
      const stored = localStorage.getItem('oqes_last_result')
      if (stored) return JSON.parse(stored)
      const history = JSON.parse(localStorage.getItem('oqes_quiz_history') || '[]')
      if (history.length > 0) return history[0]
    } catch { /* ignore */ }

    // Return empty result indicator if user has not yet taken a quiz
    return {
      isEmpty: true,
      score: 0,
      correct: 0,
      total: 0,
      totalTime: 0,
      avgTime: '0',
      questions: [],
      selected: {},
      quizTitle: 'No Quiz Attempted',
      subject: 'N/A',
      difficulty: 'N/A'
    }
  }, [quizResults])

  const userAnswers = useMemo(() => {
    return data.selected || data.selectedAnswers || {}
  }, [data.selected, data.selectedAnswers])

  const { score = 0, correct = 0, total = 0, totalTime = 0, avgTime = '0', questions = [] } = data
  const wrong = Math.max(0, total - correct)
  const answeredCount = Object.keys(userAnswers).length
  const skipped = Math.max(0, total - answeredCount)
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0
  const g = getGrade(score)
  const passingMarks = Number(data.passingMarks) || 50
  const isPassed = data.passed !== undefined ? Boolean(data.passed) : (score >= passingMarks)
  const candidateName = currentUser?.name || data.userName || 'Student Candidate'

  const [dbStatus, setDbStatus] = useState(data?.savedToDb ? 'saved' : 'pending')

  // Email Result State
  const [enteredEmail, setEnteredEmail] = useState(() => {
    return currentUser?.email || data.userEmail || ''
  })
  const [emailSending, setEmailSending] = useState(false)
  const [emailFeedback, setEmailFeedback] = useState(null)

  useEffect(() => {
    if (currentUser?.email || data.userEmail) {
      setEnteredEmail(currentUser?.email || data.userEmail || '')
    }
  }, [currentUser, data.userEmail])

  useEffect(() => {
    const t = setTimeout(() => setAnimated(true), 250)
    return () => clearTimeout(t)
  }, [])

  // Auto-display certificate modal upon passing examination
  useEffect(() => {
    if (isPassed && !data.isEmpty) {
      const timer = setTimeout(() => {
        setShowCertificate(true)
      }, 700)
      return () => clearTimeout(timer)
    }
  }, [isPassed, data.isEmpty])

  // Sync to database if not yet saved and it is a genuine quiz submission
  useEffect(() => {
    if (data.savedToDb || data.isEmpty) return

    if (!data.isDemoFallback && data.score !== undefined) {
      const token = localStorage.getItem('oqes_token')
      const storedUser = JSON.parse(localStorage.getItem('oqes_user') || '{}')
      fetch('http://localhost:5000/api/results', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          quizId: data.quizId || 'quiz_' + Date.now(),
          quizTitle: data.quizTitle || (data.questions?.[0]?.subject ? `${data.questions[0].subject} Exam` : 'Quiz Exam'),
          subject: data.subject || data.questions?.[0]?.subject || 'General Knowledge',
          difficulty: data.difficulty || 'Medium',
          eduLevel: data.eduLevel || 'Bachelor’s / Undergraduate',
          score: data.score,
          correct: data.correct,
          total: data.total,
          wrong,
          skipped,
          accuracy,
          totalTime: data.totalTime || 0,
          avgTime: data.avgTime || '0',
          grade: g.grade,
          status: g.status,
          violations: data.violations || 0,
          selectedAnswers: userAnswers,
          questions: data.questions || [],
          userId: currentUser?.id || currentUser?._id || storedUser.id || storedUser._id || 'guest',
          userName: currentUser?.name || storedUser.name || 'Student',
          userEmail: enteredEmail || currentUser?.email || storedUser.email || ''
        })
      })
        .then(r => {
          if (r.ok) {
            setDbStatus('saved')
            return r.json()
          }
        })
        .then(resData => {
          if (resData?.result?._id) {
            data._id = resData.result._id
            data.savedToDb = true
            try {
              localStorage.setItem('oqes_last_result', JSON.stringify(data))
            } catch { /* ignore */ }
          }
        })
        .catch(e => console.warn('Database result auto-sync:', e.message))
    }
  }, [data, wrong, skipped, accuracy, g.grade, g.status, userAnswers, currentUser, enteredEmail])

  const mins = Math.floor((totalTime || 0) / 60)
  const secs = (totalTime || 0) % 60

  const handleDownloadCert = () => {
    downloadCertificatePdf({
      candidateName: data.userName || currentUser?.name || 'Student Candidate',
      quizTitle: data.quizTitle || 'Academic Examination',
      score: data.score,
      grade: g.grade,
      accuracy: data.accuracy || accuracy,
      subject: data.subject || 'General',
      certId: data.certificateId || data._id || data.id,
      dateStr: data.createdAt || new Date().toISOString()
    })

    try {
      const token = localStorage.getItem('oqes_token')
      fetch('http://localhost:5000/api/activity/log', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          action: 'certificate_downloaded',
          category: 'cert',
          icon: '🎓',
          title: 'Certificate Downloaded',
          description: `${candidateName} downloaded certificate for "${data.quizTitle || 'Academic Examination'}" (Grade ${g.grade})`,
          metadata: { score: data.score, grade: g.grade, certId: data.certificateId || data._id }
        })
      }).catch(() => {})
    } catch {}
  }

  const handlePrintCert = () => {
    setShowCertificate(true)
    setTimeout(() => {
      window.print()
    }, 300)
  }

  // Handler to send result to the entered email
  const handleSendResultEmail = async (e) => {
    if (e) e.preventDefault()
    const targetEmail = enteredEmail ? enteredEmail.trim() : ''
    if (!targetEmail || !targetEmail.includes('@')) {
      setEmailFeedback({ type: 'error', message: 'Please enter a valid email address (e.g., student@example.com).' })
      return
    }

    setEmailSending(true)
    setEmailFeedback(null)

    try {
      const token = localStorage.getItem('oqes_token')
      const res = await fetch('http://localhost:5000/api/results/send-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          email: targetEmail,
          resultId: data._id || data.id,
          resultData: data
        })
      })

      const resData = await res.json()
      if (res.ok && resData.success) {
        setEmailFeedback({
          type: 'success',
          message: resData.message || `Official result summary & certificate PDF sent to ${targetEmail}!`
        })
      } else {
        setEmailFeedback({
          type: 'error',
          message: resData.message || 'Unable to deliver email. Please verify the address and SMTP configuration.'
        })
      }
    } catch (err) {
      setEmailFeedback({
        type: 'error',
        message: `Failed to dispatch email: ${err.message}`
      })
    } finally {
      setEmailSending(false)
    }
  }

  return (
    <div className="results-page">
      <div className="container">
        <div style={{ marginBottom: '16px' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => (goBack ? goBack() : navigate('quiz'))}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.88rem', padding: '6px 14px' }}
          >
            ← Back to Take Quiz
          </button>
        </div>

        {data.isEmpty ? (
          <div className="card text-center anim-fadeInUp" style={{ padding: '60px 24px', maxWidth: '540px', margin: '40px auto' }}>
            <div style={{ fontSize: '3.5rem', marginBottom: '16px' }}>📝</div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '8px' }}>No Exam Results Found</h2>
            <p className="text-muted" style={{ margin: '8px 0 24px', lineHeight: 1.6 }}>
              You have not attempted an examination in this session yet. Take a quiz to view your accurate performance report and earn your official certificate.
            </p>
            <button className="btn btn-primary btn-lg" onClick={() => navigate('quiz')} style={{ padding: '10px 28px' }}>
              🚀 Take an Exam Now
            </button>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="results-header anim-fadeInUp">
              <div className="results-header-inner">
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap' }}>
                  <span className="results-complete-badge">🎉 Examination Completed!</span>
                  <span className="badge badge-success" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    🍃 {dbStatus === 'saved' || data.savedToDb ? 'Stored in Database' : 'Saved Locally'}
                  </span>
                  {isPassed ? (
                    <span className="badge badge-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      🎓 Certificate Earned
                    </span>
                  ) : (
                    <span className="badge badge-danger" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      ⚠️ Passing Mark: {passingMarks}%
                    </span>
                  )}
                </div>
                <h1 className="section-title">Your Examination Results</h1>
                <p className="text-muted" style={{ maxWidth: '600px', margin: '0 auto' }}>
                  Candidate: <strong style={{ color: 'var(--clr-text-primary)' }}>{candidateName}</strong> • {data.quizTitle || 'Academic Exam'}
                </p>
              </div>
            </div>

            {/* Score Hero */}
            <div className="results-score-hero anim-scaleIn delay-1">
              <div className="rsh-ring-wrap">
                <div
                  className="rsh-ring"
                  style={{
                    background: `conic-gradient(${g.color} ${animated ? score : 0}%, rgba(255,255,255,0.04) 0%)`,
                    transition: 'background 1.8s cubic-bezier(0.4,0,0.2,1) 0.3s',
                  }}
                  role="img"
                  aria-label={`Score: ${score}%`}
                >
                  <div className="rsh-inner">
                    <div className="rsh-emoji">{g.emoji}</div>
                    <div className="rsh-score" style={{color: g.color}}>{score}<span>%</span></div>
                    <div className="rsh-grade">Grade {g.grade}</div>
                  </div>
                </div>
              </div>

              <div className="rsh-info">
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <div className={`rsh-status-badge badge ${g.statusBadge}`} style={{fontSize:'1.05rem', padding:'10px 22px'}}>
                    {g.emoji} {g.label} — {g.status} Performance
                  </div>
                  <span className="badge badge-primary">📖 {data.subject || 'General'}</span>
                  {data.violations > 0 && (
                    <span className="badge badge-danger">⚠️ {data.violations} Proctor Warning{data.violations > 1 ? 's' : ''}</span>
                  )}
                </div>

                <div className="rsh-stats-grid">
                  <div className="rsh-stat">
                    <div className="rsh-stat-val" style={{color:'#10b981'}}>✅ {correct}</div>
                    <div className="rsh-stat-lbl">Correct</div>
                  </div>
                  <div className="rsh-stat">
                    <div className="rsh-stat-val" style={{color:'#f43f5e'}}>❌ {wrong}</div>
                    <div className="rsh-stat-lbl">Wrong</div>
                  </div>
                  <div className="rsh-stat">
                    <div className="rsh-stat-val" style={{color:'#94a3b8'}}>— {skipped}</div>
                    <div className="rsh-stat-lbl">Skipped</div>
                  </div>
                  <div className="rsh-stat">
                    <div className="rsh-stat-val" style={{color:'#67e8f9'}}>{accuracy}%</div>
                    <div className="rsh-stat-lbl">Accuracy</div>
                  </div>
                  <div className="rsh-stat">
                    <div className="rsh-stat-val" style={{color:'#fcd34d'}}>{avgTime}s</div>
                    <div className="rsh-stat-lbl">Avg / Question</div>
                  </div>
                  <div className="rsh-stat">
                    <div className="rsh-stat-val" style={{color:'#a5b4fc'}}>{mins}m {secs}s</div>
                    <div className="rsh-stat-lbl">Total Time</div>
                  </div>
                </div>

                {/* Performance bar */}
                <div>
                  <div style={{display:'flex',justifyContent:'space-between',fontSize:'0.8rem',color:'#64748b',marginBottom:'6px'}}>
                    <span>Quiz Performance Index (QPI)</span>
                    <span style={{color:g.color, fontWeight: 700}}>{score} / 100</span>
                  </div>
                  <div className="progress-wrap">
                    <div
                      className="progress-bar"
                      style={{
                        width: animated ? `${score}%` : '0%',
                        background: `linear-gradient(90deg, ${g.color}, ${g.color}aa)`,
                        transition: 'width 1.5s cubic-bezier(0.4,0,0.2,1) 0.5s'
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* QPI Insight */}
            <div className={`alert ${score >= 75 ? 'alert-success' : score >= 50 ? 'alert-warning' : 'alert-danger'} anim-fadeInUp delay-2`}>
              <span style={{fontSize:'1.4rem', flexShrink:0}}>
                {score >= 75 ? '🏆' : score >= 50 ? '💪' : '📚'}
              </span>
              <div>
                <strong>
                  {score >= 75 ? 'Excellent! Your QPI is in the Good range.' :
                   score >= 50 ? 'Keep going! You are in the Moderate range — target 75+ for Good.' :
                   'Below threshold. Your QPI is in the Poor range — practice more!'}
                </strong>
                <div style={{marginTop:'4px', opacity:0.8}}>
                  {score >= 75 ? 'Keep up the great work. Consider attempting harder difficulty modules.' :
                   score >= 50 ? 'Review the questions you got wrong and retry the quiz to improve your QPI.' :
                   'Focus on the fundamentals. Review the answer explanations below before retrying.'}
                </div>
              </div>
            </div>

            {/* Certificate Print & Download Card (Always visible after quiz completion) */}
            <div className="card anim-fadeInUp delay-2" style={{
              background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.14), rgba(6, 182, 212, 0.14))',
              border: '1.5px solid rgba(16, 185, 129, 0.45)',
              padding: '28px 24px',
              margin: '24px 0',
              textAlign: 'center',
              borderRadius: '16px',
              boxShadow: '0 8px 32px rgba(16, 185, 129, 0.15)'
            }}>
              <div style={{ fontSize: '3rem', marginBottom: '8px' }}>🎓</div>
              <span className="badge badge-success" style={{ fontSize: '0.85rem', padding: '6px 14px', marginBottom: '10px' }}>
                Official Academic Verification
              </span>
              <h2 style={{ fontSize: '1.55rem', fontWeight: 800, margin: '8px 0', color: '#ffffff' }}>
                {isPassed
                  ? `Congratulations, ${candidateName}! Your Certificate is Ready!`
                  : `Well Done, ${candidateName}! Your Exam Certificate is Ready!`}
              </h2>
              <p className="text-muted" style={{ maxWidth: '620px', margin: '0 auto 20px', lineHeight: 1.6, fontSize: '0.95rem' }}>
                You completed <strong>{data.quizTitle || 'Academic Examination'}</strong> with a score of <strong>{score}%</strong> ({g.grade} Grade). Your certificate has been verified and saved to your User Panel. You can print or download your official certificate right now.
              </p>
              <div style={{ display: 'flex', gap: '14px', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button
                  id="results-print-cert-btn"
                  className="btn btn-primary btn-lg"
                  style={{ background: 'linear-gradient(135deg, #10b981, #06b6d4)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 16px rgba(16, 185, 129, 0.35)' }}
                  onClick={handlePrintCert}
                >
                  🖨️ Print Certificate
                </button>
                <button
                  id="results-download-pdf-btn"
                  className="btn btn-outline btn-lg"
                  style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '8px', borderColor: '#10b981', color: '#6ee7b7' }}
                  onClick={handleDownloadCert}
                >
                  📥 Download Certificate PDF
                </button>
                <button
                  id="results-show-cert-modal-btn"
                  className="btn btn-ghost btn-lg"
                  style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                  onClick={() => setShowCertificate(true)}
                >
                  📜 View Certificate
                </button>
              </div>
            </div>

            {/* Email Result to Entered Mail Card */}
            <div className="card anim-fadeInUp delay-2" style={{
              background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.08), rgba(168, 85, 247, 0.08))',
              border: '1.5px solid rgba(99, 102, 241, 0.35)',
              padding: '24px',
              margin: '24px 0',
              borderRadius: '16px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                <span style={{ fontSize: '2rem' }}>✉️</span>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: '#ffffff' }}>
                    Send Results to Email
                  </h3>
                  <p className="text-muted" style={{ margin: '4px 0 0', fontSize: '0.9rem' }}>
                    Receive your comprehensive performance breakdown{isPassed ? ' and attached Certificate PDF' : ''} directly in your inbox.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSendResultEmail} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '14px' }}>
                <input
                  type="email"
                  required
                  placeholder="Enter recipient email (e.g., student@example.com)"
                  value={enteredEmail}
                  onChange={(e) => setEnteredEmail(e.target.value)}
                  style={{
                    flex: '1 1 280px',
                    padding: '12px 16px',
                    borderRadius: '10px',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    background: 'rgba(0, 0, 0, 0.35)',
                    color: '#ffffff',
                    fontSize: '0.95rem'
                  }}
                />
                <button
                  type="submit"
                  disabled={emailSending}
                  className="btn btn-primary"
                  style={{
                    padding: '12px 24px',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: 'linear-gradient(135deg, #6366f1, #a855f7)'
                  }}
                >
                  {emailSending ? (
                    <>⏳ Sending...</>
                  ) : (
                    <>📨 Send Result to Email</>
                  )}
                </button>
              </form>

              {emailFeedback && (
                <div
                  style={{
                    marginTop: '14px',
                    padding: '10px 16px',
                    borderRadius: '8px',
                    fontSize: '0.9rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: emailFeedback.type === 'success' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                    border: `1px solid ${emailFeedback.type === 'success' ? 'rgba(16, 185, 129, 0.4)' : 'rgba(239, 68, 68, 0.4)'}`,
                    color: emailFeedback.type === 'success' ? '#6ee7b7' : '#fca5a5'
                  }}
                >
                  <span>{emailFeedback.type === 'success' ? '✅' : '❌'}</span>
                  <span>{emailFeedback.message}</span>
                </div>
              )}
            </div>

            {/* Question-by-Question Review with All Correct Answers */}
            {questions && questions.length > 0 && (
              <div className="question-review anim-fadeInUp delay-3">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '18px' }}>
                  <h2 className="sub-heading" style={{ margin: 0 }}>
                    📋 Question-by-Question Review & Correct Answers ({questions.length} Items)
                  </h2>
                  <div style={{ display: 'flex', gap: '8px', fontSize: '0.85rem' }}>
                    <span className="badge badge-success">✅ {correct} Correct</span>
                    <span className="badge badge-danger">❌ {wrong} Incorrect</span>
                    <span className="badge" style={{ background: 'rgba(148, 163, 184, 0.15)', color: '#94a3b8' }}>— {skipped} Skipped</span>
                  </div>
                </div>

                <div className="review-list">
                  {questions.map((q, i) => {
                    const userRawAns = userAnswers[i] !== undefined ? userAnswers[i] : userAnswers[String(i)]
                    const userAns = userRawAns !== undefined && userRawAns !== null ? Number(userRawAns) : undefined

                    const rawCorrectAns = q.answer !== undefined
                      ? q.answer
                      : (q.correct !== undefined ? q.correct : (q.correctAnswer !== undefined ? q.correctAnswer : 0))
                    const correctAns = Number(rawCorrectAns)

                    const isSkipped = userAns === undefined || isNaN(userAns)
                    const isCorrect = !isSkipped && userAns === correctAns

                    return (
                      <div
                        key={i}
                        className={`review-card ${isCorrect ? 'review-correct' : isSkipped ? 'review-skip' : 'review-wrong'}`}
                        style={{ marginBottom: '20px' }}
                      >
                        <div className="review-header">
                          <div className="review-qnum">
                            <span className="review-result-icon">
                              {isSkipped ? '—' : isCorrect ? '✅' : '❌'}
                            </span>
                            Q{i + 1}
                          </div>
                          <div className="review-badges">
                            <span className="badge badge-primary">{q.subject || data.subject || 'General'}</span>
                            <span className={`badge ${isCorrect ? 'badge-success' : isSkipped ? 'badge-cyan' : 'badge-danger'}`}>
                              {isSkipped ? 'Skipped (0)' : isCorrect ? 'Correct (+1)' : 'Incorrect (0)'}
                            </span>
                          </div>
                        </div>

                        <div className="review-question" style={{ fontSize: '1.05rem', fontWeight: 600, margin: '12px 0 16px' }}>
                          {q.question}
                        </div>

                        {/* Complete Options List with Visual Feedback */}
                        {Array.isArray(q.options) && q.options.length > 0 && (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '8px', marginBottom: '14px' }}>
                            {q.options.map((opt, oIdx) => {
                              const isOptionCorrect = oIdx === correctAns
                              const isOptionSelected = !isSkipped && userAns === oIdx

                              let bg = 'rgba(255, 255, 255, 0.03)'
                              let border = '1px solid rgba(255, 255, 255, 0.08)'
                              let textColor = 'var(--clr-text-secondary)'

                              if (isOptionCorrect) {
                                bg = 'rgba(16, 185, 129, 0.18)'
                                border = '1.5px solid #10b981'
                                textColor = '#6ee7b7'
                              } else if (isOptionSelected && !isOptionCorrect) {
                                bg = 'rgba(239, 68, 68, 0.18)'
                                border = '1.5px solid #ef4444'
                                textColor = '#fca5a5'
                              }

                              return (
                                <div
                                  key={oIdx}
                                  style={{
                                    padding: '10px 14px',
                                    borderRadius: '8px',
                                    background: bg,
                                    border,
                                    color: textColor,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    fontSize: '0.92rem'
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{ fontWeight: 700, opacity: 0.8 }}>{String.fromCharCode(65 + oIdx)}.</span>
                                    <span>{opt}</span>
                                  </div>
                                  <div>
                                    {isOptionCorrect && (
                                      <span style={{ fontSize: '0.78rem', background: '#10b981', color: '#ffffff', padding: '2px 8px', borderRadius: '4px', fontWeight: 700 }}>
                                        ✓ Correct
                                      </span>
                                    )}
                                    {isOptionSelected && !isOptionCorrect && (
                                      <span style={{ fontSize: '0.78rem', background: '#ef4444', color: '#ffffff', padding: '2px 8px', borderRadius: '4px', fontWeight: 700 }}>
                                        ✕ Your Choice
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )}

                        <div className="review-answers" style={{ marginTop: '10px' }}>
                          {isSkipped ? (
                            <div className="review-answer" style={{ color: '#94a3b8' }}>
                              <span>Status:</span> Skipped (No option selected)
                            </div>
                          ) : !isCorrect ? (
                            <div className="review-answer review-your">
                              <span>Your Answer:</span> {q.options?.[userAns] || `Option ${userAns + 1}`}
                            </div>
                          ) : (
                            <div className="review-answer" style={{ color: '#6ee7b7' }}>
                              <span>Your Answer:</span> {q.options?.[userAns] || `Option ${userAns + 1}`} (Correct)
                            </div>
                          )}
                          <div className="review-answer review-correct-ans">
                            <span>Correct Answer:</span> {q.options?.[correctAns] || `Option ${correctAns + 1}`}
                          </div>
                        </div>

                        {q.explanation && (
                          <div className="review-explanation" style={{ marginTop: '12px' }}>
                            💡 <strong>Explanation:</strong> {q.explanation}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Bottom Actions */}
            <div className="results-actions anim-fadeInUp delay-4" style={{ marginTop: '36px', display: 'flex', gap: '14px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                id="go-to-user-panel-btn"
                className="btn btn-primary btn-lg"
                style={{ background: 'linear-gradient(135deg, #10b981, #06b6d4)', boxShadow: '0 4px 18px rgba(16, 185, 129, 0.35)', fontWeight: 700 }}
                onClick={() => navigate('status')}
              >
                👤 Go to User Panel & View All Results →
              </button>

              <button
                id="action-print-cert-btn"
                className="btn btn-outline btn-lg"
                style={{ borderColor: '#06b6d4', color: '#67e8f9', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                onClick={handlePrintCert}
              >
                🖨️ Print Certificate
              </button>
              <button
                id="action-download-cert-btn"
                className="btn btn-outline btn-lg"
                style={{ borderColor: '#10b981', color: '#6ee7b7', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                onClick={handleDownloadCert}
              >
                📥 Download Certificate
              </button>

              <button
                id="retry-quiz-btn"
                className="btn btn-outline btn-lg"
                onClick={() => navigate('quiz')}
              >
                🔄 Retry Quiz
              </button>
              <button
                id="go-home-results-btn"
                className="btn btn-ghost btn-lg"
                onClick={() => navigate('home')}
              >
                🏠 Home
              </button>
            </div>
          </>
        )}
      </div>

      {/* Academic Certificate Modal & Printable View */}
      {showCertificate && (
        <div className="user-modal-backdrop" onClick={() => setShowCertificate(false)}>
          <div className="user-modal-window certificate-modal-window" onClick={e => e.stopPropagation()}>
            <div className="user-modal-header" style={{ borderBottom: 'none', paddingBottom: 0 }}>
              <button className="user-modal-close" onClick={() => setShowCertificate(false)}>✕</button>
            </div>

            <div className="certificate-frame" id="printable-certificate">
              <div className="cert-border-inner">
                <div className="cert-header">
                  <div className="cert-seal">🎓</div>
                  <div className="cert-org-name">ONLINE QUIZ & EXAM SYSTEM (OQES)</div>
                  <div className="cert-org-sub">ACADEMIC EXCELLENCE & VERIFICATION BOARD</div>
                </div>

                <div className="cert-title-block">
                  <h1 className="cert-main-title">{isPassed ? 'Certificate of Achievement' : 'Certificate of Completion'}</h1>
                  <p className="cert-subtitle">THIS RECOGNIZES THAT</p>
                </div>

                <div className="cert-candidate-name">
                  {candidateName}
                </div>

                <p className="cert-body-text">
                  has successfully demonstrated comprehensive subject knowledge and completed the examination
                </p>

                <div className="cert-exam-title">
                  "{data.quizTitle || 'Academic Examination'}"
                </div>

                <div className="cert-details-grid">
                  <div className="cert-detail-item">
                    <span className="cert-detail-lbl">SCORE ACHIEVED</span>
                    <span className="cert-detail-val" style={{ color: g.color }}>
                      {score}%
                    </span>
                  </div>
                  <div className="cert-detail-item">
                    <span className="cert-detail-lbl">GRADE</span>
                    <span className="cert-detail-val">
                      {g.grade}
                    </span>
                  </div>
                  <div className="cert-detail-item">
                    <span className="cert-detail-lbl">ACCURACY</span>
                    <span className="cert-detail-val">
                      {accuracy}%
                    </span>
                  </div>
                  <div className="cert-detail-item">
                    <span className="cert-detail-lbl">SUBJECT</span>
                    <span className="cert-detail-val">
                      {data.subject || 'General'}
                    </span>
                  </div>
                </div>

                <div className="cert-footer">
                  <div className="cert-sig-block">
                    <div className="cert-sig-line">Mit Thummar / Kaushal / Jaksh</div>
                    <div className="cert-sig-title">OQES Examination Board</div>
                  </div>

                  <div className="cert-stamp">
                    <div className="cert-stamp-inner">
                      VERIFIED<br />{isPassed ? '★ PASS ★' : '★ COMPLETED ★'}
                    </div>
                  </div>

                  <div className="cert-sig-block">
                    <div className="cert-sig-line">{formatDate(data.createdAt)}</div>
                    <div className="cert-sig-title">Date Issued</div>
                  </div>
                </div>

                <div className="cert-verification-code">
                  Verification ID: OQES-CERT-{String(data._id || data.id || 'OQESVERIFIED').slice(-8).toUpperCase()}
                </div>
              </div>
            </div>

            <div className="user-modal-footer" style={{ borderTop: 'none', justifyContent: 'center', gap: '16px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                style={{ background: 'linear-gradient(135deg, #10b981, #06b6d4)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                onClick={handleDownloadCert}
              >
                📥 Download Official PDF
              </button>
              <button
                className="btn btn-outline btn-lg"
                onClick={handlePrintCert}
                style={{ fontWeight: 600 }}
              >
                🖨️ Print Certificate
              </button>
              <button
                className="btn btn-ghost btn-lg"
                onClick={() => setShowCertificate(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
