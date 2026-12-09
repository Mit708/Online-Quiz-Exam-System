import { useState, useEffect, useRef } from 'react'
import './LiveReadingsPage.css'

// Simulate live quiz data
function generateReading() {
  const qpi = Math.round(55 + Math.random() * 40)
  const accuracy = Math.round(50 + Math.random() * 45)
  const avgTime = (Math.random() * 40 + 10).toFixed(1)
  const attempts = Math.floor(Math.random() * 50 + 50)
  const status = qpi >= 75 ? 'Good' : qpi >= 50 ? 'Moderate' : 'Poor'
  return { qpi, accuracy, avgTime, attempts, status, ts: new Date() }
}

const HISTORY_MAX = 20

export default function LiveReadingsPage({ navigate }) {
  const [readings, setReadings] = useState(() => {
    const arr = []
    for (let i = HISTORY_MAX; i >= 0; i--) {
      const r = generateReading()
      r.ts = new Date(Date.now() - i * 2000)
      arr.push(r)
    }
    return arr
  })
  const [live, setLive] = useState(true)
  const [refreshInterval, setRefreshInterval] = useState(2)
  const intervalRef = useRef(null)

  const current = readings[readings.length - 1]

  useEffect(() => {
    if (!live) { clearInterval(intervalRef.current); return }
    intervalRef.current = setInterval(() => {
      setReadings(prev => {
        const next = [...prev, generateReading()]
        return next.length > HISTORY_MAX ? next.slice(next.length - HISTORY_MAX) : next
      })
    }, refreshInterval * 1000)
    return () => clearInterval(intervalRef.current)
  }, [live, refreshInterval])

  const statusColor = (s) => s === 'Good' ? '#10b981' : s === 'Moderate' ? '#f59e0b' : '#f43f5e'
  const statusBadge = (s) => s === 'Good' ? 'badge-success' : s === 'Moderate' ? 'badge-warning' : 'badge-danger'

  const chartMax = 100
  const chartH = 80

  return (
    <div className="live-page">
      <div className="container">
        {/* Page header */}
        <div className="page-header anim-fadeInUp">
          <div>
            <span className="badge badge-cyan">📊 Live Data</span>
            <h1 className="section-title" style={{marginTop:'10px'}}>Live Performance Readings</h1>
            <p className="text-muted" style={{marginTop:'8px'}}>Real-time quiz and exam performance data — updated every {refreshInterval}s</p>
          </div>
          <div className="live-controls">
            <div className="nav-status">
              <span className={`status-dot ${live ? 'online' : 'offline'}`} />
              {live ? 'LIVE' : 'PAUSED'}
            </div>
            <select
              className="form-input form-select"
              value={refreshInterval}
              onChange={e => setRefreshInterval(+e.target.value)}
              style={{width:'auto', padding:'8px 36px 8px 12px', fontSize:'0.82rem'}}
              id="refresh-interval-select"
            >
              <option value={1}>1s</option>
              <option value={2}>2s</option>
              <option value={5}>5s</option>
              <option value={10}>10s</option>
            </select>
            <button
              id="toggle-live-btn"
              className={`btn btn-sm ${live ? 'btn-outline' : 'btn-primary'}`}
              onClick={() => setLive(v => !v)}
            >
              {live ? '⏸ Pause' : '▶ Resume'}
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="live-kpi-grid anim-fadeInUp delay-1">
          <div className="live-kpi-card">
            <div className="kpi-label">Quiz Performance Index (QPI)</div>
            <div className="kpi-value" style={{color: statusColor(current.status)}}>
              {current.qpi}
              <span className="kpi-unit">/ 100</span>
            </div>
            <span className={`badge ${statusBadge(current.status)}`}>{current.status}</span>
            <div className="progress-wrap" style={{marginTop:'12px'}}>
              <div className="progress-bar" style={{width:`${current.qpi}%`, background:`linear-gradient(90deg, ${statusColor(current.status)}, ${statusColor(current.status)}bb)`}} />
            </div>
          </div>

          <div className="live-kpi-card">
            <div className="kpi-label">Answer Accuracy</div>
            <div className="kpi-value" style={{color:'#67e8f9'}}>{current.accuracy}<span className="kpi-unit">%</span></div>
            <span className="badge badge-cyan">Accuracy</span>
            <div className="progress-wrap" style={{marginTop:'12px'}}>
              <div className="progress-bar" style={{width:`${current.accuracy}%`, background:'linear-gradient(90deg,#06b6d4,#6366f1)'}} />
            </div>
          </div>

          <div className="live-kpi-card">
            <div className="kpi-label">Avg. Response Time</div>
            <div className="kpi-value" style={{color:'#fcd34d'}}>{current.avgTime}<span className="kpi-unit">s</span></div>
            <span className="badge badge-warning">Per Question</span>
            <div className="progress-wrap" style={{marginTop:'12px'}}>
              <div className="progress-bar" style={{width:`${(current.avgTime/50)*100}%`, background:'linear-gradient(90deg,#f59e0b,#ef4444)'}} />
            </div>
          </div>

          <div className="live-kpi-card">
            <div className="kpi-label">Total Attempts</div>
            <div className="kpi-value" style={{color:'#c4b5fd'}}>{current.attempts}</div>
            <span className="badge badge-primary">Sessions</span>
            <div className="live-mini-stats">
              <span>✅ {Math.round(current.attempts * current.accuracy / 100)} correct</span>
              <span>❌ {current.attempts - Math.round(current.attempts * current.accuracy / 100)} wrong</span>
            </div>
          </div>
        </div>

        {/* Sparkline Chart */}
        <div className="card live-chart-card anim-fadeInUp delay-2">
          <div className="live-chart-header">
            <h3 className="live-chart-title">📈 QPI Trend — Last {HISTORY_MAX} Readings</h3>
            <span className="badge badge-primary">Live Chart</span>
          </div>
          <div className="live-chart-body">
            <svg viewBox={`0 0 ${HISTORY_MAX * 30} ${chartH + 20}`} className="live-svg" preserveAspectRatio="none">
              <defs>
                <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {/* Grid lines */}
              {[25, 50, 75, 100].map(v => {
                const y = chartH - (v / chartMax) * chartH + 10
                return (
                  <g key={v}>
                    <line x1={0} y1={y} x2={HISTORY_MAX * 30} y2={y} stroke="rgba(99,102,241,0.1)" strokeWidth={1} />
                    <text x={2} y={y - 3} fill="#475569" fontSize={8}>{v}</text>
                  </g>
                )
              })}
              {/* Area */}
              <path
                d={readings.map((r, i) => {
                  const x = i * 30 + 15
                  const y = chartH - (r.qpi / chartMax) * chartH + 10
                  return `${i === 0 ? 'M' : 'L'}${x},${y}`
                }).join(' ') + ` L${(readings.length - 1) * 30 + 15},${chartH + 10} L15,${chartH + 10} Z`}
                fill="url(#chartGrad)"
              />
              {/* Line */}
              <path
                d={readings.map((r, i) => {
                  const x = i * 30 + 15
                  const y = chartH - (r.qpi / chartMax) * chartH + 10
                  return `${i === 0 ? 'M' : 'L'}${x},${y}`
                }).join(' ')}
                fill="none"
                stroke="#6366f1"
                strokeWidth={2}
                strokeLinejoin="round"
              />
              {/* Dots */}
              {readings.map((r, i) => (
                <circle
                  key={i}
                  cx={i * 30 + 15}
                  cy={chartH - (r.qpi / chartMax) * chartH + 10}
                  r={i === readings.length - 1 ? 5 : 3}
                  fill={i === readings.length - 1 ? '#8b5cf6' : '#6366f1'}
                />
              ))}
            </svg>
          </div>
        </div>

        {/* Data Table */}
        <div className="card anim-fadeInUp delay-3" style={{padding:0, overflow:'hidden'}}>
          <div className="live-table-header">
            <h3>📋 Reading History</h3>
            <span className="badge badge-primary">{readings.length} records</span>
          </div>
          <div className="table-wrap" style={{border:'none', borderRadius:0}}>
            <table className="table" id="live-readings-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Timestamp</th>
                  <th>QPI</th>
                  <th>Accuracy</th>
                  <th>Avg Time (s)</th>
                  <th>Attempts</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {[...readings].reverse().map((r, i) => (
                  <tr key={i}>
                    <td style={{color:'#64748b', fontSize:'0.8rem'}}>{readings.length - i}</td>
                    <td style={{color:'#64748b', fontSize:'0.8rem'}}>
                      {r.ts.toLocaleTimeString()}
                    </td>
                    <td style={{fontWeight:600, color: statusColor(r.status)}}>{r.qpi}</td>
                    <td>{r.accuracy}%</td>
                    <td>{r.avgTime}</td>
                    <td>{r.attempts}</td>
                    <td><span className={`badge ${statusBadge(r.status)}`}>{r.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="live-actions anim-fadeInUp delay-4">
          <button className="btn btn-primary" onClick={() => navigate('status')}>👤 User Panel & Results</button>
          <button className="btn btn-ghost" onClick={() => navigate('alert')}>🔔 Check Alerts</button>
          <button className="btn btn-ghost" onClick={() => navigate('quiz')}>✏️ Start New Quiz</button>
        </div>
      </div>
    </div>
  )
}
