import { useState, useEffect, useMemo, useCallback } from 'react'
import { downloadCertificatePdf } from '../utils/certificateDownloader'
import './QuizStatusPage.css'

function getGradeInfo(score) {
  if (score >= 90) return { grade: 'A+', label: 'Outstanding',  color: '#10b981', status: 'Good',     emoji: '🏆', badge: 'badge-success' }
  if (score >= 75) return { grade: 'A',  label: 'Good',         color: '#10b981', status: 'Good',     emoji: '✅', badge: 'badge-success' }
  if (score >= 60) return { grade: 'B',  label: 'Moderate',     color: '#f59e0b', status: 'Moderate', emoji: '⚠️', badge: 'badge-warning' }
  if (score >= 50) return { grade: 'C',  label: 'Average',      color: '#f59e0b', status: 'Moderate', emoji: '⚠️', badge: 'badge-warning' }
  return                  { grade: 'F',  label: 'Needs Work',   color: '#f43f5e', status: 'Poor',     emoji: '❌', badge: 'badge-danger'  }
}

function formatDuration(seconds) {
  if (!seconds || isNaN(seconds)) return '0s'
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  if (m === 0) return `${s}s`
  return `${m}m ${s}s`
}

function formatDate(dateStr) {
  if (!dateStr) return 'Recently'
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

function formatDateTime(dateStr) {
  if (!dateStr) return 'Recently'
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return dateStr
  }
}

