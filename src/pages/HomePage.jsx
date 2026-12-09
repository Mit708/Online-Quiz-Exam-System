import { useState } from 'react'
import {
  generateAiQuizForTopic,
  EDU_LEVELS,
  DIFFICULTY_LEVELS,
  QUESTION_COUNT_OPTIONS
} from '../utils/aiGenerator'
import './HomePage.css'

const FEATURES = [
  {
    icon: '✏️', iconClass: 'icon-primary',
    title: 'Interactive Quizzes',
    desc: 'Take timed multiple-choice quizzes with instant feedback and detailed answer explanations.'
  },
  {
    icon: '📊', iconClass: 'icon-cyan',
    title: 'Stored Performance Analytics',
    desc: 'Review your actual quiz scores, response times, and accuracy stored securely in your dashboard.'
  },
  {
    icon: '🎯', iconClass: 'icon-emerald',
    title: 'Performance Status',
    desc: 'Get a clear Good / Moderate / Poor rating based on your Quiz Performance Index (QPI).'
  },
  {
    icon: '🔔', iconClass: 'icon-amber',
    title: 'Smart Alerts',
    desc: 'Receive instant alerts when your performance drops below your defined threshold.'
  },
  {
    icon: '📈', iconClass: 'icon-violet',
    title: 'Detailed Analytics',
    desc: 'Track progress over time with subject-wise breakdowns and trend visualizations.'
  },
  {
    icon: '🔒', iconClass: 'icon-rose',
    title: 'Secure Authentication',
    desc: 'Secure login system ensuring your quiz data and profile stay private and protected.'
  },
]

const STATS = [
  { value: '500+', label: 'Questions', icon: '❓' },
  { value: '98%',  label: 'Accuracy',  icon: '🎯' },
  { value: '24/7', label: 'Monitoring', icon: '⏱️' },
  { value: '3',    label: 'Modules',   icon: '📚' },
]

const SUBJECTS = [
  { name: 'Data Structures',        qCount: 40, difficulty: 'Medium', color: '#6366f1' },
  { name: 'Database Management',    qCount: 35, difficulty: 'Medium', color: '#8b5cf6' },
  { name: 'Web Technologies',       qCount: 50, difficulty: 'Easy',   color: '#06b6d4' },
  { name: 'Operating Systems',      qCount: 30, difficulty: 'Hard',   color: '#f59e0b' },
  { name: 'Computer Networks',      qCount: 45, difficulty: 'Hard',   color: '#f43f5e' },
  { name: 'Software Engineering',   qCount: 38, difficulty: 'Easy',   color: '#10b981' },
]

