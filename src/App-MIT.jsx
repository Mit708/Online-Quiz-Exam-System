import { useState, useEffect, Component } from 'react'
import Navbar from './components/Navbar'
import HomePage from './pages/HomePage'
import LiveReadingsPage from './pages/LiveReadingsPage'
import QuizStatusPage from './pages/QuizStatusPage'
import AlertPage from './pages/AlertPage'
import QuizPage from './pages/QuizPage'
import ResultsPage from './pages/ResultsPage'
import AuthPage from './pages/AuthPage'
import AdminDashboardPage from './pages/AdminDashboardPage'
import CreateQuizPage from './pages/CreateQuizPage'
import QuizSpectatePage from './pages/QuizSpectatePage'
import './App.css'

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="container" style={{ padding: '60px 20px', textAlign: 'center' }}>
          <div className="card" style={{ maxWidth: '560px', margin: '0 auto', padding: '36px' }}>
            <div style={{ fontSize: '3rem', marginBottom: '16px' }}>⚠️</div>
            <h2 style={{ marginBottom: '12px', fontSize: '1.4rem' }}>Something went wrong loading this page</h2>
            <p className="text-muted" style={{ marginBottom: '24px', fontSize: '0.95rem' }}>
              {this.state.error?.message || 'An unexpected error occurred.'}
            </p>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  this.setState({ hasError: false, error: null })
                  if (this.props.navigate) {
                    this.props.navigate('home')
                  }
                }}
              >
                🏠 Go to Home
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  this.setState({ hasError: false, error: null })
                  window.location.reload()
                }}
              >
                🔄 Refresh & Reload
              </button>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

const PAGES = {
  home: HomePage,
  live: LiveReadingsPage,
  status: QuizStatusPage,
  alert: AlertPage,
  quiz: QuizPage,
  'take-quiz': QuizPage,
  takeQuiz: QuizPage,
  results: ResultsPage,
  auth: AuthPage,
  admin: AdminDashboardPage,
  create: CreateQuizPage,
  'create-quiz': CreateQuizPage,
  createQuiz: CreateQuizPage,
  spectate: QuizSpectatePage,
  userpanel: QuizStatusPage,
}

