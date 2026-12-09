import { useState, useEffect, useCallback } from 'react'
import './QuizSpectatePage.css'

export default function QuizSpectatePage({ currentUser, navigate, quizId = 'all' }) {
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [autoRefresh, setAutoRefresh] = useState(true)

  const fetchSpectatorFeeds = useCallback(async () => {
    try {
      const token = localStorage.getItem('oqes_token')
      const targetUrl = quizId && quizId !== 'all'
        ? `http://localhost:5000/api/proctor/spectate/${encodeURIComponent(quizId)}`
        : 'http://localhost:5000/api/proctor/spectate/all'

      const res = await fetch(targetUrl, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      })
      const data = await res.json()
      if (res.ok && data.sessions) {
        setSessions(data.sessions)
      }
    } catch (err) {
      console.warn('Backend spectate fetch error:', err.message)
    } finally {
      setLoading(false)
    }
  }, [quizId])

  useEffect(() => {
    fetchSpectatorFeeds()
    let timer = null
    if (autoRefresh) {
      timer = setInterval(fetchSpectatorFeeds, 1500) // Poll active frames every 1.5s
    }
    return () => clearInterval(timer)
  }, [fetchSpectatorFeeds, autoRefresh])

  return (
    <div className="spectate-page">
      <div className="container">
        <div className="spectate-header anim-fadeInUp">
          <div>
            <div className="spectate-badge-wrap">
              <span className="badge badge-primary">🎥 Live Proctoring Monitor</span>
              <span className="badge badge-danger">🔴 Live Camera Telemetry</span>
            </div>
            <h1 className="section-title" style={{ marginTop: '8px' }}>Active Student Camera Feeds</h1>
            <p className="text-muted" style={{ marginTop: '6px' }}>
              Real-time video proctoring wall displaying webcam feeds and motion monitoring of students currently giving exams.
            </p>
          </div>
          <div className="spectate-controls">
            <button
              className="btn btn-sm btn-outline"
              onClick={fetchSpectatorFeeds}
              title="Refresh camera feeds now"
            >
              🔄 Refresh
            </button>
            <button
              className={`btn btn-sm ${autoRefresh ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setAutoRefresh(v => !v)}
            >
              {autoRefresh ? '⏸ Pause Stream' : '▶ Resume Stream'}
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => navigate('live')}>
              ⬅ Live Data
            </button>
          </div>
        </div>

        {loading ? (
          <div className="spectate-grid anim-fadeIn">
            {[1, 2, 3].map(i => (
              <div key={i} className="card camera-feed-card">
                <div className="feed-header" style={{ marginBottom: '16px' }}>
                  <div className="skeleton" style={{ width: '120px', height: '18px' }} />
                  <div className="skeleton" style={{ width: '60px', height: '18px', borderRadius: '999px' }} />
                </div>
                <div className="skeleton" style={{ width: '100%', height: '220px', borderRadius: '12px' }} />
                <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'space-between' }}>
                  <div className="skeleton" style={{ width: '80px', height: '14px' }} />
                  <div className="skeleton" style={{ width: '60px', height: '14px' }} />
                </div>
              </div>
            ))}
          </div>
        ) : sessions.length === 0 ? (
          <div className="card spectate-empty anim-fadeInUp">
            <div className="empty-icon">📷</div>
            <h3>No Active Students Stream Right Now</h3>
            <p className="text-muted" style={{ maxWidth: '440px', margin: '8px auto 20px' }}>
              When a user starts taking this quiz, their camera feed will automatically appear on this screen in real-time.
            </p>
            <button className="btn btn-primary" onClick={() => navigate('quiz')}>
              ✏️ Test & Start Quiz Camera Preview
            </button>
          </div>
        ) : (
          <div className="spectate-grid anim-fadeInUp">
            {sessions.map((s, idx) => (
              <div key={s.userId || idx} className="card camera-feed-card">
                <div className="feed-header">
                  <div className="student-info">
                    <span className="status-dot online" />
                    <span className="student-name">{s.userName || 'Student'}</span>
                  </div>
                  <span className="badge badge-success">🟢 Active</span>
                </div>

                <div className="feed-video-container">
                  {s.frame ? (
                    <img src={s.frame} alt="Student camera stream" className="feed-video-frame" />
                  ) : (
                    <div className="feed-video-placeholder">
                      <div className="cam-icon">📹</div>
                      <div>Camera Initializing...</div>
                    </div>
                  )}
                  <div className="feed-overlay">
                    <span className="rec-dot" /> LIVE
                  </div>
                </div>

                <div className="feed-footer">
                  <div className="feed-metric">
                    <span className="lbl">Status:</span>
                    <span className="val">{s.status || 'Active Proctoring'}</span>
                  </div>
                  <div className="feed-metric">
                    <span className="lbl">Last Active:</span>
                    <span className="val">{new Date(s.lastUpdated).toLocaleTimeString()}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