export default function QuizStatusPage({ navigate, currentUser, quizResults, goBack }) {
  const [animated, setAnimated] = useState(false)
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(true)
  const [dbSource, setDbSource] = useState('Local')
  const [toastMessage, setToastMessage] = useState('')

  // View & Filter States
  const [searchQuery, setSearchQuery] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'Good' | 'Moderate' | 'Poor'
  const [sortBy, setSortBy] = useState('newest') // 'newest' | 'oldest' | 'score-high' | 'score-low'
  const [viewMode, setViewMode] = useState('grid') // 'grid' | 'table'

  // Modal States
  const [inspectingResult, setInspectingResult] = useState(null)
  const [certificateResult, setCertificateResult] = useState(null)

  const showToast = (msg) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(''), 3500)
  }

  // Load and synchronize user results from MongoDB backend and localStorage
  const loadUserResults = useCallback(async () => {
    setLoading(true)
    const uId = currentUser?.id || currentUser?._id
    let merged = []

    // 1. Gather local storage records
    try {
      const globalHistory = JSON.parse(localStorage.getItem('oqes_quiz_history') || '[]')
      const userSpecific = uId ? JSON.parse(localStorage.getItem(`oqes_user_results_${uId}`) || '[]') : []
      const lastResult = JSON.parse(localStorage.getItem('oqes_last_result') || 'null')

      const localPool = [...(lastResult ? [lastResult] : []), ...userSpecific, ...globalHistory]
      // Filter to records belonging to current user if logged in
      const filteredLocal = localPool.filter(r => {
        if (!uId) return true
        if (r.userId && r.userId !== 'guest') return r.userId === uId
        if (currentUser?.email && r.userEmail) return r.userEmail === currentUser.email
        return true
      })
      merged = [...filteredLocal]
    } catch (e) {
      console.warn('Local results read error:', e)
    }

    // 2. Fetch from MongoDB API
    try {
      const token = localStorage.getItem('oqes_token')
      const url = uId
        ? `http://localhost:5000/api/results?userId=${uId}`
        : 'http://localhost:5000/api/results'

      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      })
      if (res.ok) {
        const data = await res.json()
        if (data.results && Array.isArray(data.results)) {
          setDbSource(data.source || 'MongoDB')
          // Merge server results with local results
          merged = [...data.results, ...merged]
        }
      }
    } catch (err) {
      console.warn('Backend results fetch offline fallback:', err.message)
      setDbSource('Local Cache')
    }

    // 3. Include quizResults passed via navigation props if available
    if (quizResults) {
      merged.unshift(quizResults)
    }

    // 4. De-duplicate results
    const unique = []
    const seenIds = new Set()
    for (const item of merged) {
      if (!item) continue
      const idKey = item._id || item.id || `${item.quizTitle}_${item.score}_${item.date || item.createdAt}`
      if (!seenIds.has(idKey)) {
        seenIds.add(idKey)
        // Normalize fields
        const score = Number(item.score !== undefined ? item.score : 0)
        const total = Number(item.total || item.questions?.length || 1)
        const correct = Number(item.correct !== undefined ? item.correct : Math.round((score / 100) * total))
        const wrong = item.wrong !== undefined ? Number(item.wrong) : Math.max(0, total - correct)
        const skipped = item.skipped !== undefined ? Number(item.skipped) : 0
        const accuracy = item.accuracy !== undefined ? Number(item.accuracy) : Math.round((correct / total) * 100)
        const gradeInfo = getGradeInfo(score)

        unique.push({
          ...item,
          _id: idKey,
          id: idKey,
          score,
          total,
          correct,
          wrong,
          skipped,
          accuracy,
          grade: item.grade || gradeInfo.grade,
          status: item.status || gradeInfo.status,
          quizTitle: item.quizTitle || (item.subject ? `${item.subject} Exam` : 'Academic Quiz'),
          subject: item.subject || 'General Knowledge',
          difficulty: item.difficulty || 'Medium',
          eduLevel: item.eduLevel || 'Bachelor’s / Undergraduate',
          totalTime: Number(item.totalTime || 0),
          avgTime: String(item.avgTime || '0'),
          violations: Number(item.violations || 0),
          createdAt: item.createdAt || item.timestamp || item.date || new Date().toISOString(),
          questions: item.questions || [],
          selectedAnswers: item.selectedAnswers || item.selected || {}
        })
      }
    }

    // Sort by creation date descending
    unique.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))

    setResults(unique)
    setLoading(false)
  }, [currentUser, quizResults])

  useEffect(() => {
    const t = setTimeout(() => setAnimated(true), 150)
    loadUserResults()
    return () => clearTimeout(t)
  }, [loadUserResults])

  // Delete a result record
  const handleDeleteResult = async (id, title) => {
    if (!window.confirm(`Are you sure you want to remove the result record for "${title}"?`)) return

    try {
      const token = localStorage.getItem('oqes_token')
      await fetch(`http://localhost:5000/api/results/${id}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      })
    } catch { /* offline fallback */ }

    // Remove from local storage
    try {
      const existing = JSON.parse(localStorage.getItem('oqes_quiz_history') || '[]')
      const filtered = existing.filter(r => (r._id !== id && r.id !== id))
      localStorage.setItem('oqes_quiz_history', JSON.stringify(filtered))

      const uId = currentUser?.id || currentUser?._id
      if (uId) {
        const userSpecific = JSON.parse(localStorage.getItem(`oqes_user_results_${uId}`) || '[]')
        const filteredUser = userSpecific.filter(r => (r._id !== id && r.id !== id))
        localStorage.setItem(`oqes_user_results_${uId}`, JSON.stringify(filteredUser))
      }

      const lastResult = JSON.parse(localStorage.getItem('oqes_last_result') || 'null')
      if (lastResult && (lastResult._id === id || lastResult.id === id)) {
        localStorage.removeItem('oqes_last_result')
      }
    } catch (e) {
      console.warn('LocalStorage delete error:', e)
    }

    setResults(prev => prev.filter(r => r._id !== id && r.id !== id))
    showToast(`🗑️ Exam result for "${title}" removed.`)
  }

  // Clear all results
  const handleClearAllResults = () => {
    if (!window.confirm('Are you sure you want to clear your local quiz history? This cannot be undone.')) return
    localStorage.removeItem('oqes_quiz_history')
    localStorage.removeItem('oqes_last_result')
    const uId = currentUser?.id || currentUser?._id
    if (uId) localStorage.removeItem(`oqes_user_results_${uId}`)
    setResults([])
    showToast('🧹 Quiz history cleared.')
  }

  // Retake quiz
  const handleRetakeQuiz = (item) => {
    if (item.quizId) {
      localStorage.setItem('oqes_selected_quiz_id', item.quizId)
    }
    navigate('quiz')
  }

  // Export Results to CSV
  const handleExportCSV = () => {
    if (results.length === 0) {
      alert('No results available to export.')
      return
    }
    const headers = ['Quiz Title', 'Subject', 'Difficulty', 'Score (%)', 'Grade', 'Status', 'Correct', 'Total', 'Accuracy (%)', 'Total Time (s)', 'Proctoring Violations', 'Date Completed']
    const rows = results.map(r => [
      `"${(r.quizTitle || '').replace(/"/g, '""')}"`,
      `"${(r.subject || '').replace(/"/g, '""')}"`,
      r.difficulty || 'Medium',
      r.score,
      r.grade,
      r.status,
      r.correct,
      r.total,
      r.accuracy,
      r.totalTime,
      r.violations || 0,
      r.createdAt ? new Date(r.createdAt).toISOString() : ''
    ])
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `oqes_results_${currentUser?.name || 'student'}_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast('📥 Results exported to CSV successfully!')
  }

  // Export Results to JSON
  const handleExportJSON = () => {
    if (results.length === 0) {
      alert('No results available to export.')
      return
    }
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(results, null, 2))
    const downloadAnchor = document.createElement('a')
    downloadAnchor.setAttribute('href', dataStr)
    downloadAnchor.setAttribute('download', `oqes_quiz_results_${currentUser?.name || 'student'}_${Date.now()}.json`)
    document.body.appendChild(downloadAnchor)
    downloadAnchor.click()
    downloadAnchor.remove()
    showToast('📥 Results exported to JSON successfully!')
  }

  // Aggregate Metrics
  const totalQuizzes = results.length
  const hasAttempts = totalQuizzes > 0
  const overallQPI = hasAttempts
    ? Math.round(results.reduce((sum, r) => sum + r.score, 0) / totalQuizzes)
    : 0
  const bestScore = hasAttempts
    ? Math.max(...results.map(r => r.score))
    : 0
  const overallAccuracy = hasAttempts
    ? Math.round(results.reduce((sum, r) => sum + (r.accuracy || 0), 0) / totalQuizzes)
    : 0
  const totalStudyTime = results.reduce((sum, r) => sum + (r.totalTime || 0), 0)
  const passRate = hasAttempts
    ? Math.round((results.filter(r => r.score >= 50).length / totalQuizzes) * 100)
    : 0

  const overallStatus = getGradeInfo(overallQPI)
  const latestResult = results[0] || null

  // Subject-wise grouping
  const subjectMap = {}
  results.forEach(r => {
    const s = r.subject || 'General Knowledge'
    if (!subjectMap[s]) {
      subjectMap[s] = { name: s, scores: [], attempts: 0, lastDate: r.createdAt }
    }
    subjectMap[s].scores.push(r.score)
    subjectMap[s].attempts += 1
  })

  const subjectList = Object.values(subjectMap).map(s => {
    const avgScore = Math.round(s.scores.reduce((a, b) => a + b, 0) / s.scores.length)
    const lastScore = s.scores[0]
    const prevScore = s.scores.length > 1 ? s.scores[1] : avgScore
    const trend = lastScore > prevScore ? 'up' : lastScore < prevScore ? 'down' : 'same'
    return {
      name: s.name,
      score: avgScore,
      attempts: s.attempts,
      trend,
      status: getGradeInfo(avgScore)
    }
  })

  // Filter & Search Logic
  const uniqueSubjects = useMemo(() => {
    return Array.from(new Set(results.map(r => r.subject).filter(Boolean)))
  }, [results])

  const filteredResults = useMemo(() => {
    return results.filter(r => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchesTitle = r.quizTitle?.toLowerCase().includes(q)
        const matchesSubject = r.subject?.toLowerCase().includes(q)
        if (!matchesTitle && !matchesSubject) return false
      }
      // Subject Filter
      if (subjectFilter !== 'all' && r.subject !== subjectFilter) return false
      // Status Filter
      if (statusFilter === 'passed') {
        const isPass = r.passed !== undefined ? r.passed : (r.score >= (r.passingMarks || 50))
        if (!isPass) return false
      } else if (statusFilter !== 'all' && r.status !== statusFilter) {
        return false
      }
      return true
    }).sort((a, b) => {
      if (sortBy === 'newest') return new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
      if (sortBy === 'oldest') return new Date(a.createdAt || 0) - new Date(b.createdAt || 0)
      if (sortBy === 'score-high') return b.score - a.score
      if (sortBy === 'score-low') return a.score - b.score
      return 0
    })
  }, [results, searchQuery, subjectFilter, statusFilter, sortBy])

  return (
    <div className="status-page">
      <div className="container">
        <div style={{ marginBottom: '16px' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => (goBack ? goBack() : navigate('home'))}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.88rem', padding: '6px 14px' }}
          >
            ← Back
          </button>
        </div>

        {/* Toast Alert */}
        {toastMessage && (
          <div className="user-toast-banner anim-fadeInUp">
            <span>{toastMessage}</span>
            <button className="user-toast-close" onClick={() => setToastMessage('')}>✕</button>
          </div>
        )}

        {/* User Identity & Top Header */}
        <div className="user-profile-header anim-fadeInUp">
          <div className="uph-user-info">
            <div className="uph-avatar">
              {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : '👤'}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span className="badge badge-primary">👤 User Panel & Results Hub</span>
                <span className="badge badge-cyan" style={{ fontSize: '0.72rem' }}>
                  🍃 Data Source: {dbSource}
                </span>
                {currentUser?.role === 'admin' && (
                  <span className="badge badge-warning" style={{ fontSize: '0.72rem' }}>
                    👑 Admin Mode
                  </span>
                )}
              </div>
              <h1 className="section-title" style={{ margin: '8px 0 4px 0', fontSize: '2.1rem' }}>
                Welcome, {currentUser?.name || 'Student Candidate'}
              </h1>
              <p className="text-muted" style={{ margin: 0, fontSize: '0.92rem' }}>
                Candidate Email: <strong style={{ color: '#cbd5e1' }}>{currentUser?.email || 'student@oqes.com'}</strong> • Academic Performance Dashboard
              </p>
            </div>
          </div>

          <div className="uph-actions">
            <button
              id="refresh-results-btn"
              className="btn btn-outline btn-sm"
              onClick={loadUserResults}
              title="Sync results with Database"
              disabled={loading}
            >
              🔄 {loading ? 'Syncing...' : 'Sync Results'}
            </button>
            <button
              id="export-results-csv-btn"
              className="btn btn-outline btn-sm"
              onClick={handleExportCSV}
              title="Download CSV Scorecard Report"
              disabled={results.length === 0}
            >
              📥 Export CSV
            </button>
            <button
              id="export-results-json-btn"
              className="btn btn-outline btn-sm"
              onClick={handleExportJSON}
              title="Download JSON Report"
              disabled={results.length === 0}
            >
              📊 Export JSON
            </button>
            <button
              id="take-quiz-status-top-btn"
              className="btn btn-primary btn-sm"
              onClick={() => navigate('quiz')}
              style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}
            >
              ✏️ Take New Quiz
            </button>
          </div>
        </div>

        {/* ----------------------------------------------------
            SPOTLIGHT: LATEST COMPLETED QUIZ RESULT HERO
            ---------------------------------------------------- */}
        {latestResult && (
          <div className="latest-quiz-spotlight anim-scaleIn delay-1">
            <div className="lqs-badge-row">
              <span className="lqs-pulse-badge">
                <span className="live-pulse-dot" /> 🎉 Latest Exam Completed
              </span>
              <span className="text-muted" style={{ fontSize: '0.82rem' }}>
                Completed: {formatDateTime(latestResult.createdAt)}
              </span>
            </div>

            <div className="lqs-content-grid">
              <div className="lqs-left">
                <div className="lqs-score-circle" style={{ borderColor: getGradeInfo(latestResult.score).color }}>
                  <div className="lqs-score-val" style={{ color: getGradeInfo(latestResult.score).color }}>
                    {latestResult.score}<span>%</span>
                  </div>
                  <div className="lqs-score-grade">Grade {latestResult.grade}</div>
                </div>

                <div className="lqs-exam-meta">
                  <div className="lqs-exam-title">{latestResult.quizTitle}</div>
                  <div className="lqs-tags">
                    <span className="badge badge-primary">📖 {latestResult.subject}</span>
                    <span className={`badge ${latestResult.difficulty === 'Easy' ? 'badge-success' : latestResult.difficulty === 'Hard' ? 'badge-danger' : 'badge-warning'}`}>
                      {latestResult.difficulty}
                    </span>
                    <span className={`badge ${getGradeInfo(latestResult.score).badge}`}>
                      {getGradeInfo(latestResult.score).emoji} {latestResult.status} Performance
                    </span>
                    {latestResult.violations > 0 ? (
                      <span className="badge badge-danger">
                        ⚠️ {latestResult.violations} Proctoring Warnings
                      </span>
                    ) : (
                      <span className="badge badge-success">
                        🟢 Proctoring Clean (0 Warnings)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="lqs-stats-row">
                <div className="lqs-stat-chip">
                  <span className="lqs-chip-val" style={{ color: '#10b981' }}>✅ {latestResult.correct}</span>
                  <span className="lqs-chip-lbl">Correct</span>
                </div>
                <div className="lqs-stat-chip">
                  <span className="lqs-chip-val" style={{ color: '#f43f5e' }}>❌ {latestResult.wrong}</span>
                  <span className="lqs-chip-lbl">Wrong</span>
                </div>
                <div className="lqs-stat-chip">
                  <span className="lqs-chip-val" style={{ color: '#94a3b8' }}>— {latestResult.skipped}</span>
                  <span className="lqs-chip-lbl">Skipped</span>
                </div>
                <div className="lqs-stat-chip">
                  <span className="lqs-chip-val" style={{ color: '#06b6d4' }}>{latestResult.accuracy}%</span>
                  <span className="lqs-chip-lbl">Accuracy</span>
                </div>
                <div className="lqs-stat-chip">
                  <span className="lqs-chip-val" style={{ color: '#fcd34d' }}>{formatDuration(latestResult.totalTime)}</span>
                  <span className="lqs-chip-lbl">Duration</span>
                </div>
              </div>
            </div>

            <div className="lqs-actions">
              <button
                id="inspect-latest-scorecard-btn"
                className="btn btn-primary btn-sm"
                onClick={() => setInspectingResult(latestResult)}
                style={{ background: 'linear-gradient(135deg, #10b981, #06b6d4)' }}
              >
                📋 View Detailed Scorecard & Answers
              </button>
              {(latestResult.passed !== undefined ? latestResult.passed : (latestResult.score >= (latestResult.passingMarks || 50))) ? (
                <button
                  id="view-latest-certificate-btn"
                  className="btn btn-outline btn-sm"
                  onClick={() => setCertificateResult(latestResult)}
                >
                  📜 Academic Certificate
                </button>
              ) : (
                <span className="badge badge-danger" style={{ padding: '6px 12px' }}>
                  Failed ({latestResult.score}% / Passing: {latestResult.passingMarks || 50}%)
                </span>
              )}
              <button
                id="retake-latest-quiz-btn"
                className="btn btn-ghost btn-sm"
                onClick={() => handleRetakeQuiz(latestResult)}
              >
                🔄 Retake This Quiz
              </button>
            </div>
          </div>
        )}

        {/* ----------------------------------------------------
            OVERALL PERFORMANCE KPI RING & METRICS
            ---------------------------------------------------- */}
        <div className="status-overview anim-scaleIn delay-2">
          <div className="overview-ring-wrap">
            <div
              className="overview-ring"
              style={{
                background: `conic-gradient(${overallStatus.color} ${animated ? overallQPI : 0}%, rgba(255,255,255,0.04) 0%)`,
                transition: 'background 1.5s cubic-bezier(0.4,0,0.2,1)'
              }}
              role="img"
              aria-label={`Overall QPI: ${overallQPI} out of 100`}
            >
              <div className="overview-ring-inner">
                <div className="overview-score" style={{ color: overallStatus.color }}>{overallQPI}</div>
                <div className="overview-label">Overall QPI</div>
              </div>
            </div>

            <div className="overview-meta">
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <div className={`overview-status-badge badge ${overallStatus.badge}`}>
                  {overallStatus.emoji} {overallStatus.label} Overall Performance
                </div>
                <span className="text-muted" style={{ fontSize: '0.8rem' }}>
                  Target: 75+ for Good Standing
                </span>
              </div>

              <div className="overview-stats">
                <div className="o-stat">
                  <span className="o-stat-val">{totalQuizzes}</span>
                  <span className="o-stat-label">Total Exams Completed</span>
                </div>
                <div className="o-stat">
                  <span className="o-stat-val" style={{ color: '#10b981' }}>{bestScore}%</span>
                  <span className="o-stat-label">Best Score Record</span>
                </div>
                <div className="o-stat">
                  <span className="o-stat-val" style={{ color: '#06b6d4' }}>{overallAccuracy}%</span>
                  <span className="o-stat-label">Overall Accuracy</span>
                </div>
                <div className="o-stat">
                  <span className="o-stat-val" style={{ color: '#f59e0b' }}>{passRate}%</span>
                  <span className="o-stat-label">Pass Rate (≥50%)</span>
                </div>
                <div className="o-stat">
                  <span className="o-stat-val" style={{ color: '#c4b5fd' }}>{formatDuration(totalStudyTime)}</span>
                  <span className="o-stat-label">Total Time in Exams</span>
                </div>
              </div>
            </div>
          </div>

          {/* Legend */}
          <div className="status-legend">
            {[
              { label: 'Good (75–100%) — Outstanding / Safe', color: '#10b981' },
              { label: 'Moderate (50–74%) — Passing / Needs Review', color: '#f59e0b' },
              { label: 'Poor (0–49%) — Critical / Below Threshold', color: '#f43f5e' },
            ].map(l => (
              <div key={l.label} className="legend-item">
                <div className="legend-dot" style={{ background: l.color, boxShadow: `0 0 8px ${l.color}66` }} />
                <span>{l.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ----------------------------------------------------
            COMPLETED QUIZZES & EXAMINATION HISTORY SECTION
            (The user panel results display)
            ---------------------------------------------------- */}
        <div className="completed-results-section anim-fadeInUp delay-3">
          <div className="crs-header">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="badge badge-success">📋 Examination History</span>
                <span className="badge badge-primary">{filteredResults.length} of {totalQuizzes} Shown</span>
              </div>
              <h2 className="sub-heading" style={{ margin: '8px 0 2px 0', fontSize: '1.45rem' }}>
                Completed Quiz Results & Scorecards
              </h2>
              <p className="text-muted" style={{ margin: 0, fontSize: '0.85rem' }}>
                Browse, search, inspect question answers, and generate certificates for every completed examination.
              </p>
            </div>

            <div className="crs-header-actions">
              <button
                className={`btn btn-sm ${viewMode === 'grid' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setViewMode('grid')}
                title="Cards Grid View"
              >
                🔲 Grid
              </button>
              <button
                className={`btn btn-sm ${viewMode === 'table' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setViewMode('table')}
                title="Compact Table View"
              >
                📑 Table
              </button>
              {hasAttempts && (
                <button
                  className="btn btn-sm btn-outline danger"
                  onClick={handleClearAllResults}
                  style={{ borderColor: 'rgba(244, 63, 94, 0.3)', color: '#fda4af' }}
                  title="Clear Local History"
                >
                  🧹 Clear History
                </button>
              )}
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="crs-filter-bar">
            <div className="crs-search-wrap">
              <span className="crs-search-icon">🔍</span>
              <input
                type="text"
                className="form-input crs-search-input"
                placeholder="Search quiz title, subject..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button className="crs-clear-search" onClick={() => setSearchQuery('')}>✕</button>
              )}
            </div>

            <div className="crs-filters-group">
              {/* Subject Filter */}
              <select
                className="form-select crs-select"
                value={subjectFilter}
                onChange={e => setSubjectFilter(e.target.value)}
              >
                <option value="all">All Subjects ({uniqueSubjects.length})</option>
                {uniqueSubjects.map(sub => (
                  <option key={sub} value={sub}>{sub}</option>
                ))}
              </select>

              {/* Status / Grade Filter */}
              <select
                className="form-select crs-select"
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
              >
                <option value="all">All Grades</option>
                <option value="passed">📜 Passed (With Certificate)</option>
                <option value="Good">✅ Good (75%+)</option>
                <option value="Moderate">⚠️ Moderate (50–74%)</option>
                <option value="Poor">❌ Poor (&lt;50%)</option>
              </select>

              {/* Sort Order */}
              <select
                className="form-select crs-select"
                value={sortBy}
                onChange={e => setSortBy(e.target.value)}
              >
                <option value="newest">🕒 Newest First</option>
                <option value="oldest">⌛ Oldest First</option>
                <option value="score-high">🏆 Highest Score</option>
                <option value="score-low">📉 Lowest Score</option>
              </select>
            </div>
          </div>

          {/* Empty State if No Results Found */}
          {!hasAttempts ? (
            <div className="card text-center anim-fadeInUp" style={{ padding: '56px 24px', margin: '20px 0' }}>
              <div style={{ fontSize: '3.6rem', marginBottom: '14px' }}>📊</div>
              <h3 style={{ fontSize: '1.4rem', color: 'var(--clr-text-primary)' }}>No Quizzes Completed Yet</h3>
              <p className="text-muted" style={{ maxWidth: '520px', margin: '8px auto 24px' }}>
                You have not completed any quizzes yet. Once you take an exam, your complete scorecard, grade breakdown, and certificate will appear right here!
              </p>
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button
                  id="take-first-quiz-btn"
                  className="btn btn-primary btn-lg"
                  onClick={() => navigate('quiz')}
                  style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}
                >
                  🚀 Take Your First Quiz
                </button>
                <button
                  id="ai-generate-first-quiz-btn"
                  className="btn btn-outline btn-lg"
                  onClick={() => navigate('create')}
                >
                  ✨ AI Generate a Quiz
                </button>
              </div>
            </div>
          ) : filteredResults.length === 0 ? (
            <div className="card text-center" style={{ padding: '40px 20px', margin: '20px 0' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '10px' }}>🔍</div>
              <h4>No results match your search filters</h4>
              <p className="text-muted" style={{ marginTop: '4px', fontSize: '0.88rem' }}>
                Try clearing the search query or changing the subject filter.
              </p>
              <button
                className="btn btn-outline btn-sm"
                style={{ marginTop: '14px' }}
                onClick={() => { setSearchQuery(''); setSubjectFilter('all'); setStatusFilter('all') }}
              >
                Reset Filters
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            /* ------------------------------------------------
               CARDS GRID VIEW
               ------------------------------------------------ */
            <div className="results-grid">
              {filteredResults.map((r, idx) => {
                const g = getGradeInfo(r.score)
                const qCount = r.total || (r.questions?.length) || 0
                return (
                  <div key={r._id || r.id || idx} className="result-card anim-fadeInUp">
                    <div className="rc-top-row">
                      <span className="badge badge-primary" style={{ fontSize: '0.72rem' }}>
                        📖 {r.subject}
                      </span>
                      <span className={`badge ${g.badge}`} style={{ fontSize: '0.72rem' }}>
                        {g.emoji} Grade {r.grade}
                      </span>
                      {r.emailStatus === 'sent' ? (
                        <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                          ✉️ Emailed
                        </span>
                      ) : r.emailStatus === 'failed' ? (
                        <span className="badge badge-danger" style={{ fontSize: '0.7rem' }}>
                          ✉️ Email Failed
                        </span>
                      ) : null}
                    </div>

                    <h3 className="rc-title" title={r.quizTitle}>
                      {r.quizTitle}
                    </h3>

                    <div className="rc-date">
                      📅 {formatDateTime(r.createdAt)}
                    </div>

                    <div className="rc-score-box">
                      <div className="rc-score-left">
                        <div className="rc-score-num" style={{ color: g.color }}>
                          {r.score}<span>%</span>
                        </div>
                        <div className="rc-score-label">
                          {r.correct} / {r.total} Correct
                        </div>
                      </div>

                      <div className="rc-score-right">
                        <div className="rc-mini-stat">
                          <span style={{ color: '#06b6d4' }}>🎯 {r.accuracy}%</span> Accuracy
                        </div>
                        <div className="rc-mini-stat">
                          <span style={{ color: '#fcd34d' }}>⏱️ {formatDuration(r.totalTime)}</span> Spent
                        </div>
                        <div className="rc-mini-stat">
                          <span style={{ color: r.violations > 0 ? '#f43f5e' : '#10b981' }}>
                            {r.violations > 0 ? `⚠️ ${r.violations} Warnings` : '🟢 Verified Clean'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Score Bar */}
                    <div className="progress-wrap" style={{ height: '6px', margin: '14px 0 16px 0' }}>
                      <div
                        className="progress-bar"
                        style={{
                          width: `${r.score}%`,
                          background: `linear-gradient(90deg, ${g.color}, ${g.color}bb)`
                        }}
                      />
                    </div>

                    {/* Card Actions */}
                    <div className="rc-actions">
                      <button
                        className="btn btn-outline btn-sm rc-btn"
                        onClick={() => setInspectingResult(r)}
                        title="View question-by-question scorecard"
                      >
                        📋 Scorecard ({qCount} Qs)
                      </button>

                      {(r.passed !== undefined ? r.passed : (r.score >= (r.passingMarks || 50))) ? (
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => setCertificateResult(r)}
                          title="View official Academic Certificate"
                        >
                          📜 Certificate
                        </button>
                      ) : (
                        <span className="badge badge-danger" style={{ fontSize: '0.72rem', padding: '4px 8px' }}>
                          Failed ({r.score}%)
                        </span>
                      )}

                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleRetakeQuiz(r)}
                        title="Retake this exam"
                      >
                        🔄 Retake
                      </button>

                      <button
                        className="btn btn-ghost btn-sm danger"
                        onClick={() => handleDeleteResult(r._id || r.id, r.quizTitle)}
                        title="Delete attempt record"
                        style={{ padding: '6px 8px', color: '#fda4af' }}
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            /* ------------------------------------------------
               COMPACT TABLE VIEW
               ------------------------------------------------ */
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="table-wrap" style={{ border: 'none', borderRadius: 0 }}>
                <table className="table" id="user-results-table">
                  <thead>
                    <tr>
                      <th>Exam Title</th>
                      <th>Subject</th>
                      <th>Date Completed</th>
                      <th>Score</th>
                      <th>Grade</th>
                      <th>Correct / Total</th>
                      <th>Accuracy</th>
                      <th>Duration</th>
                      <th>Email</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredResults.map((r, idx) => {
                      const g = getGradeInfo(r.score)
                      return (
                        <tr key={r._id || r.id || idx}>
                          <td style={{ fontWeight: 600, color: 'var(--clr-text-primary)' }}>
                            {r.quizTitle}
                          </td>
                          <td>
                            <span className="badge badge-primary" style={{ fontSize: '0.72rem' }}>
                              {r.subject}
                            </span>
                          </td>
                          <td style={{ color: '#94a3b8', fontSize: '0.8rem' }}>
                            {formatDate(r.createdAt)}
                          </td>
                          <td style={{ fontWeight: 800, color: g.color }}>
                            {r.score}%
                          </td>
                          <td>
                            <span className={`badge ${g.badge}`}>
                              {g.emoji} {r.grade}
                            </span>
                          </td>
                          <td>
                            {r.correct} / {r.total}
                          </td>
                          <td>
                            {r.accuracy}%
                          </td>
                          <td style={{ color: '#94a3b8', fontSize: '0.82rem' }}>
                            {formatDuration(r.totalTime)}
                          </td>
                          <td>
                            <span style={{ fontSize: '0.75rem', color: r.emailStatus === 'sent' ? '#34d399' : '#94a3b8' }}>
                              {r.emailStatus === 'sent' ? '✉️ Delivered' : r.emailStatus === 'failed' ? '❌ Failed' : '—'}
                            </span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button
                                className="btn btn-sm btn-outline"
                                style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                                onClick={() => setInspectingResult(r)}
                                title="Inspect Scorecard"
                              >
                                📋 Scorecard
                              </button>
                              {(r.passed !== undefined ? r.passed : (r.score >= (r.passingMarks || 50))) ? (
                                <button
                                  className="btn btn-sm btn-ghost"
                                  style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                                  onClick={() => setCertificateResult(r)}
                                  title="Certificate"
                                >
                                  📜 Certificate
                                </button>
                              ) : (
                                <span className="badge badge-danger" style={{ fontSize: '0.7rem', padding: '2px 6px' }}>
                                  Failed
                                </span>
                              )}
                              <button
                                className="btn btn-sm btn-ghost"
                                style={{ padding: '4px 6px', fontSize: '0.75rem', color: '#fda4af' }}
                                onClick={() => handleDeleteResult(r._id || r.id, r.quizTitle)}
                                title="Delete Record"
                              >
                                🗑️
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* ----------------------------------------------------
            SUBJECT-WISE PERFORMANCE BREAKDOWN
            ---------------------------------------------------- */}
        {subjectList.length > 0 && (
          <div style={{ marginTop: '48px' }}>
            <h2 className="sub-heading anim-fadeInUp delay-3">📚 Subject-wise Performance Analytics</h2>
            <div className="subject-status-list anim-fadeInUp delay-4">
              {subjectList.map((s, i) => {
                return (
                  <div key={s.name} className="subj-status-card">
                    <div className="subj-left">
                      <div className="subj-emoji">{s.status.emoji}</div>
                      <div>
                        <div className="subj-sname">{s.name}</div>
                        <div className="subj-smeta">
                          {s.attempts} exam {s.attempts === 1 ? 'attempt' : 'attempts'} · Average Score: <strong>{s.score}%</strong>
                        </div>
                      </div>
                    </div>
                    <div className="subj-right">
                      <div className="subj-score-bar">
                        <div className="progress-wrap" style={{ width: '140px' }}>
                          <div
                            className="progress-bar"
                            style={{
                              width: animated ? `${s.score}%` : '0%',
                              background: `linear-gradient(90deg, ${s.status.color}, ${s.status.color}bb)`,
                              transition: `width ${0.8 + i * 0.1}s cubic-bezier(0.4,0,0.2,1)`
                            }}
                          />
                        </div>
                        <span style={{ fontSize: '0.85rem', fontWeight: 700, color: s.status.color, minWidth: '36px', textAlign: 'right' }}>
                          {s.score}%
                        </span>
                      </div>
                      <span className={`badge ${s.status.badge}`}>{s.status.label}</span>
                      <span className={`trend-icon ${s.trend}`}>
                        {s.trend === 'up' ? '↑' : s.trend === 'down' ? '↓' : '→'}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ----------------------------------------------------
            RECOMMENDATIONS
            ---------------------------------------------------- */}
        {hasAttempts && (
          <div className="recommendations anim-fadeInUp delay-4">
            <h3>💡 Academic Insights & Recommendations</h3>
            <div className="rec-grid">
              {subjectList.filter(s => s.score < 75).length === 0 ? (
                <div className="rec-card rec-moderate" style={{ gridColumn: 'span 2' }}>
                  <div className="rec-icon">🎉</div>
                  <div>
                    <div className="rec-title">Outstanding Academic Consistency!</div>
                    <div className="rec-desc">You are scoring Good (75%+) across all attempted subjects. Keep up the high standard or test yourself with harder difficulty modules!</div>
                  </div>
                </div>
              ) : (
                subjectList.filter(s => s.score < 75).map(s => (
                  <div key={s.name} className={`rec-card ${s.score < 50 ? 'rec-poor' : 'rec-moderate'}`}>
                    <div className="rec-icon">{s.status.emoji}</div>
                    <div>
                      <div className="rec-title">{s.name}</div>
                      <div className="rec-desc">
                        {s.score < 50
                          ? 'Critical: Requires immediate practice. Your average is below the 50% passing threshold.'
                          : 'Moderate: Good baseline. Target 75%+ to transition this subject to Good standing.'}
                      </div>
                    </div>
                    <button className="btn btn-sm btn-primary" onClick={() => navigate('quiz')}>Practice →</button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* ====================================================
          MODAL 1: DETAILED SCORECARD & QUESTION REVIEW MODAL
          ==================================================== */}
      {inspectingResult && (
        <div className="user-modal-backdrop" onClick={() => setInspectingResult(null)}>
          <div className="user-modal-window" onClick={e => e.stopPropagation()}>
            <div className="user-modal-header">
              <div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '4px' }}>
                  <span className="badge badge-primary">📖 {inspectingResult.subject}</span>
                  <span className={`badge ${getGradeInfo(inspectingResult.score).badge}`}>
                    Grade {inspectingResult.grade} • {inspectingResult.score}%
                  </span>
                  <span className="text-muted" style={{ fontSize: '0.8rem' }}>
                    {formatDateTime(inspectingResult.createdAt)}
                  </span>
                </div>
                <h2 className="user-modal-title">{inspectingResult.quizTitle}</h2>
              </div>
              <button className="user-modal-close" onClick={() => setInspectingResult(null)}>✕</button>
            </div>

            <div className="user-modal-body">
              {/* Scorecard Summary Pill Box */}
              <div className="scorecard-summary-strip">
                <div className="sc-stat">
                  <div className="sc-val" style={{ color: '#10b981' }}>✅ {inspectingResult.correct}</div>
                  <div className="sc-lbl">Correct</div>
                </div>
                <div className="sc-stat">
                  <div className="sc-val" style={{ color: '#f43f5e' }}>❌ {inspectingResult.wrong}</div>
                  <div className="sc-lbl">Wrong</div>
                </div>
                <div className="sc-stat">
                  <div className="sc-val" style={{ color: '#94a3b8' }}>— {inspectingResult.skipped}</div>
                  <div className="sc-lbl">Skipped</div>
                </div>
                <div className="sc-stat">
                  <div className="sc-val" style={{ color: '#06b6d4' }}>{inspectingResult.accuracy}%</div>
                  <div className="sc-lbl">Accuracy</div>
                </div>
                <div className="sc-stat">
                  <div className="sc-val" style={{ color: '#fcd34d' }}>{formatDuration(inspectingResult.totalTime)}</div>
                  <div className="sc-lbl">Total Time</div>
                </div>
                <div className="sc-stat">
                  <div className="sc-val" style={{ color: inspectingResult.violations > 0 ? '#f43f5e' : '#10b981' }}>
                    {inspectingResult.violations || 0}
                  </div>
                  <div className="sc-lbl">Violations</div>
                </div>
              </div>

              <h4 style={{ color: '#f1f5f9', fontSize: '1rem', margin: '20px 0 12px' }}>
                📋 Question-by-Question Answer Breakdown:
              </h4>

              {(!inspectingResult.questions || inspectingResult.questions.length === 0) ? (
                <div className="card text-center" style={{ padding: '32px' }}>
                  <p className="text-muted">
                    Full question snapshots were not recorded for this attempt.
                    Overall score: <strong>{inspectingResult.score}% ({inspectingResult.correct}/{inspectingResult.total} correct)</strong>.
                  </p>
                </div>
              ) : (
                <div className="scorecard-questions-list">
                  {inspectingResult.questions.map((q, idx) => {
                    const selectedIdx = inspectingResult.selectedAnswers ? inspectingResult.selectedAnswers[idx] : undefined
                    const correctIdx = q.answer !== undefined ? q.answer : (q.correct !== undefined ? q.correct : 0)
                    const isCorrect = selectedIdx === correctIdx
                    const isSkipped = selectedIdx === undefined

                    return (
                      <div
                        key={idx}
                        className={`review-card ${isCorrect ? 'review-correct' : isSkipped ? 'review-skip' : 'review-wrong'}`}
                        style={{ marginBottom: '14px' }}
                      >
                        <div className="review-header">
                          <div className="review-qnum">
                            <span className="review-result-icon">
                              {isSkipped ? '—' : isCorrect ? '✅' : '❌'}
                            </span>
                            Q{idx + 1}
                          </div>
                          <span className={`badge ${isCorrect ? 'badge-success' : isSkipped ? 'badge-cyan' : 'badge-danger'}`}>
                            {isSkipped ? 'Skipped' : isCorrect ? 'Correct (+1)' : 'Incorrect (0)'}
                          </span>
                        </div>

                        <div className="review-question">{q.question}</div>

                        <div className="review-answers">
                          {selectedIdx !== undefined && !isCorrect && (
                            <div className="review-answer review-your">
                              <span>Your Answer:</span> {q.options?.[selectedIdx] || `Option ${selectedIdx + 1}`}
                            </div>
                          )}
                          <div className="review-answer review-correct-ans">
                            <span>Correct Answer:</span> {q.options?.[correctIdx] || `Option ${correctIdx + 1}`}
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
              )}
            </div>

            <div className="user-modal-footer">
              {(inspectingResult.passed !== undefined ? inspectingResult.passed : (inspectingResult.score >= (inspectingResult.passingMarks || 50))) && (
                <button
                  className="btn btn-outline"
                  onClick={() => setCertificateResult(inspectingResult)}
                >
                  📜 View Certificate
                </button>
              )}
              <button
                className="btn btn-primary"
                onClick={() => setInspectingResult(null)}
              >
                Close Scorecard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL 2: OFFICIAL ACADEMIC CERTIFICATE MODAL
          ==================================================== */}
      {certificateResult && (
        <div className="user-modal-backdrop" onClick={() => setCertificateResult(null)}>
          <div className="user-modal-window certificate-modal-window" onClick={e => e.stopPropagation()}>
            <div className="user-modal-header" style={{ borderBottom: 'none', paddingBottom: 0 }}>
              <button className="user-modal-close" onClick={() => setCertificateResult(null)}>✕</button>
            </div>

            {/* Printable Certificate Frame */}
            <div className="certificate-frame" id="printable-certificate">
              <div className="cert-border-inner">
                {/* Header Seal */}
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
                  {currentUser?.name || certificateResult.userName || 'Student Candidate'}
                </div>

                <p className="cert-body-text">
                  has successfully demonstrated comprehensive subject knowledge and completed the examination
                </p>

                <div className="cert-exam-title">
                  "{certificateResult.quizTitle}"
                </div>

                <div className="cert-details-grid">
                  <div className="cert-detail-item">
                    <span className="cert-detail-lbl">SCORE ACHIEVED</span>
                    <span className="cert-detail-val" style={{ color: getGradeInfo(certificateResult.score).color }}>
                      {certificateResult.score}%
                    </span>
                  </div>
                  <div className="cert-detail-item">
                    <span className="cert-detail-lbl">GRADE</span>
                    <span className="cert-detail-val">
                      {certificateResult.grade}
                    </span>
                  </div>
                  <div className="cert-detail-item">
                    <span className="cert-detail-lbl">ACCURACY</span>
                    <span className="cert-detail-val">
                      {certificateResult.accuracy}%
                    </span>
                  </div>
                  <div className="cert-detail-item">
                    <span className="cert-detail-lbl">SUBJECT</span>
                    <span className="cert-detail-val">
                      {certificateResult.subject}
                    </span>
                  </div>
                </div>

                {/* Footer Signatures */}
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
                    <div className="cert-sig-line">{formatDate(certificateResult.createdAt)}</div>
                    <div className="cert-sig-title">Date Issued</div>
                  </div>
                </div>

                <div className="cert-verification-code">
                  Verification ID: OQES-CERT-{String(certificateResult._id || certificateResult.id || 'OQESVERIFIED').slice(-8).toUpperCase()}
                </div>
              </div>
            </div>

            <div className="user-modal-footer" style={{ borderTop: 'none', justifyContent: 'center', gap: '16px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                style={{ background: 'linear-gradient(135deg, #10b981, #06b6d4)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                onClick={() => downloadCertificatePdf({
                  candidateName: currentUser?.name || certificateResult.userName || 'Student Candidate',
                  quizTitle: certificateResult.quizTitle || 'Academic Examination',
                  score: certificateResult.score,
                  grade: certificateResult.grade,
                  accuracy: certificateResult.accuracy,
                  subject: certificateResult.subject,
                  certId: certificateResult.certificateId || certificateResult._id || certificateResult.id,
                  dateStr: certificateResult.createdAt
                })}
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
                onClick={() => setCertificateResult(null)}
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
