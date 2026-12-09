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

  useEffect(() => {
    const t = setTimeout(() => setAnimated(true), 250)
    return () => clearTimeout(t)
  }, [])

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

    // Fallback demo data ONLY if user directly opened /results without ever taking a quiz
    return {
      score: 80,
      correct: 8,
      total: 10,
      totalTime: 342,
      avgTime: '34.2',
      questions: [],
      selected: {},
      quizTitle: 'General IT Knowledge Exam',
      subject: 'Information Technology',
      difficulty: 'Medium',
      isDemoFallback: true
    }
  }, [quizResults])

  const [dbStatus, setDbStatus] = useState(data?.savedToDb ? 'saved' : 'pending')

  const userAnswers = useMemo(() => {
    return data.selected || data.selectedAnswers || {}
  }, [data.selected, data.selectedAnswers])

  const { score, correct, total, totalTime, avgTime, questions } = data
  const wrong = total - correct
  const skipped = total - Object.keys(userAnswers).length
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0
  const g = getGrade(score)

  // Sync to database if not yet saved and it is a genuine quiz submission
  useEffect(() => {
    if (data.savedToDb) return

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
          userEmail: currentUser?.email || storedUser.email || ''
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
  }, [data, wrong, skipped, accuracy, g.grade, g.status, userAnswers, currentUser])

  const mins = Math.floor((totalTime || 0) / 60)
  const secs = (totalTime || 0) % 60
  const candidateName = currentUser?.name || data.userName || 'Student Candidate'
  const passingMarks = Number(data.passingMarks) || 50
  const isPassed = data.passed !== undefined ? Boolean(data.passed) : (score >= passingMarks)

  const handleDownloadCert = () => {
    downloadCertificatePdf({
      candidateName: data.userName || currentUser?.name || 'Student Candidate',
      quizTitle: data.quizTitle || 'Academic Examination',
      score: data.score,
      grade: g.grade,
      accuracy: data.accuracy,
      subject: data.subject,
      certId: data.certificateId || data._id || data.id,
      dateStr: data.createdAt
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

        {/* Header */}
        <div className="results-header anim-fadeInUp">
          <div className="results-header-inner">
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap' }}>
              <span className="results-complete-badge">🎉 Examination Completed!</span>
              <span className="badge badge-success" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span className="live-pulse-dot" style={{ width: '6px', height: '6px' }} />
                🍃 {dbStatus === 'saved' || data.savedToDb ? 'Stored in Database' : 'Saved Locally & Synchronizing'}
              </span>
            </div>
            <h1 className="section-title">Your Examination Results</h1>
            <p className="text-muted" style={{ maxWidth: '600px', margin: '0 auto' }}>
              Candidate: <strong style={{ color: 'var(--clr-text-primary)' }}>{candidateName}</strong> • {data.quizTitle || 'Academic Exam'}
            </p>

            {/* Automatic Result Email Banner */}
            {(currentUser?.email || data.userEmail) && (
              <div
                style={{
                  marginTop: '16px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 18px',
                  borderRadius: '100px',
                  background: data.emailStatus === 'sent' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(99, 102, 241, 0.15)',
                  border: `1px solid ${data.emailStatus === 'sent' ? 'rgba(16, 185, 129, 0.35)' : 'rgba(99, 102, 241, 0.35)'}`,
                  fontSize: '0.85rem',
                  color: data.emailStatus === 'sent' ? '#6ee7b7' : '#c7d2fe',
                  boxShadow: '0 4px 15px rgba(0,0,0,0.3)'
                }}
              >
                <span>✉️</span>
                <span>
                  {data.emailStatus === 'sent'
                    ? <>Official performance summary emailed to <strong>{currentUser?.email || data.userEmail}</strong></>
                    : <>Result dispatch scheduled for <strong>{currentUser?.email || data.userEmail}</strong></>}
                </span>
              </div>
            )}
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

        {/* Question Review */}
        {questions && questions.length > 0 && (
          <div className="question-review anim-fadeInUp delay-3">
            <h2 className="sub-heading">📋 Question-by-Question Review ({questions.length} Items)</h2>
            <div className="review-list">
              {questions.map((q, i) => {
                const userAns = userAnswers[i]
                const correctAns = q.answer !== undefined ? q.answer : (q.correct !== undefined ? q.correct : 0)
                const isCorrect = userAns === correctAns
                const isSkipped = userAns === undefined
                const handleDownloadCert = () => {
    downloadCertificatePdf({
      candidateName: data.userName || currentUser?.name || 'Student Candidate',
      quizTitle: data.quizTitle || 'Academic Examination',
      score: data.score,
      grade: g.grade,
      accuracy: data.accuracy,
      subject: data.subject,
      certId: data.certificateId || data._id || data.id,
      dateStr: data.createdAt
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

  return (
                  <div
                    key={i}
                    className={`review-card ${isCorrect ? 'review-correct' : isSkipped ? 'review-skip' : 'review-wrong'}`}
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
                          {isSkipped ? 'Skipped' : isCorrect ? 'Correct (+1)' : 'Incorrect (0)'}
                        </span>
                      </div>
                    </div>
                    <div className="review-question">{q.question}</div>
                    <div className="review-answers">
                      {userAns !== undefined && !isCorrect && (
                        <div className="review-answer review-your">
                          <span>Your Answer:</span> {q.options?.[userAns] || `Option ${userAns + 1}`}
                        </div>
                      )}
                      <div className="review-answer review-correct-ans">
                        <span>Correct Answer:</span> {q.options?.[correctAns] || `Option ${correctAns + 1}`}
                      </div>
                    </div>
                    {q.explanation && (
                      <div className="review-explanation">
                        💡 <strong>Explanation:</strong> {q.explanation}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Actions with Primary Route to User Panel */}
        <div className="results-actions anim-fadeInUp delay-4">
          <button
            id="go-to-user-panel-btn"
            className="btn btn-primary btn-lg"
            style={{ background: 'linear-gradient(135deg, #10b981, #06b6d4)', boxShadow: '0 4px 18px rgba(16, 185, 129, 0.35)', fontWeight: 700 }}
            onClick={() => navigate('status')}
          >
            👤 Go to User Panel & View All Results →
          </button>
          {isPassed ? (
            <button
              id="view-cert-results-btn"
              className="btn btn-primary btn-lg"
              onClick={() => setShowCertificate(true)}
              style={{ background: 'linear-gradient(135deg, #10b981, #06b6d4)', fontWeight: 700 }}
            >
              📜 View Academic Certificate
            </button>
          ) : (
            <div style={{ display: 'inline-flex', alignItems: 'center', padding: '10px 20px', borderRadius: '100px', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#fca5a5', fontSize: '0.88rem' }}>
              🎯 Passing Mark: {passingMarks}% (Score {score}% — Certificate Not Earned)
            </div>
          )}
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
      </div>

      {/* Academic Certificate Modal */}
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
                  <h1 className="cert-main-title">Certificate of Achievement</h1>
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
                      VERIFIED<br />★ PASS ★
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
                onClick={() => window.print()}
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