export default function HomePage({ navigate, currentUser }) {
  const [topic, setTopic] = useState('Artificial Intelligence')
  const [eduLevel, setEduLevel] = useState('Bachelor’s / Undergraduate')
  const [difficulty, setDifficulty] = useState('Medium')
  const [numQuestions, setNumQuestions] = useState(5)
  const [isGenerating, setIsGenerating] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [startingModule, setStartingModule] = useState(null)

  // Start Subject Module Exam immediately & store all questions in database
  const handleStartModule = async (subjectItem) => {
    setStartingModule(subjectItem.name)
    try {
      // 1. Generate complete curriculum questions for this subject module
      const quizObj = generateAiQuizForTopic({
        topic: subjectItem.name,
        eduLevel: 'Bachelor’s / Undergraduate',
        difficulty: subjectItem.difficulty || 'Medium',
        numQuestions: 10
      })

      quizObj.title = `${subjectItem.name} Module Examination`
      quizObj.subject = subjectItem.name
      quizObj.category = subjectItem.name
      quizObj.instructions = `Answer all 10 multiple-choice questions for ${subjectItem.name}. Select the best answer for each question within the allotted time.`
      quizObj.timeLimit = 600
      quizObj.passingMarks = 50
      quizObj.published = true
      quizObj.isPublic = true
      quizObj.createdBy = currentUser?.id || currentUser?._id || 'academic_board'
      quizObj.createdByName = currentUser?.name ? `${currentUser.name} (Module Exam)` : 'Academic Assessment Board'
      quizObj.createdByRole = currentUser?.role || 'admin'
      quizObj.createdAt = new Date().toISOString()

      // 2. Persist quiz and questions to backend MongoDB database
      try {
        const token = localStorage.getItem('oqes_token')
        const res = await fetch('http://localhost:5000/api/quizzes', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify(quizObj)
        })
        const data = await res.json()
        if (res.ok && data.quiz) {
          quizObj._id = data.quiz._id
        }
      } catch (err) {
        console.warn('Backend database offline fallback:', err.message)
      }

      // 3. Persist to local offline quizzes storage
      const offlineQuizzes = JSON.parse(localStorage.getItem('oqes_offline_quizzes') || '[]')
      const filtered = offlineQuizzes.filter(q => (q._id || q.id) !== quizObj._id)
      filtered.unshift(quizObj)
      localStorage.setItem('oqes_offline_quizzes', JSON.stringify(filtered))

      // 4. Set auto start flags so Quiz begins immediately from Question #1
      localStorage.setItem('oqes_selected_quiz_id', quizObj._id || quizObj.id)
      localStorage.setItem('oqes_auto_start_quiz', JSON.stringify(quizObj))

      // 5. Navigate immediately to Quiz
      navigate('quiz')
    } catch (err) {
      console.error('Error starting module quiz:', err)
      navigate('quiz')
    } finally {
      setStartingModule(null)
    }
  }

  const handleInstantAiQuiz = async (e) => {
    if (e) e.preventDefault()
    if (!topic.trim()) {
      alert('Please enter a quiz topic to generate an AI quiz!')
      return
    }

    setIsGenerating(true)
    setStatusMsg('🤖 Synthesizing AI questions & connecting to Database...')

    const quizObj = generateAiQuizForTopic({
      topic: topic.trim(),
      eduLevel,
      difficulty,
      numQuestions: Number(numQuestions)
    })

    // Immediately persist to backend MongoDB
    try {
      const token = localStorage.getItem('oqes_token')
      const res = await fetch('http://localhost:5000/api/quizzes/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          title: quizObj.title,
          subject: quizObj.subject,
          eduLevel: quizObj.eduLevel,
          difficulty: quizObj.difficulty,
          numQuestions: quizObj.questions.length,
          timeLimit: Number(quizObj.timeLimit),
          questions: quizObj.questions,
          createdByName: currentUser?.name ? `${currentUser.name} (AI)` : '🤖 AI Quiz Assistant'
        })
      })
      const data = await res.json()
      if (res.ok && data.quiz) {
        quizObj._id = data.quiz._id
      }
    } catch (err) {
      console.warn('Backend quiz generation offline fallback:', err.message)
    }

    // Persist properly to local storage without duplicates
    const offlineQuizzes = JSON.parse(localStorage.getItem('oqes_offline_quizzes') || '[]')
    const filtered = offlineQuizzes.filter(q => (q._id || q.id) !== quizObj._id)
    filtered.unshift(quizObj)
    localStorage.setItem('oqes_offline_quizzes', JSON.stringify(filtered))

    // Set auto start flags for immediate exam launch
    localStorage.setItem('oqes_selected_quiz_id', quizObj._id)
    localStorage.setItem('oqes_auto_start_quiz', JSON.stringify(quizObj))

    setStatusMsg(`🚀 Launching "${quizObj.title}"...`)
    setTimeout(() => {
      setIsGenerating(false)
      navigate('quiz')
    }, 150)
  }

  return (
    <div className="home-page">
      {/* ─── Hero Section ─── */}
      <section className="hero-section" aria-label="Hero">
        <div className="container">
          <div className="hero-content">
            <div className="hero-badge anim-fadeInUp">
              <span className="badge badge-primary">🎓 OQES — UDP-501</span>
            </div>

            <h1 className="hero-title anim-fadeInUp delay-1">
              Online Quiz &<br />
              <span className="text-gradient">Exam System</span>
            </h1>

            <p className="hero-subtitle anim-fadeInUp delay-2">
              Challenge yourself, test your knowledge, and grow with every attempt.<br />
              Turn every question into an opportunity to learn and improve.<br />
              Believe in yourself, keep learning, and achieve your goals.
            </p>

            <div className="hero-actions anim-fadeInUp delay-3">
              <button id="hero-create-quiz" className="btn btn-primary btn-lg" onClick={() => navigate('create')}>
                <span>✍️</span> Create Quiz
              </button>
              <button id="hero-start-quiz" className="btn btn-outline btn-lg" onClick={() => navigate('quiz')}>
                <span>🤖</span> Take Quiz (AI & Manual)
              </button>
              <button id="hero-user-panel" className="btn btn-ghost btn-lg" onClick={() => navigate('status')}>
                <span>👤</span> User Panel & Results
              </button>
            </div>

            <div className="hero-tags anim-fadeInUp delay-4">
              <span className="tag">Real-time Quizzes</span>
              <span className="tag">Instant Scoring</span>
              <span className="tag">Performance Analytics</span>
              <span className="tag">Exam Monitoring</span>
            </div>
          </div>

          <div className="hero-visual anim-scaleIn delay-2" aria-hidden="true">
            <div className="hero-card-stack">
              <div className="hcard hcard-main">
                <div className="hcard-header">
                  <span className="hcard-dot hcard-dot-r" />
                  <span className="hcard-dot hcard-dot-y" />
                  <span className="hcard-dot hcard-dot-g" />
                  <span style={{marginLeft:'auto', fontSize:'0.7rem', color:'#64748b'}}>Question 3 of 10</span>
                </div>
                <div className="hcard-body">
                  <p className="hcard-q">Which data structure uses LIFO order?</p>
                  <div className="hcard-opts">
                    {['Queue', 'Stack', 'Tree', 'Heap'].map((o, i) => (
                      <div key={o} className={`hcard-opt${i === 1 ? ' hcard-opt-sel' : ''}`}>
                        <span className="hcard-opt-bullet">{String.fromCharCode(65+i)}</span>
                        {o}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="hcard-footer">
                  <div className="timer-display" style={{fontSize:'1.1rem'}}>02:34</div>
                  <button className="btn btn-primary btn-sm">Next →</button>
                </div>
              </div>

              <div className="hcard hcard-side hcard-side-1">
                <div style={{fontSize:'1.6rem',marginBottom:'4px'}}>🎯</div>
                <div style={{fontWeight:700, fontSize:'1.3rem', color:'#6ee7b7'}}>82%</div>
                <div style={{fontSize:'0.72rem', color:'#64748b'}}>Current Score</div>
              </div>

              <div className="hcard hcard-side hcard-side-2">
                <div style={{fontSize:'1.4rem',marginBottom:'4px'}}>🔥</div>
                <div style={{fontWeight:700, fontSize:'1.2rem', color:'#fcd34d'}}>7 Streak</div>
                <div style={{fontSize:'0.72rem', color:'#64748b'}}>Correct Answers</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Instant AI Quiz Generator Card ─── */}
      <section className="section ai-instant-section" aria-label="AI Instant Quiz Generator" style={{ padding: '0 0 40px 0' }}>
        <div className="container">
          <div className="card home-ai-card anim-scaleIn">
            <div className="ai-card-glow-orb" />

            <div className="ai-card-header">
              <div>
                <div className="ai-badge-row">
                  <span className="badge badge-primary">✨ Smart AI Quiz Engine</span>
                  <span className="badge badge-success">🍃 MongoDB Live Connected</span>
                </div>
                <h2 className="ai-card-title">
                  Instant <span className="text-gradient">AI Quiz Generator</span>
                </h2>
                <p className="text-muted ai-card-subtitle">
                  Generate custom quizzes based on your topic, preparation level, difficulty, and question count. Quizzes are automatically saved to the database and can be taken right away!
                </p>
              </div>

              <button
                className="btn btn-outline btn-sm btn-full-creator"
                onClick={() => navigate('quiz')}
              >
                🤖 Go to Take Quiz
              </button>
            </div>

            <form onSubmit={handleInstantAiQuiz}>
              <div className="ai-form-grid">
                <div className="ai-form-col-span2">
                  <label className="form-label">
                    1. Topic / Subject Name
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Artificial Intelligence, Operating Systems, Machine Learning, Python..."
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    disabled={isGenerating}
                  />
                </div>

                <div>
                  <label className="form-label">
                    2. Education Level
                  </label>
                  <select
                    className="form-select"
                    value={eduLevel}
                    onChange={(e) => setEduLevel(e.target.value)}
                    disabled={isGenerating}
                  >
                    {EDU_LEVELS.map(lvl => (
                      <option key={lvl} value={lvl}>{lvl}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label">
                    3. Difficulty
                  </label>
                  <select
                    className="form-select"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value)}
                    disabled={isGenerating}
                  >
                    {DIFFICULTY_LEVELS.map(diff => (
                      <option key={diff} value={diff}>{diff}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label">
                    4. Question Count
                  </label>
                  <select
                    className="form-select"
                    value={numQuestions}
                    onChange={(e) => setNumQuestions(Number(e.target.value))}
                    disabled={isGenerating}
                  >
                    {QUESTION_COUNT_OPTIONS.map(cnt => (
                      <option key={cnt} value={cnt}>{cnt} Questions ({cnt} mins)</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Quick suggestions */}
              <div className="ai-topics-suggestions">
                <span className="suggestions-intro-label">Popular Topics:</span>
                <div className="suggestions-pill-list">
                  {[
                    'Artificial Intelligence',
                    'Machine Learning',
                    'Data Structures & Algorithms',
                    'Database Management Systems',
                    'Computer Networks',
                    'Operating Systems',
                    'React Web Development',
                    'Cloud Computing'
                  ].map(t => (
                    <button
                      type="button"
                      key={t}
                      className={`badge ${topic === t ? 'badge-primary active-topic-badge' : 'badge-primary'}`}
                      onClick={() => setTopic(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {statusMsg && (
                <div className="alert alert-info" style={{ marginBottom: '16px' }}>
                  {statusMsg}
                </div>
              )}

              <div className="ai-actions-row">
                <button
                  type="submit"
                  className="btn btn-primary btn-lg btn-generate-quiz"
                  disabled={isGenerating}
                >
                  {isGenerating ? '🤖 Synthesizing AI Quiz...' : `🚀 Generate & Start Exam (${numQuestions} Questions)`}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-lg"
                  onClick={() => navigate('quiz')}
                >
                  📚 All Available Quizzes
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* ─── Stats Bar ─── */}
      <section className="stats-bar" aria-label="Key statistics">
        <div className="container">
          <div className="stats-grid">
            {STATS.map((s, i) => (
              <div key={s.label} className={`stat-item anim-fadeInUp delay-${i + 1}`}>
                <span className="stat-emoji">{s.icon}</span>
                <div className="stat-number">{s.value}</div>
                <div className="stat-label">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Features ─── */}
      <section className="section features-section" aria-label="Features">
        <div className="container">
          <div className="text-center anim-fadeInUp">
            <span className="badge badge-primary">Features</span>
            <h2 className="section-title" style={{marginTop:'12px'}}>
              Everything You Need to <span className="text-gradient">Excel</span>
            </h2>
            <p className="section-subtitle">
              Designed to give you the most comprehensive academic monitoring experience.
            </p>
            <div className="divider" />
          </div>

          <div className="grid grid-3 gap-3" style={{marginTop:'48px'}}>
            {FEATURES.map((f, i) => (
              <article
                key={f.title}
                className={`card feature-card anim-fadeInUp delay-${i + 1}`}
              >
                <div className={`icon-box icon-box-lg ${f.iconClass}`} style={{marginBottom:'18px'}}>
                  {f.icon}
                </div>
                <h3 className="feature-title">{f.title}</h3>
                <p className="feature-desc">{f.desc}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Subject Modules ─── */}
      <section className="section section-subjects" aria-label="Subject modules">
        <div className="container">
          <div className="text-center anim-fadeInUp">
            <span className="badge badge-cyan">Question Bank</span>
            <h2 className="section-title" style={{marginTop:'12px'}}>
              Available <span className="text-gradient-cyber">Subject Modules</span>
            </h2>
            <div className="divider" />
          </div>

          <div className="grid grid-3 gap-3" style={{marginTop:'40px'}}>
            {SUBJECTS.map((s, i) => (
              <div
                key={s.name}
                className={`card subject-card anim-fadeInUp delay-${(i % 3) + 1}`}
                style={{'--accent': s.color}}
              >
                <div className="subject-top">
                  <h3 className="subject-name">{s.name}</h3>
                  <span className={`badge ${s.difficulty === 'Easy' ? 'badge-success' : s.difficulty === 'Medium' ? 'badge-warning' : 'badge-danger'}`}>
                    {s.difficulty}
                  </span>
                </div>
                <div className="subject-meta">
                  <span>❓ {s.qCount} Questions</span>
                  <span>⏱️ 30 min</span>
                </div>
                <div className="progress-wrap" style={{marginTop:'14px'}}>
                  <div className="progress-bar" style={{width:`${60 + i * 5}%`, background:`linear-gradient(90deg, ${s.color}, ${s.color}99)`}} />
                </div>
                <div style={{display:'flex', justifyContent:'space-between', fontSize:'0.75rem', color:'#64748b', marginTop:'6px'}}>
                  <span>Coverage</span>
                  <span>{60 + i * 5}%</span>
                </div>
                <button
                  id={`btn-start-module-${i}`}
                  className="btn btn-primary btn-sm"
                  style={{
                    marginTop: '16px',
                    width: '100%',
                    background: startingModule === s.name ? 'var(--clr-primary)' : `linear-gradient(135deg, ${s.color}, ${s.color}dd)`,
                    color: '#ffffff',
                    fontWeight: 700,
                    boxShadow: '0 4px 14px rgba(0,0,0,0.2)'
                  }}
                  onClick={() => handleStartModule(s)}
                  disabled={Boolean(startingModule)}
                >
                  {startingModule === s.name ? '🚀 Launching Exam...' : 'Start Module →'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── CTA ─── */}
      <section className="section cta-section" aria-label="Call to action">
        <div className="container">
          <div className="cta-card anim-scaleIn">
            <div className="cta-glow" aria-hidden="true" />
            <div className="cta-content">
              <h2 className="cta-title">Ready to Test Your Knowledge?</h2>
              <p className="cta-subtitle">
                Join hundreds of B.Sc. IT students using OQES to monitor and improve their academic performance.
              </p>
              <div className="cta-actions">
                <button id="cta-start-quiz" className="btn btn-primary btn-lg" onClick={() => navigate('quiz')}>
                  ✏️ Start Quiz Now
                </button>
                <button id="cta-view-status" className="btn btn-outline btn-lg" onClick={() => navigate('status')}>
                  👤 User Panel & Results
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
