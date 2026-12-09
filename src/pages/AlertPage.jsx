import { useState, useEffect, useCallback } from 'react'
import './AlertPage.css'

const TYPE_MAP = {
  danger:  { badge: 'badge-danger',  icon: '🚨', alertClass: 'alert-danger',  label: 'Critical' },
  warning: { badge: 'badge-warning', icon: '⚠️', alertClass: 'alert-warning', label: 'Warning'  },
  success: { badge: 'badge-success', icon: '✅', alertClass: 'alert-success', label: 'Good'     },
  info:    { badge: 'badge-cyan',    icon: 'ℹ️', alertClass: 'alert-info',    label: 'Info'     },
}

export default function AlertPage({ navigate, currentUser }) {
  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [threshold, setThreshold] = useState(() => {
    try {
      const saved = localStorage.getItem('oqes_alert_threshold')
      return saved ? Number(saved) : 60
    } catch { return 60 }
  })
  const [ledOn, setLedOn] = useState(true)
  const [buzzerOn, setBuzzerOn] = useState(false)

  useEffect(() => {
    try { localStorage.setItem('oqes_alert_threshold', String(threshold)) } catch { /* ignore */ }
  }, [threshold])

  const loadAlerts = useCallback(async () => {
    setLoading(true)
    let resultsList = []
    const uId = currentUser?.id || currentUser?._id
    const userEmail = currentUser?.email

    try {
      const token = localStorage.getItem('oqes_token')
      const params = []
      if (uId) params.push(`userId=${encodeURIComponent(uId)}`)
      if (userEmail) params.push(`userEmail=${encodeURIComponent(userEmail)}`)
      const url = params.length > 0 ? `http://localhost:5000/api/results?${params.join('&')}` : 'http://localhost:5000/api/results'
      const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data.results)) resultsList = data.results
      }
    } catch {
      try {
        resultsList = JSON.parse(localStorage.getItem('oqes_quiz_history') || '[]')
      } catch { resultsList = [] }
    }

    const generatedAlerts = resultsList.map((r, idx) => {
      const score = Number(r.score) || 0
      const timeLabel = r.createdAt ? new Date(r.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : 'Recent'
      if (score < Math.min(50, threshold)) {
        return {
          id: r._id || r.id || `al_${idx}`,
          type: 'danger',
          title: `Below Threshold (${score}%) — ${r.quizTitle}`,
          desc: `Your QPI dropped to ${score}%, below your alert threshold (${threshold}%). Review explanations to strengthen this module.`,
          time: timeLabel,
          subject: r.subject || 'General',
          qpi: score,
          read: false
        }
      }
      if (score < threshold || score < 75) {
        return {
          id: r._id || r.id || `al_${idx}`,
          type: 'warning',
          title: `Moderate Score (${score}%) — ${r.quizTitle}`,
          desc: `Score is ${score}% (${score < threshold ? `below target threshold ${threshold}%` : 'Moderate range'}). Aim for 75%+ for Good standing.`,
          time: timeLabel,
          subject: r.subject || 'General',
          qpi: score,
          read: idx > 1
        }
      }
      return {
        id: r._id || r.id || `al_${idx}`,
        type: 'success',
        title: `Good Performance Achieved! (${score}%) — ${r.quizTitle}`,
        desc: `Excellent QPI of ${score}% with ${r.accuracy || score}% accuracy! Certificate recorded.`,
        time: timeLabel,
        subject: r.subject || 'General',
        qpi: score,
        read: true
      }
    })

    if (generatedAlerts.length === 0) {
      generatedAlerts.push({
        id: 'al_welcome',
        type: 'info',
        title: 'Performance Alerts Ready',
        desc: 'Take your first quiz to start receiving real-time score, proctoring, and threshold alerts.',
        time: 'Just now',
        subject: 'System',
        qpi: null,
        read: false
      })
    }

    setAlerts(generatedAlerts)
    setLoading(false)
  }, [currentUser, threshold])

  useEffect(() => {
    loadAlerts()
  }, [loadAlerts])

  const unread = alerts.filter(a => !a.read).length

  const markRead = (id) => setAlerts(prev => prev.map(a => a.id === id ? {...a, read: true} : a))
  const markAllRead = () => setAlerts(prev => prev.map(a => ({...a, read: true})))
  const dismiss = (id) => setAlerts(prev => prev.filter(a => a.id !== id))

  const filtered = filter === 'all' ? alerts : alerts.filter(a => a.type === filter)

  return (
    <div className="alert-page">
      <div className="container">
        {/* Header */}
        <div className="page-header anim-fadeInUp">
          <div>
            <span className="badge badge-warning">🔔 Alerts</span>
            <h1 className="section-title" style={{marginTop:'10px'}}>Notification Center</h1>
            <p className="text-muted" style={{marginTop:'8px'}}>
              {loading
                ? 'Syncing alerts with MongoDB...'
                : unread > 0
                  ? <><strong style={{color:'#fda4af'}}>{unread} unread</strong> alerts require your attention</>
                  : 'All alerts have been reviewed'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-outline btn-sm" onClick={loadAlerts}>
              🔄 Sync
            </button>
            <button id="mark-all-read-btn" className="btn btn-ghost btn-sm" onClick={markAllRead}>
              ✓ Mark All Read
            </button>
          </div>
        </div>

        {/* Alert Status Panel */}
        <div className="alert-status-panel anim-scaleIn delay-1">
          <div className="asp-item asp-danger">
            <div className="asp-icon">🚨</div>
            <div>
              <div className="asp-val">{alerts.filter(a=>a.type==='danger').length}</div>
              <div className="asp-label">Critical</div>
            </div>
          </div>
          <div className="asp-item asp-warning">
            <div className="asp-icon">⚠️</div>
            <div>
              <div className="asp-val">{alerts.filter(a=>a.type==='warning').length}</div>
              <div className="asp-label">Warnings</div>
            </div>
          </div>
          <div className="asp-item asp-success">
            <div className="asp-icon">✅</div>
            <div>
              <div className="asp-val">{alerts.filter(a=>a.type==='success').length}</div>
              <div className="asp-label">Good</div>
            </div>
          </div>
          <div className="asp-divider" />
          {/* LED/Buzzer status */}
          <div className="asp-device">
            <div className="asp-device-label">LED Alert</div>
            <button
              id="toggle-led-btn"
              className={`device-toggle ${ledOn ? 'device-on' : ''}`}
              onClick={() => setLedOn(v => !v)}
              aria-label={`LED Alert ${ledOn ? 'ON' : 'OFF'}`}
            >
              <span className="device-dot" />
              <span className="device-text">{ledOn ? 'ON' : 'OFF'}</span>
            </button>
          </div>
          <div className="asp-device">
            <div className="asp-device-label">Buzzer</div>
            <button
              id="toggle-buzzer-btn"
              className={`device-toggle ${buzzerOn ? 'device-on device-on-amber' : ''}`}
              onClick={() => setBuzzerOn(v => !v)}
              aria-label={`Buzzer ${buzzerOn ? 'ON' : 'OFF'}`}
            >
              <span className="device-dot" />
              <span className="device-text">{buzzerOn ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        </div>

        {/* Threshold Config */}
        <div className="card threshold-card anim-fadeInUp delay-2">
          <div className="threshold-header">
            <div>
              <h3>🎛️ Alert Threshold Configuration</h3>
              <p className="text-muted text-sm" style={{marginTop:'4px'}}>Alerts trigger when QPI falls below this value</p>
            </div>
            <span className="badge badge-primary" style={{fontSize:'1rem',padding:'8px 18px'}}>
              Threshold: {threshold}
            </span>
          </div>
          <div className="threshold-slider-wrap">
            <span className="text-sm text-muted">0</span>
            <input
              id="threshold-slider"
              type="range"
              min={0} max={100} value={threshold}
              onChange={e => setThreshold(+e.target.value)}
              className="threshold-slider"
              aria-label="Alert threshold value"
            />
            <span className="text-sm text-muted">100</span>
          </div>
          <div className="threshold-zones">
            <div className="zone zone-poor">Poor (0–49)</div>
            <div className="zone zone-moderate">Moderate (50–74)</div>
            <div className="zone zone-good">Good (75–100)</div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="alert-filter-tabs anim-fadeInUp delay-3">
          {['all','danger','warning','success'].map(f => (
            <button
              key={f}
              id={`filter-${f}-btn`}
              className={`filter-tab ${filter === f ? 'active' : ''}`}
              onClick={() => setFilter(f)}
            >
              {f === 'all' ? `All (${alerts.length})` :
               f === 'danger' ? `🚨 Critical (${alerts.filter(a=>a.type==='danger').length})` :
               f === 'warning' ? `⚠️ Warnings (${alerts.filter(a=>a.type==='warning').length})` :
               `✅ Good (${alerts.filter(a=>a.type==='success').length})`}
            </button>
          ))}
        </div>

        {/* Alert List */}
        <div className="alert-list anim-fadeInUp delay-4">
          {filtered.length === 0 ? (
            <div className="alert-empty">
              <span>🔔</span>
              <p>No alerts in this category</p>
            </div>
          ) : filtered.map(a => {
            const m = TYPE_MAP[a.type] || TYPE_MAP.info
            return (
              <div
                key={a.id}
                className={`alert-item ${a.read ? 'alert-read' : 'alert-unread'}`}
                onClick={() => markRead(a.id)}
                role="article"
              >
                <div className="alert-item-icon">{m.icon}</div>
                <div className="alert-item-body">
                  <div className="alert-item-top">
                    <div className="alert-item-title">
                      {!a.read && <span className="unread-dot" />}
                      {a.title}
                    </div>
                    <div className="alert-item-badges">
                      <span className={`badge ${m.badge}`}>{m.label}</span>
                      {a.qpi && <span className="badge badge-primary">QPI: {a.qpi}</span>}
                    </div>
                  </div>
                  <div className="alert-item-desc">{a.desc}</div>
                  <div className="alert-item-meta">
                    <span>📚 {a.subject}</span>
                    <span>🕐 {a.time}</span>
                    {a.read && <span style={{color:'#10b981', fontSize:'0.75rem'}}>✓ Read</span>}
                  </div>
                </div>
                <button
                  className="alert-dismiss"
                  onClick={(e) => { e.stopPropagation(); dismiss(a.id) }}
                  aria-label="Dismiss alert"
                >✕</button>
              </div>
            )
          })}
        </div>

        {/* Actions */}
        <div className="live-actions anim-fadeInUp delay-5">
          <button className="btn btn-primary" onClick={() => navigate('live')}>📊 Live Readings</button>
          <button className="btn btn-ghost" onClick={() => navigate('status')}>🎯 View Status</button>
        </div>
      </div>
    </div>
  )
}
