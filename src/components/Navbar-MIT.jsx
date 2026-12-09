import { useState } from 'react'

export default function Navbar({ currentPage, navigate, currentUser, onLogout, theme, onToggleTheme }) {
  const [menuOpen, setMenuOpen] = useState(false)

  const navItems = [
    { id: 'home',     label: 'Home',           icon: '🏠' },
    { id: 'quiz',     label: 'Take Quiz',      icon: '✏️' },
    { id: 'create',   label: 'Create Quiz',    icon: '➕' },
    { id: 'status',   label: currentUser?.role === 'admin' ? 'Quiz Hub' : 'My Dashboard', icon: '👤' },
    { id: 'live',     label: 'Live Data',      icon: '📊' },
    { id: 'spectate', label: 'Proctor Cam',    icon: '🎥' },
  ]

  if (currentUser && currentUser.role === 'admin') {
    navItems.splice(1, 0, { id: 'admin', label: 'Admin Console', icon: '👑' })
  }

  return (
    <nav className="navbar" role="navigation" aria-label="Main navigation">
      <div className="navbar-inner">
        {/* Brand */}
        <button
          className="nav-brand"
          onClick={() => { navigate('home'); setMenuOpen(false) }}
          aria-label="Go to home"
        >
          <div className="nav-logo-icon">
            {/* Premium SVG Logo Mark */}
            <svg viewBox="0 0 100 100" width="24" height="24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <circle cx="47" cy="46" r="22" stroke="white" strokeWidth="7" strokeOpacity="0.95"/>
              <line x1="63" y1="62" x2="74" y2="74" stroke="white" strokeWidth="7" strokeLinecap="round" strokeOpacity="0.95"/>
              <polyline points="37,46 44,54 58,38" fill="none" stroke="#06b6d4" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <div className="nav-logo-text">
            <div className="nav-logo-title-row">
              <span className="nav-logo-title">OQES</span>
              <span className="nav-logo-version">2026</span>
            </div>
            <span className="nav-logo-sub">Exam System</span>
          </div>
        </button>

        {/* Desktop Navigation Links */}
        <ul className={`nav-links${menuOpen ? ' open' : ''}`} role="list">
          {navItems.map(item => (
            <li key={item.id}>
              <button
                id={`nav-${item.id}`}
                className={`nav-link${currentPage === item.id ? ' active' : ''}`}
                onClick={() => { navigate(item.id); setMenuOpen(false) }}
                aria-current={currentPage === item.id ? 'page' : undefined}
              >
                <span className="nav-link-icon">{item.icon}</span>
                <span className="nav-link-text">{item.label}</span>
                {currentPage === item.id && <span className="nav-link-dot" />}
              </button>
            </li>
          ))}
        </ul>

        {/* Right Actions & Theme Switcher */}
        <div className="nav-actions">
          {/* Quick Dark/Light Theme Switcher */}
          <button
            className="theme-toggle-btn"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            aria-label="Toggle theme"
          >
            <span className="theme-toggle-icon">
              {theme === 'dark' ? '☀️' : '🌙'}
            </span>
            <span className="theme-toggle-label">
              {theme === 'dark' ? 'Light' : 'Dark'}
            </span>
          </button>

          {currentUser ? (
            <div className="user-nav-profile">
              <button
                id="nav-user-profile-badge"
                className={`user-profile-chip ${currentUser.role === 'admin' ? 'chip-admin' : 'chip-student'}`}
                onClick={() => {
                  if (currentUser.role === 'admin') {
                    navigate('admin')
                  } else {
                    navigate('status')
                  }
                  setMenuOpen(false)
                }}
                title={currentUser.role === 'admin' ? 'Open Administrator Console' : 'Open Student Panel & Results'}
              >
                <span className="chip-avatar-wrap">
                  <span className="chip-avatar">
                    {currentUser.name ? currentUser.name.charAt(0).toUpperCase() : 'U'}
                  </span>
                  <span className="chip-online-dot" />
                </span>
                <span className="chip-info">
                  <span className="chip-role">
                    {currentUser.role === 'admin' ? '👑 Admin' : '🎓 Student'}
                  </span>
                  <span className="chip-name">{currentUser.name}</span>
                </span>
              </button>
              
              <button
                className="btn btn-sm btn-ghost btn-logout"
                onClick={onLogout}
                title="Sign out of your session"
              >
                Logout
              </button>
            </div>
          ) : (
            <button
              id="nav-auth-cta"
              className="btn btn-primary btn-sm btn-auth-cta"
              onClick={() => { navigate('auth'); setMenuOpen(false) }}
            >
              <span className="btn-icon-symbol">🔑</span>
              <span>Sign In</span>
            </button>
          )}

          {/* Mobile Hamburger Button */}
          <button
            className={`hamburger${menuOpen ? ' active' : ''}`}
            onClick={() => setMenuOpen(o => !o)}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </div>
    </nav>
  )
}
