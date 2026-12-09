import { useState, useEffect, useRef, useCallback } from 'react'
import './LiveReadingsPage.css'

export default function LiveReadingsPage({ navigate, currentUser }) {
  const [readings, setReadings] = useState([])
  const [activities, setActivities] = useState([])
  const [loading, setLoading] = useState(true)
  const [lastUpdated, setLastUpdated] = useState(new Date())
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [dbSource, setDbSource] = useState('MongoDB')
  const refreshIntervalRef = useRef(null)

  const loadLiveData = useCallback(async () => {
    let storedList = []

    // 1. Local storage history pool
    try {
      const uId = currentUser?.id || currentUser?._id
      const globalHistory = JSON.parse(localStorage.getItem('oqes_quiz_history') || '[]')
      const userSpecific = uId ? JSON.parse(localStorage.getItem(`oqes_user_results_${uId}`) || '[]') : []
      const lastResult = JSON.parse(localStorage.getItem('oqes_last_result') || 'null')

      const localPool = [...(lastResult ? [lastResult] : []), ...userSpecific, ...globalHistory]
      const filtered = localPool.filter(r => {
        if (!r || r.isEmpty) return false
        if (!uId) return true
        if (r.userId && r.userId !== 'guest') return r.userId === uId
        if (currentUser?.email && r.userEmail) return r.userEmail === currentUser.email
        return true
      })
      storedList = [...filtered]
    } catch (e) {
      console.warn('Local read error:', e)
    }

    // 2. MongoDB backend results
    try {
      const uId = currentUser?.id || currentUser?._id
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
          storedList = [...data.results, ...storedList]
          if (data.source) setDbSource(data.source)
        }
      }
    } catch (err) {
      console.warn('Backend fetch error:', err.message)
    }

    // 3. De-duplicate and normalize
    const seen = new Set()
    const normalized = []
    for (const item of storedList) {
      if (!item || item.score === undefined) continue
      const key = item._id || item.id || `${item.quizTitle}_${item.score}_${item.createdAt || item.date}`
      if (!seen.has(key)) {
        seen.add(key)
        const score = Number(item.score) || 0
        const accuracy = Number(item.accuracy !== undefined ? item.accuracy : score)
        const avgTime = Number(item.avgTime || (item.totalTime && item.total ? (item.totalTime / item.total).toFixed(1) : 15))
        const status = score >= 75 ? 'Good' : score >= 50 ? 'Moderate' : 'Poor'
        normalized.push({
          id: key,
          title: item.quizTitle || 'Academic Exam',
          subject: item.subject || 'General Knowledge',
          qpi: score,
          accuracy,
          avgTime,
          status,
          dateStr: item.createdAt || item.date || new Date().toISOString()
        })
      }
    }

    normalized.sort((a, b) => new Date(a.dateStr) - new Date(b.dateStr))
    setReadings(normalized)

    // 4. Load live activity telemetry from server
    try {
      const actRes = await fetch('http://localhost:5000/api/activity/all?limit=12')
      if (actRes.ok) {
        const actData = await actRes.json()
        if (actData.activities && Array.isArray(actData.activities)) {
          setActivities(actData.activities)
        }
      }
    } catch { /* ignore */ }

    setLastUpdated(new Date())
    setLoading(false)
  }, [currentUser])

  useEffect(() => {
    loadLiveData()

    if (autoRefresh) {
      refreshIntervalRef.current = setInterval(() => {
        loadLiveData()
      }, 5000)
    }

    return () => {
      if (refreshIntervalRef.current) clearInterval(refreshIntervalRef.current)
    }
  }, [autoRefresh, loadLiveData])

  const statusColor = (s) => s === 'Good' ? '#10b981' : s === 'Moderate' ? '#f59e0b' : '#f43f5e'
  const statusBadge = (s) => s === 'Good' ? 'badge-success' : s === 'Moderate' ? 'badge-warning' : 'badge-danger'

  const totalAttempts = readings.length
  const avgQpi = totalAttempts > 0
    ? Math.round(readings.reduce((sum, r) => sum + r.qpi, 0) / totalAttempts)
    : 0
  const avgAccuracy = totalAttempts > 0
    ? Math.round(readings.reduce((sum, r) => sum + r.accuracy, 0) / totalAttempts)
    : 0
  const overallAvgTime = totalAttempts > 0
    ? (readings.reduce((sum, r) => sum + Number(r.avgTime || 0), 0) / totalAttempts).toFixed(1)
    : '0'
  const overallStatus = avgQpi >= 75 ? 'Good' : avgQpi >= 50 ? 'Moderate' : 'Poor'
  const passCount = readings.filter(r => r.qpi >= 50).length
  const passRate = totalAttempts > 0 ? Math.round((passCount / totalAttempts) * 100) : 0

  const chartMax = 100
  const chartH = 90
  const chartWidth = Math.max(320, totalAttempts * 45)

  return (
    <div className="live-page">
      <div className="container">
        {/* Page Header */}
        <div className="page-header anim-fadeInUp">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '8px' }}>
              <span className="badge badge-cyan" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span className="live-pulse-dot" style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
                LIVE ASSESSMENT TELEMETRY
              </span>
              <span className="badge badge-primary">🍃 {dbSource} Sync</span>
              <span style={{ fontSize: '0.8rem', color: 'var(--clr-text-muted)' }}>
                Updated: {lastUpdated.toLocaleTimeString()}
              </span>
            </div>
            <h1 className="section-title" style={{ margin: '4px 0' }}>Live Performance Analytics</h1>
            <p className="text-muted" style={{ margin: '4px 0 0', maxWidth: '650px' }}>
              Real-time assessment metrics, score distribution, and live examination telemetry synchronized directly with MongoDB.
            </p>
          </div>

          <div className="live-controls">
            <button
              className={`btn btn-sm ${autoRefresh ? 'btn-outline' : 'btn-ghost'}`}
              onClick={() => setAutoRefresh(!autoRefresh)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <span>{autoRefresh ? '🟢 Auto-Refresh ON (5s)' : '⚪ Auto-Refresh Paused'}</span>
            </button>
            <button
              className="btn btn-primary btn-sm"
              onClick={loadLiveData}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              🔄 Refresh Stream
            </button>
            <button
              className="btn btn-outline btn-sm"
              onClick={() => navigate('quiz')}
            >
              ✏️ Take Exam
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => navigate('status')}
            >
              👤 Go to User Panel
            </button>
          </div>
        </div>

        {loading ? (
          <div className="card text-center" style={{ padding: '50px 24px', margin: '40px auto', maxWidth: '500px' }}>
            <div className="spinner" style={{ margin: '0 auto 16px' }} />
            <h3 style={{ margin: 0 }}>Connecting to Live Telemetry Feed...</h3>
            <p className="text-muted" style={{ marginTop: '8px' }}>Streaming actual assessment data from MongoDB database.</p>
          </div>
        ) : totalAttempts === 0 ? (
          <div className="card text-center" style={{ padding: '60px 24px', maxWidth: '540px', margin: '40px auto' }}>
            <div style={{ fontSize: '3.5rem', marginBottom: '16px' }}>📡</div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '8px' }}>No Live Stream Records Found</h2>
            <p className="text-muted" style={{ margin: '8px 0 24px', lineHeight: 1.6 }}>
              You have not attempted an examination yet. Take an interactive quiz to initiate live telemetry tracking and performance metrics.
            </p>
            <button className="btn btn-primary btn-lg" onClick={() => navigate('quiz')}>
              🚀 Start Examination Now
            </button>
          </div>
        ) : (
          <>
            {/* Live KPI Cards */}
            <div className="live-kpi-grid anim-fadeInUp delay-1">
              <div className="live-kpi-card">
                <div className="kpi-label">Average Score (QPI)</div>
                <div className="kpi-value" style={{ color: statusColor(overallStatus) }}>
                  {avgQpi}
                  <span className="kpi-unit">/ 100</span>
                </div>
                <span className={`badge ${statusBadge(overallStatus)}`}>{overallStatus} Performance</span>
                <div className="progress-wrap" style={{ marginTop: '12px' }}>
                  <div
                    className="progress-bar"
                    style={{ width: `${avgQpi}%`, background: `linear-gradient(90deg, ${statusColor(overallStatus)}, ${statusColor(overallStatus)}bb)` }}
                  />
                </div>
              </div>

              <div className="live-kpi-card">
                <div className="kpi-label">Average Accuracy</div>
                <div className="kpi-value" style={{ color: '#67e8f9' }}>
                  {avgAccuracy}<span className="kpi-unit">%</span>
                </div>
                <span className="badge badge-cyan">Across Completed Exams</span>
                <div className="progress-wrap" style={{ marginTop: '12px' }}>
                  <div className="progress-bar" style={{ width: `${avgAccuracy}%`, background: 'linear-gradient(90deg,#06b6d4,#6366f1)' }} />
                </div>
              </div>

              <div className="live-kpi-card">
                <div className="kpi-label">Pass Rate & Completion</div>
                <div className="kpi-value" style={{ color: '#10b981' }}>
                  {passRate}<span className="kpi-unit">%</span>
                </div>
                <div className="live-mini-stats" style={{ marginTop: '4px' }}>
                  <span>🏆 {passCount} Passed</span>
                  <span>❌ {totalAttempts - passCount} Retry</span>
                </div>
                <div className="progress-wrap" style={{ marginTop: '12px' }}>
                  <div className="progress-bar" style={{ width: `${passRate}%`, background: 'linear-gradient(90deg,#10b981,#06b6d4)' }} />
                </div>
              </div>

              <div className="live-kpi-card">
                <div className="kpi-label">Total Completed Tests</div>
                <div className="kpi-value" style={{ color: '#c4b5fd' }}>{totalAttempts}</div>
                <span className="badge badge-primary">Synced in MongoDB</span>
                <div className="live-mini-stats" style={{ marginTop: '6px' }}>
                  <span>⏱️ {overallAvgTime}s avg/question</span>
                </div>
              </div>
            </div>

            {/* Performance Trend SVG Chart */}
            <div className="card live-chart-card anim-fadeInUp delay-2" style={{ marginBottom: '28px' }}>
              <div className="live-chart-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div>
                  <h3 className="live-chart-title" style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700 }}>
                    📈 Real-Time Score History & Performance Curve
                  </h3>
                  <p className="text-muted" style={{ margin: '4px 0 0', fontSize: '0.85rem' }}>
                    Visual progress trend across your completed assessment attempts
                  </p>
                </div>
                <span className="badge badge-primary">{totalAttempts} Evaluated Tests</span>
              </div>
              <div className="live-chart-body" style={{ overflowX: 'auto' }}>
                <svg viewBox={`0 0 ${chartWidth} ${chartH + 30}`} className="live-svg" style={{ minWidth: '100%', height: '150px' }}>
                  <defs>
                    <linearGradient id="liveTelemetryGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.45" />
                      <stop offset="100%" stopColor="#6366f1" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {[25, 50, 75, 100].map(v => {
                    const y = chartH - (v / chartMax) * chartH + 15
                    return (
                      <g key={v}>
                        <line x1={0} y1={y} x2={chartWidth} y2={y} stroke="rgba(255,255,255,0.06)" strokeWidth={1} strokeDasharray="3 3" />
                        <text x={4} y={y - 3} fill="#64748b" fontSize={9}>{v}%</text>
                      </g>
                    )
                  })}
                  {/* Area */}
                  {totalAttempts > 1 && (
                    <path
                      d={readings.map((r, i) => {
                        const x = totalAttempts === 1 ? chartWidth / 2 : (i / (totalAttempts - 1)) * (chartWidth - 50) + 25
                        const y = chartH - (r.qpi / chartMax) * chartH + 15
                        return `${i === 0 ? 'M' : 'L'}${x},${y}`
                      }).join(' ') + ` L${chartWidth - 25},${chartH + 15} L25,${chartH + 15} Z`}
                      fill="url(#liveTelemetryGrad)"
                    />
                  )}
                  {/* Line */}
                  {totalAttempts > 1 && (
                    <path
                      d={readings.map((r, i) => {
                        const x = (i / (totalAttempts - 1)) * (chartWidth - 50) + 25
                        const y = chartH - (r.qpi / chartMax) * chartH + 15
                        return `${i === 0 ? 'M' : 'L'}${x},${y}`
                      }).join(' ')}
                      fill="none"
                      stroke="#06b6d4"
                      strokeWidth={2.8}
                      strokeLinejoin="round"
                    />
                  )}
                  {/* Dots & Labels */}
                  {readings.map((r, i) => {
                    const x = totalAttempts === 1 ? chartWidth / 2 : (i / (totalAttempts - 1)) * (chartWidth - 50) + 25
                    const y = chartH - (r.qpi / chartMax) * chartH + 15
                    return (
                      <g key={i}>
                        <circle cx={x} cy={y} r={4.5} fill="#10b981" stroke="#fff" strokeWidth={1.5} />
                        <text x={x} y={y - 8} fill="#cbd5e1" fontSize={8} textAnchor="middle">{r.qpi}%</text>
                      </g>
                    )
                  })}
                </svg>
              </div>
            </div>

            {/* Live Activities Stream & Stored Table */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '24px', marginBottom: '32px' }}>
              {/* Live Activity Telemetry */}
              <div className="card anim-fadeInUp delay-2" style={{ padding: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>📡</span> Live System Activity Feed
                  </h3>
                  <span className="badge badge-success" style={{ fontSize: '0.75rem' }}>Active Sync</span>
                </div>

                <div style={{ maxHeight: '340px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {activities && activities.length > 0 ? (
                    activities.map((act, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '10px 14px',
                          borderRadius: '10px',
                          background: 'rgba(255, 255, 255, 0.03)',
                          border: '1px solid rgba(255, 255, 255, 0.06)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px'
                        }}
                      >
                        <span style={{ fontSize: '1.4rem' }}>{act.icon || '📝'}</span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {act.title}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                            {act.userName || 'Student'} • {act.timestamp || act.createdAt ? new Date(act.timestamp || act.createdAt).toLocaleTimeString() : 'Recently'}
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    readings.slice(-6).reverse().map((r, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '10px 14px',
                          borderRadius: '10px',
                          background: 'rgba(255, 255, 255, 0.03)',
                          border: '1px solid rgba(255, 255, 255, 0.06)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px'
                        }}
                      >
                        <span style={{ fontSize: '1.4rem' }}>{r.qpi >= 50 ? '🎓' : '📝'}</span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {r.title}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                            Score: <strong style={{ color: statusColor(r.status) }}>{r.qpi}%</strong> • {r.status}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Real-time Session Overview */}
              <div className="card anim-fadeInUp delay-2" style={{ padding: '24px' }}>
                <h3 style={{ margin: '0 0 16px 0', fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>🛡️</span> Live Proctoring & Verification Status
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ padding: '14px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
                    <div style={{ fontWeight: 700, color: '#6ee7b7', marginBottom: '4px', fontSize: '0.92rem' }}>
                      🟢 Live Camera Spectator Active
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#94a3b8', lineHeight: 1.5 }}>
                      Proctor camera streaming is available. Instructors and proctors can monitor active examinations live from the "Camera Activity" tab.
                    </div>
                  </div>

                  <div style={{ padding: '14px', borderRadius: '12px', background: 'rgba(99, 102, 241, 0.08)', border: '1px solid rgba(99, 102, 241, 0.25)' }}>
                    <div style={{ fontWeight: 700, color: '#a5b4fc', marginBottom: '4px', fontSize: '0.92rem' }}>
                      📜 Automated Certificate Issuance
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#94a3b8', lineHeight: 1.5 }}>
                      Every completed assessment generates a verified academic certificate stored directly in your User Panel with offline PDF download and print options.
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => navigate('spectate')}
                      style={{ flex: 1, padding: '10px' }}
                    >
                      🎥 Open Camera Spectator
                    </button>
                    <button
                      className="btn btn-outline btn-sm"
                      onClick={() => navigate('status')}
                      style={{ flex: 1, padding: '10px' }}
                    >
                      👤 View User Panel
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Stored Attempts Table */}
            <div className="card anim-fadeInUp delay-3" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="live-table-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 24px', borderBottom: '1px solid var(--clr-border)' }}>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>📋 Stored Telemetry Log</h3>
                <span className="badge badge-primary">{totalAttempts} records recorded</span>
              </div>
              <div className="table-wrap" style={{ border: 'none', borderRadius: 0 }}>
                <table className="table" id="stored-history-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Quiz Title</th>
                      <th>Subject</th>
                      <th>Date</th>
                      <th>Score</th>
                      <th>Accuracy</th>
                      <th>Avg Time</th>
                      <th>Outcome</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...readings].reverse().map((r, i) => (
                      <tr key={i}>
                        <td style={{ color: '#64748b', fontSize: '0.8rem' }}>{totalAttempts - i}</td>
                        <td><strong>{r.title}</strong></td>
                        <td className="meta-text">{r.subject}</td>
                        <td style={{ color: '#64748b', fontSize: '0.8rem' }}>
                          {new Date(r.dateStr).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                        </td>
                        <td style={{ fontWeight: 700, color: statusColor(r.status) }}>{r.qpi}%</td>
                        <td>{r.accuracy}%</td>
                        <td>{r.avgTime}s</td>
                        <td><span className={`badge ${statusBadge(r.status)}`}>{r.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
