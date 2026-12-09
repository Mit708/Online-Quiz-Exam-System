import { useState } from 'react'
import './AuthPage.css'

export default function AuthPage({ onLogin, navigate, initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode) // 'login' | 'register' | 'admin'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('user')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Forgot Password modal state
  const [showForgotModal, setShowForgotModal] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotStep, setForgotStep] = useState('request') // 'request' | 'reset'
  const [resetCode, setResetCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [forgotLoading, setForgotLoading] = useState(false)
  const [forgotMsg, setForgotMsg] = useState('')
  const [forgotErr, setForgotErr] = useState('')

  const handleQuickLogin = (emailVal, passVal) => {
    setEmail(emailVal)
    setPassword(passVal)
  }

  const handleRequestResetCode = async (e) => {
    e.preventDefault()
    if (!forgotEmail || !forgotEmail.trim()) {
      setForgotErr('Please enter your account email address')
      return
    }
    setForgotLoading(true)
    setForgotErr('')
    setForgotMsg('')
    try {
      const res = await fetch('http://localhost:5000/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim() })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Failed to request reset PIN')
      setForgotMsg(data.message || `Password reset PIN sent to ${forgotEmail}. Please check your inbox.`)
      setForgotStep('reset')
    } catch (err) {
      setForgotErr(err.message)
    } finally {
      setForgotLoading(false)
    }
  }

  const handlePerformPasswordReset = async (e) => {
    e.preventDefault()
    if (!resetCode || !resetCode.trim()) {
      setForgotErr('Please enter the 6-digit verification code from your email')
      return
    }
    if (!newPassword || newPassword.length < 6) {
      setForgotErr('New password must be at least 6 characters long')
      return
    }
    setForgotLoading(true)
    setForgotErr('')
    setForgotMsg('')
    try {
      const res = await fetch('http://localhost:5000/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          token: resetCode.trim(),
          newPassword
        })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Failed to update password')
      setForgotMsg('🎉 Password reset successfully! You can now sign in with your new password.')
      setTimeout(() => {
        setShowForgotModal(false)
        setPassword(newPassword)
        setEmail(forgotEmail)
        setSuccess('Password updated successfully! Enter your password to sign in.')
      }, 1500)
    } catch (err) {
      setForgotErr(err.message)
    } finally {
      setForgotLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)

    const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login'
    const payload = mode === 'register'
      ? { name, email, password, role }
      : { email, password }

    try {
      const res = await fetch(`http://localhost:5000${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.message || 'Authentication failed')
      }

      if (data.pendingApproval) {
        setSuccess(data.message || '📩 Admin Registration Request submitted! Waiting for Main Admin approval.')
        setLoading(false)
        return
      }

      setSuccess('Authentication successful! Logging you in...')
      localStorage.setItem('oqes_token', data.token)
      localStorage.setItem('oqes_user', JSON.stringify(data.user))
      
      setTimeout(() => {
        onLogin(data.user)
        if (data.user.role === 'admin') {
          navigate('admin')
        } else {
          navigate('home')
        }
      }, 600)
    } catch (err) {
      if (err.message.includes('fetch') || err.message.includes('Failed')) {
        // Full offline fallback when no local server or network is active
        console.warn('Backend server offline, executing offline authentication')
        
        if (mode === 'register') {
          if (role === 'admin') {
            const pendingReqs = JSON.parse(localStorage.getItem('oqes_offline_requests') || '[]')
            pendingReqs.push({ _id: 'req_' + Date.now(), name, email, password, role: 'admin', status: 'pending', createdAt: new Date().toISOString() })
            localStorage.setItem('oqes_offline_requests', JSON.stringify(pendingReqs))
            setSuccess('📩 Admin Registration Request submitted (Offline Mode)! Waiting for Main Admin approval.')
            setLoading(false)
            return
          } else {
            const offlineUsers = JSON.parse(localStorage.getItem('oqes_offline_users') || '[]')
            const newUser = { id: 'user_' + Date.now(), name, email, role: 'user', status: 'active' }
            offlineUsers.push({ ...newUser, password })
            localStorage.setItem('oqes_offline_users', JSON.stringify(offlineUsers))
            localStorage.setItem('oqes_user', JSON.stringify(newUser))
            setSuccess('User Account created (Offline Mode)! Logging you in...')
            setTimeout(() => { onLogin(newUser); navigate('home') }, 600)
            return
          }
        } else {
          // Login Mode
          if (email === 'admin@oqes.com' && password === 'admin123') {
            const mainAdmin = { id: 'admin_main_001', name: 'Main Admin', email: 'admin@oqes.com', role: 'admin', isSuperAdmin: true }
            localStorage.setItem('oqes_user', JSON.stringify(mainAdmin))
            setSuccess('Main Admin authenticated (Offline Mode)!')
            setTimeout(() => { onLogin(mainAdmin); navigate('admin') }, 500)
            return
          }

          const offlineUsers = JSON.parse(localStorage.getItem('oqes_offline_users') || '[]')
          const found = offlineUsers.find(u => u.email === email && u.password === password)

          if (found) {
            if (found.status === 'pending') {
              setError('⏳ Your Admin Account request is pending approval by the Main Admin.')
              setLoading(false)
              return
            }
            const loggedUser = { id: found.id || found._id, name: found.name, email: found.email, role: found.role }
            localStorage.setItem('oqes_user', JSON.stringify(loggedUser))
            setSuccess('Authenticated (Offline Mode)!')
            setTimeout(() => { onLogin(loggedUser); navigate(loggedUser.role === 'admin' ? 'admin' : 'home') }, 500)
            return
          }

          // Check pending offline requests
          const pendingReqs = JSON.parse(localStorage.getItem('oqes_offline_requests') || '[]')
          const foundPending = pendingReqs.find(r => r.email === email)
          if (foundPending) {
            setError('⏳ Your Admin Account request is pending approval by the Main Admin.')
            setLoading(false)
            return
          }

          setError('Invalid email or password (Offline Mode). Default Main Admin: admin@oqes.com / admin123')
        }
      } else {
        setError(err.message)
      }
    } finally {
      setLoading(false)
    }
  }

  const [showPassword, setShowPassword] = useState(false)

  const handleQuickDemoStudent = () => {
    const demoUser = {
      id: 'student_demo_01',
      name: 'Mit Thummar',
      email: 'student@oqes.com',
      role: 'user'
    }
    localStorage.setItem('oqes_user', JSON.stringify(demoUser))
    setSuccess('✨ Welcome, Mit! Instant demo student access activated...')
    setTimeout(() => {
      onLogin(demoUser)
      navigate('home')
    }, 450)
  }

  const handleQuickDemoAdmin = () => {
    const mainAdmin = {
      id: 'admin_main_001',
      name: 'Main Admin',
      email: 'admin@oqes.com',
      role: 'admin',
      isSuperAdmin: true
    }
    localStorage.setItem('oqes_user', JSON.stringify(mainAdmin))
    setSuccess('👑 Master Admin Console credentials loaded!')
    setTimeout(() => {
      onLogin(mainAdmin)
      navigate('admin')
    }, 450)
  }

  return (
    <div className={`auth-page ${mode === 'admin' ? 'auth-page-admin' : ''}`}>
      <div className="container">
        <div className={`auth-card-wrapper anim-fadeInUp ${mode === 'admin' ? 'admin-gateway-card' : ''}`}>
          {/* Header */}
          <div className="auth-header">
            {mode === 'admin' ? (
              <div className="admin-gateway-badge-row">
                <span className="badge badge-warning">🛡️ RESTRICTED ACCESS</span>
                <span className="badge badge-primary">LEVEL 4 CLEARANCE</span>
              </div>
            ) : (
              <span className="badge badge-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <svg viewBox="0 0 100 100" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style={{ verticalAlign: 'middle' }}>
                  <circle cx="47" cy="46" r="22" stroke="white" strokeWidth="7" strokeOpacity="0.95"/>
                  <line x1="63" y1="62" x2="74" y2="74" stroke="white" strokeWidth="7" strokeLinecap="round" strokeOpacity="0.95"/>
                  <polyline points="37,46 44,54 58,38" fill="none" stroke="#06b6d4" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                OQES Portal 2026
              </span>
            )}

            <h1 className="auth-title">
              {mode === 'login' && 'Student & User Login'}
              {mode === 'register' && 'Create New Account'}
              {mode === 'admin' && 'Enterprise Admin Console Gateway'}
            </h1>
            <p className="text-muted">
              {mode === 'login' && 'Sign in to attempt academic quizzes, monitor real-time proctoring, and track progress.'}
              {mode === 'register' && 'Register a new student account or request administrative rights from the Main Admin.'}
              {mode === 'admin' && 'Dedicated administrative terminal with MongoDB controls, user oversight, and exam creation tools.'}
            </p>
          </div>

          {/* Role / Mode Selector Tabs */}
          <div className="auth-tabs" role="tablist">
            <button
              className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
              onClick={() => { setMode('login'); setError(''); setSuccess('') }}
            >
              👤 Student Login
            </button>
            <button
              className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
              onClick={() => { setMode('register'); setError(''); setSuccess('') }}
            >
              📝 Register
            </button>
            <button
              className={`auth-tab admin-tab ${mode === 'admin' ? 'active' : ''}`}
              onClick={() => { setMode('admin'); setError(''); setSuccess('') }}
            >
              👑 Admin Console
            </button>
          </div>

          {/* Dedicated Admin Security Banner */}
          {mode === 'admin' && (
            <div className="admin-security-banner">
              <div className="admin-sec-left">
                <span className="live-pulse-dot" style={{ width: '8px', height: '8px' }} />
                <span>Encrypted Session • Audit Logging Active</span>
              </div>
              <button
                type="button"
                className="btn-quick-admin-fill"
                onClick={() => handleQuickLogin('admin@oqes.com', 'admin123')}
                title="Autofill standard Admin credentials"
              >
                ⚡ Autofill Admin Login
              </button>
            </div>
          )}

          {error && <div className="alert alert-danger" style={{ marginBottom: '16px' }}>⚠️ {error}</div>}
          {success && <div className="alert alert-success" style={{ marginBottom: '16px' }}>✅ {success}</div>}

          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === 'register' && (
              <div className="form-group">
                <label className="form-label">Full Name</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Mit Thummar"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="form-group">
              <label className="form-label">{mode === 'admin' ? 'Admin Master Email' : 'Email Address'}</label>
              <input
                type="email"
                className="form-input"
                placeholder={mode === 'admin' ? 'admin@oqes.com' : 'name@domain.com'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="form-label">{mode === 'admin' ? 'Admin Access Key / Password' : 'Password'}</label>
                <button
                  type="button"
                  className="password-toggle-text-btn"
                  onClick={() => setShowPassword(p => !p)}
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? '👁️ Hide' : '👁️ Show'}
                </button>
              </div>
              <div className="password-input-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="form-input password-input"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              {mode !== 'register' && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(email)
                      setForgotErr('')
                      setForgotMsg('')
                      setForgotStep('request')
                      setShowForgotModal(true)
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#06b6d4',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: 0
                    }}
                  >
                    Forgot Password?
                  </button>
                </div>
              )}
            </div>

            {mode === 'register' && (
              <div className="form-group">
                <label className="form-label">Account Role</label>
                <select
                  className="form-select"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                >
                  <option value="user">Student / User (Instant Registration)</option>
                  <option value="admin">Admin Account (Requires Main Admin Approval)</option>
                </select>
                {role === 'admin' && (
                  <p className="text-muted" style={{ fontSize: '0.78rem', marginTop: '6px', color: '#f59e0b' }}>
                    ℹ️ Note: Admin registration requests are submitted to the Main Admin for approval before login is enabled.
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              className={`btn btn-lg auth-submit-btn ${mode === 'admin' ? 'btn-admin-submit' : 'btn-primary'} ${loading ? 'loading' : ''}`}
              disabled={loading}
            >
              {loading ? 'Processing...' : (
                mode === 'login' ? '🔑 Sign In to Portal' :
                mode === 'register' ? (role === 'admin' ? '📩 Send Admin Request' : '✨ Create User Account') :
                '🛡️ Authenticate & Launch Admin Console'
              )}
            </button>
          </form>

          {/* Quick Demo Shortcuts for instant exploration */}
          <div className="auth-quick-fill">
            <div className="quick-fill-label">⚡ Fast-Track Instant Demo Access:</div>
            <div className="quick-fill-buttons">
              <button
                type="button"
                className="btn btn-sm btn-ghost demo-shortcut-btn"
                onClick={handleQuickDemoStudent}
                title="Enter immediately as demo student"
              >
                🎓 Student Demo
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost demo-shortcut-btn"
                onClick={handleQuickDemoAdmin}
                title="Launch Master Administrator Console"
              >
                👑 Master Admin Demo
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Forgot Password Modal Dialog */}
      {showForgotModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px'
          }}
          onClick={() => setShowForgotModal(false)}
        >
          <div
            style={{
              background: '#12142d',
              border: '1px solid rgba(99, 102, 241, 0.3)',
              borderRadius: '16px',
              maxWidth: '460px',
              width: '100%',
              padding: '24px',
              boxShadow: '0 20px 40px rgba(0,0,0,0.6)'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#fff' }}>
                🔑 Reset Your Password
              </h3>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  fontSize: '1.5rem',
                  cursor: 'pointer',
                  lineHeight: 1
                }}
              >
                ×
              </button>
            </div>

            {forgotErr && (
              <div className="alert alert-danger" style={{ marginBottom: '14px', fontSize: '0.85rem' }}>
                ⚠️ {forgotErr}
              </div>
            )}

            {forgotMsg && (
              <div className="alert alert-success" style={{ marginBottom: '14px', fontSize: '0.85rem' }}>
                {forgotMsg}
              </div>
            )}

            {forgotStep === 'request' ? (
              <form onSubmit={handleRequestResetCode}>
                <p style={{ color: '#94a3b8', fontSize: '0.88rem', marginBottom: '16px', lineHeight: 1.5 }}>
                  Enter your registered email address and we'll send you a 6-digit verification code to reset your password.
                </p>
                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label className="form-label">Registered Email Address</label>
                  <input
                    type="email"
                    required
                    className="form-input"
                    placeholder="name@domain.com"
                    value={forgotEmail}
                    onChange={e => setForgotEmail(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setShowForgotModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={forgotLoading}
                  >
                    {forgotLoading ? 'Sending...' : '📨 Send Verification Code'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handlePerformPasswordReset}>
                <p style={{ color: '#94a3b8', fontSize: '0.88rem', marginBottom: '16px', lineHeight: 1.5 }}>
                  Check your inbox at <strong>{forgotEmail}</strong> for the 6-digit code.
                </p>
                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label className="form-label">6-Digit Verification Code</label>
                  <input
                    type="text"
                    required
                    maxLength="6"
                    className="form-input"
                    placeholder="123456"
                    value={resetCode}
                    onChange={e => setResetCode(e.target.value)}
                    style={{ letterSpacing: '4px', fontSize: '1.1rem', fontWeight: 700 }}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: '18px' }}>
                  <label className="form-label">New Password (Min. 6 chars)</label>
                  <input
                    type="password"
                    required
                    minLength="6"
                    className="form-input"
                    placeholder="••••••••"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setForgotStep('request')}
                  >
                    ← Re-send Code
                  </button>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setShowForgotModal(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={forgotLoading}
                    >
                      {forgotLoading ? 'Updating...' : '🔒 Reset Password'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