export default function App() {
  const getInitialPage = () => {
    try {
      const hash = window.location.hash.replace(/^#\/?/, '').trim()
      if (hash && PAGES[hash]) return hash
    } catch { /* ignore */ }
    return 'home'
  }

  const [currentPage, setCurrentPage] = useState(getInitialPage)
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('oqes_theme') || 'dark'
    } catch {
      return 'dark'
    }
  })

  // Synchronize browser history and hash navigation (Back/Forward buttons)
  useEffect(() => {
    // Set initial history state if not already set
    if (!window.history.state || !window.history.state.page) {
      window.history.replaceState({ page: currentPage }, '', `#${currentPage}`)
    }

    const handlePopState = (event) => {
      const targetPage = event.state?.page || window.location.hash.replace(/^#\/?/, '').trim() || 'home'
      if (PAGES[targetPage]) {
        setCurrentPage(targetPage)
      } else {
        setCurrentPage('home')
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [currentPage])

  // Sync theme attribute with document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem('oqes_theme', theme)
    } catch { /* ignore */ }
  }, [theme])

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'))
  }

  const [quizResults, setQuizResults] = useState(() => {
    try {
      const stored = localStorage.getItem('oqes_last_result')
      return stored ? JSON.parse(stored) : null
    } catch {
      return null
    }
  })

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const stored = localStorage.getItem('oqes_user')
      return stored ? JSON.parse(stored) : null
    } catch {
      return null
    }
  })

  const navigate = (page, data, pushHistory = true) => {
    if (data) {
      setQuizResults(data)
      try {
        localStorage.setItem('oqes_last_result', JSON.stringify(data))
      } catch { /* ignore */ }
    }
    if (pushHistory && page !== currentPage) {
      try {
        window.history.pushState({ page, timestamp: Date.now() }, '', `#${page}`)
      } catch { /* ignore */ }
    }
    setCurrentPage(page)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const goBack = () => {
    if (window.history.length > 1) {
      window.history.back()
    } else {
      navigate('home')
    }
  }

  const handleLogin = (user) => {
    setCurrentUser(user)
  }

  const handleLogout = () => {
    localStorage.removeItem('oqes_user')
    localStorage.removeItem('oqes_token')
    setCurrentUser(null)
    navigate('home')
  }

  // Enforce mandatory Login / Register requirement before doing anything on the website
  // Protect admin console with role-based check
  let PageComponent = !currentUser ? AuthPage : (PAGES[currentPage] || HomePage)
  if (currentPage === 'admin' && currentUser?.role !== 'admin') {
    PageComponent = HomePage
  }

  return (
    <div className="app-root" data-theme={theme}>
      {/* Animated background orbs */}
      <div className="bg-orbs" aria-hidden="true">
        <div className="orb orb-1" />
        <div className="orb orb-2" />
        <div className="orb orb-3" />
      </div>

      <Navbar
        currentPage={currentPage}
        navigate={(page, data) => {
          if (!currentUser && page !== 'auth') {
            setCurrentPage('auth')
            return
          }
          navigate(page, data)
        }}
        currentUser={currentUser}
        onLogout={handleLogout}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <main className="app-main">
        {!currentUser && (
          <div className="container text-center" style={{ paddingTop: '24px' }}>
            <div className="welcome-gate-banner anim-fadeInUp">
              <div className="welcome-gate-content">
                <div className="welcome-gate-icon" style={{ color: 'var(--clr-primary)' }}>
                  <svg viewBox="0 0 100 100" width="20" height="20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <circle cx="47" cy="46" r="22" stroke="currentColor" strokeWidth="9" strokeOpacity="0.9"/>
                    <line x1="63" y1="62" x2="73" y2="73" stroke="currentColor" strokeWidth="9" strokeLinecap="round" strokeOpacity="0.9"/>
                    <polyline points="37,46 44,54 58,38" fill="none" stroke="#06b6d4" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </div>
                <div className="welcome-gate-text">
                  <strong>Academic Assessment Platform 2026:</strong> Sign in to attempt quizzes, or use one-click demo access to explore the complete system.
                </div>
              </div>
              <div className="welcome-gate-actions">
                <button
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    const demoUser = {
                      id: 'student_demo_01',
                      name: 'Mit Thummar',
                      email: 'student@oqes.com',
                      role: 'user'
                    }
                    localStorage.setItem('oqes_user', JSON.stringify(demoUser))
                    handleLogin(demoUser)
                    navigate('home')
                  }}
                >
                  🚀 Quick Student Demo
                </button>
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    const mainAdmin = {
                      id: 'admin_main_001',
                      name: 'Main Admin',
                      email: 'admin@oqes.com',
                      role: 'admin',
                      isSuperAdmin: true
                    }
                    localStorage.setItem('oqes_user', JSON.stringify(mainAdmin))
                    handleLogin(mainAdmin)
                    navigate('admin')
                  }}
                >
                  👑 Admin Console
                </button>
              </div>
            </div>
          </div>
        )}
        <ErrorBoundary navigate={navigate}>
          <PageComponent
            navigate={navigate}
            goBack={goBack}
            quizResults={quizResults}
            currentUser={currentUser}
            onLogin={handleLogin}
            theme={theme}
            onToggleTheme={toggleTheme}
          />
        </ErrorBoundary>
      </main>

      <footer className="app-footer">
        <div className="container">
          <div className="footer-inner">
            <div className="footer-brand">
              <div className="footer-logo">
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'var(--grad-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 14px var(--clr-primary-glow)', flexShrink: 0 }}>
                  <svg viewBox="0 0 100 100" width="22" height="22" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <circle cx="47" cy="46" r="22" stroke="white" strokeWidth="8" strokeOpacity="0.95"/>
                    <line x1="63" y1="62" x2="73" y2="73" stroke="white" strokeWidth="8" strokeLinecap="round" strokeOpacity="0.95"/>
                    <polyline points="37,46 44,54 58,38" fill="none" stroke="#06b6d4" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </div>
                <span className="logo-text">OQES</span>
                <span className="badge badge-primary" style={{ marginLeft: '6px' }}>2026</span>
              </div>
              <p>Online Quiz & Exam System<br />Next-Generation Academic Assessment Platform</p>
              <div className="footer-theme-toggle-wrap">
                <button
                  className="theme-switch-btn"
                  onClick={toggleTheme}
                  aria-label="Toggle Dark and Light theme"
                >
                  <span className="theme-icon-indicator">{theme === 'dark' ? '☀️' : '🌙'}</span>
                  <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
                </button>
              </div>
            </div>
            
            <div className="footer-links">
              <h4>Platform Navigation</h4>
              <button onClick={() => navigate('home')}>🏠 Home Dashboard</button>
              <button onClick={() => navigate('live')}>📊 Live Telemetry</button>
              <button onClick={() => navigate('quiz')}>✏️ Take Interactive Quiz</button>
              <button onClick={() => navigate('create')}>🤖 AI Quiz Creator</button>
              <button onClick={() => navigate('status')}>👤 Student Panel & Results</button>
            </div>

            <div className="footer-links">
              <h4>System & Security</h4>
              {currentUser?.role === 'admin' && (
                <button onClick={() => navigate('admin')}>👑 Admin Database Console</button>
              )}
              <button onClick={() => navigate('spectate')}>🎥 Spectate Webcams</button>
              <button onClick={() => navigate('alert')}>🔔 Smart Performance Alerts</button>
              {!currentUser ? (
                <button onClick={() => navigate('auth')}>🔑 Student Login / Register</button>
              ) : (
                <button onClick={handleLogout}>🚪 Logout ({currentUser.name})</button>
              )}
            </div>

            <div className="footer-team">
              <h4>Team — Group 1</h4>
              <p className="team-member">Mit Thummar</p>
              <p className="team-member">Kaushal Vaghasiya</p>
              <p className="team-member">Jaksh Sangani</p>
              <div className="team-tags" style={{ marginTop: '10px' }}>
                <span className="badge badge-primary">UDP-501</span>
                <span className="badge badge-cyan" style={{ marginLeft: '6px' }}>2025–26</span>
              </div>
            </div>
          </div>

          <div className="footer-bottom">
            <p>© 2025–26 Online Quiz & Exam System (OQES). B.Sc. IT — Semester V</p>
            <p>Subject: User Defined Project – I (UDP-I) | Build Lab I | Production Ready</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
