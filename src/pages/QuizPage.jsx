import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import {
  generateAiQuizForTopic,
  EDU_LEVELS,
  DIFFICULTY_LEVELS,
  QUESTION_COUNT_OPTIONS,
  SEED_QUIZZES
} from '../utils/aiGenerator'
import './QuizPage.css'

const TOTAL_TIME = 600 // 10 minutes

function formatTime(secs) {
  const m = Math.floor(secs / 60).toString().padStart(2, '0')
  const s = (secs % 60).toString().padStart(2, '0')
  return `${m}:${s}`
}

function getPendingAutoStartQuiz() {
  try {
    const raw = localStorage.getItem('oqes_auto_start_quiz')
    if (raw) {
      const qz = JSON.parse(raw)
      localStorage.removeItem('oqes_auto_start_quiz')
      return qz
    }
  } catch (e) {
    console.warn('Auto start parse error:', e)
  }
  return null
}

export default function QuizPage({ navigate, currentUser, goBack }) {
  const [initialAutoQuiz] = useState(() => getPendingAutoStartQuiz())

  const [availableQuizzes, setAvailableQuizzes] = useState([])
  const [selectedQuizId, setSelectedQuizId] = useState(() => (initialAutoQuiz ? (initialAutoQuiz._id || initialAutoQuiz.id) : ''))
  const [activeQuizMeta, setActiveQuizMeta] = useState(() => {
    if (initialAutoQuiz) {
      return {
        id: initialAutoQuiz._id || initialAutoQuiz.id,
        title: initialAutoQuiz.title || 'Academic Quiz',
        subject: initialAutoQuiz.subject || 'General Knowledge',
        difficulty: initialAutoQuiz.difficulty || 'Medium',
        eduLevel: initialAutoQuiz.eduLevel || 'Bachelor’s / Undergraduate',
        passingMarks: Number(initialAutoQuiz.passingMarks) || 50,
        instructions: initialAutoQuiz.instructions || ''
      }
    }
    return null
  })
  const [phase, setPhase] = useState(() => (initialAutoQuiz ? 'quiz' : 'setup')) // setup | quiz | review
  const [questions, setQuestions] = useState(() => {
    if (initialAutoQuiz && initialAutoQuiz.questions && initialAutoQuiz.questions.length > 0) {
      return initialAutoQuiz.questions.map(q => ({
        question: q.question,
        options: q.options,
        answer: q.correct !== undefined ? q.correct : (q.answer !== undefined ? q.answer : 0),
        explanation: q.explanation || '',
        subject: initialAutoQuiz.subject || 'General',
        difficulty: initialAutoQuiz.difficulty || 'Medium',
        eduLevel: initialAutoQuiz.eduLevel || 'General'
      }))
    }
    return []
  })
  const [current, setCurrent] = useState(0)
  const [selected, setSelected] = useState({})
  const [flagged, setFlagged] = useState(new Set())
  const [timeLeft, setTimeLeft] = useState(() => {
    if (initialAutoQuiz) {
      return initialAutoQuiz.timeLimit || (initialAutoQuiz.questions ? initialAutoQuiz.questions.length * 60 : TOTAL_TIME)
    }
    return TOTAL_TIME
  })
  const [startTime, setStartTime] = useState(() => (initialAutoQuiz ? Date.now() : null))
  const [showExplanation, setShowExplanation] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  // AI Quiz vs Manual Quiz State
  const [setupTab, setSetupTab] = useState('ai') // 'ai' | 'manual'
  const [aiTopic, setAiTopic] = useState('')
  const [aiEduLevel, setAiEduLevel] = useState('Bachelor’s / Undergraduate')
  const [aiDifficulty, setAiDifficulty] = useState('Medium')
  const [aiNumQuestions, setAiNumQuestions] = useState(5)
  const [generatedAiQuiz, setGeneratedAiQuiz] = useState(null)
  const [isGenerating, setIsGenerating] = useState(false)

  // Search & Filter State for Browse Quizzes
  const [quizSearch, setQuizSearch] = useState('')
  const [difficultyFilter, setDifficultyFilter] = useState('all')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [expandedInstructions, setExpandedInstructions] = useState({})

  // Exam Monitoring & Face Tracking State
  const [warningCount, setWarningCount] = useState(0)
  const [warningAlert, setWarningAlert] = useState(null) // { count, message }
  const [isFaceMoving, setIsFaceMoving] = useState(false)

  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const [cameraError, setCameraError] = useState(false)

  const lastViolationTimeRef = useRef(0)
  const prevFrameDataRef = useRef(null)
  const warningCountRef = useRef(0)

  useEffect(() => {
    warningCountRef.current = warningCount
  }, [warningCount])

  const startQuiz = useCallback((customQuiz) => {
    let targetQuiz = customQuiz || availableQuizzes.find(q => (q._id || q.id) === selectedQuizId) || availableQuizzes[0]
    if (!targetQuiz || !targetQuiz.questions || targetQuiz.questions.length === 0) {
      alert('No questions in this quiz! Please generate or select a quiz first.')
      return
    }

    setActiveQuizMeta({
      id: targetQuiz._id || targetQuiz.id,
      title: targetQuiz.title || 'Academic Quiz',
      subject: targetQuiz.subject || 'General Knowledge',
      difficulty: targetQuiz.difficulty || 'Medium',
      eduLevel: targetQuiz.eduLevel || 'Bachelor’s / Undergraduate',
      passingMarks: Number(targetQuiz.passingMarks) || 50,
      instructions: targetQuiz.instructions || ''
    })

    const qs = targetQuiz.questions.map(q => ({
      question: q.question,
      options: q.options,
      answer: q.correct !== undefined ? q.correct : (q.answer !== undefined ? q.answer : 0),
      explanation: q.explanation || '',
      subject: targetQuiz.subject || 'General',
      difficulty: targetQuiz.difficulty || 'Medium',
      eduLevel: targetQuiz.eduLevel || 'General'
    }))

    setQuestions(qs)
    setCurrent(0)
    setSelected({})
    setFlagged(new Set())
    setTimeLeft(targetQuiz.timeLimit || qs.length * 60)
    setStartTime(Date.now())
    setSubmitted(false)
    setShowExplanation(false)
    setWarningCount(0)
    setWarningAlert(null)
    setPhase('quiz')

    // Persist user exam start to MongoDB
    try {
      const token = localStorage.getItem('oqes_token')
      fetch('http://localhost:5000/api/activity/log', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          action: 'quiz_started',
          category: 'quiz',
          icon: '🚀',
          title: 'Candidate Started Quiz',
          description: `${currentUser?.name || 'Candidate'} started exam "${targetQuiz.title || 'Academic Quiz'}" (${targetQuiz.subject || 'General'})`,
          metadata: {
            quizId: targetQuiz._id || targetQuiz.id,
            subject: targetQuiz.subject,
            difficulty: targetQuiz.difficulty
          }
        })
      }).catch(() => { })
    } catch { }
  }, [availableQuizzes, selectedQuizId, currentUser])

  // Fetch Published Quizzes from Server & Local Offline Storage
  useEffect(() => {
    async function fetchQuizzes() {
      let serverQuizzes = []
      try {
        const res = await fetch('http://localhost:5000/api/quizzes')
        const data = await res.json()
        if (res.ok && data.quizzes) {
          serverQuizzes = data.quizzes
        }
      } catch (err) {
        console.warn('Could not fetch server quizzes, relying on local offline quizzes:', err.message)
      }

      let offlineQuizzes = JSON.parse(localStorage.getItem('oqes_offline_quizzes') || '[]')
      if (offlineQuizzes.length === 0) {
        offlineQuizzes = [...SEED_QUIZZES]
      } else {
        SEED_QUIZZES.forEach(sq => {
          if (!offlineQuizzes.some(q => (q._id || q.id) === sq._id)) {
            offlineQuizzes.push(sq)
          }
        })
      }
      localStorage.setItem('oqes_offline_quizzes', JSON.stringify(offlineQuizzes))

      const combined = [...serverQuizzes, ...offlineQuizzes]
      const unique = combined.filter((q, index, self) => index === self.findIndex(t => (t._id || t.id) === (q._id || q.id)))

      setAvailableQuizzes(unique)

      // Check if auto start quiz is set from Create Quiz page
      const autoStartRaw = localStorage.getItem('oqes_auto_start_quiz')
      if (autoStartRaw) {
        try {
          const autoQuiz = JSON.parse(autoStartRaw)
          localStorage.removeItem('oqes_auto_start_quiz')
          setSelectedQuizId(autoQuiz._id || autoQuiz.id)
          startQuiz(autoQuiz)
          return
        } catch (e) {
          console.warn('Auto start parse error:', e)
        }
      }

      const activeId = localStorage.getItem('oqes_selected_quiz_id')
      if (activeId && unique.some(q => (q._id || q.id) === activeId)) {
        setSelectedQuizId(activeId)
      } else if (unique.length > 0) {
        setSelectedQuizId(unique[0]._id || unique[0].id)
      }
    }
    fetchQuizzes()
  }, [startQuiz])

  // Reactive auto-start listener in case QuizPage is already mounted
  useEffect(() => {
    const raw = localStorage.getItem('oqes_auto_start_quiz')
    if (raw) {
      try {
        const autoQuiz = JSON.parse(raw)
        localStorage.removeItem('oqes_auto_start_quiz')
        setSelectedQuizId(autoQuiz._id || autoQuiz.id)
        startQuiz(autoQuiz)
      } catch (e) {
        console.warn('Auto start trigger error:', e)
      }
    }
  }, [startQuiz])

  // AI Quiz Generator Handler with MongoDB sync
  const handleGenerateAiQuizOffline = async (e) => {
    if (e) e.preventDefault()
    if (!aiTopic.trim()) {
      alert('Please enter a topic to generate an AI quiz!')
      return
    }

    setIsGenerating(true)

    const quizObj = generateAiQuizForTopic({
      topic: aiTopic.trim(),
      eduLevel: aiEduLevel,
      difficulty: aiDifficulty,
      numQuestions: Number(aiNumQuestions)
    })

    // Save to MongoDB database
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
          createdByName: currentUser?.name ? `🤖 AI (${currentUser.name})` : '🤖 AI Quiz Assistant'
        })
      })
      const data = await res.json()
      if (res.ok && data.quiz) {
        quizObj._id = data.quiz._id
      }
    } catch (err) {
      console.warn('Backend quiz generation offline fallback:', err.message)
    }

    // Persist properly to local storage
    const offlineQuizzes = JSON.parse(localStorage.getItem('oqes_offline_quizzes') || '[]')
    const filtered = offlineQuizzes.filter(q => (q._id || q.id) !== quizObj._id)
    filtered.unshift(quizObj)
    localStorage.setItem('oqes_offline_quizzes', JSON.stringify(filtered))

    setAvailableQuizzes(prev => [quizObj, ...prev.filter(q => (q._id || q.id) !== quizObj._id)])
    setSelectedQuizId(quizObj._id)
    setGeneratedAiQuiz(quizObj)
    setIsGenerating(false)
  }

  const handleSelect = (optIdx) => {
    if (submitted) return
    setSelected(prev => ({ ...prev, [current]: optIdx }))
  }

  const goNext = () => {
    setShowExplanation(false)
    if (current < questions.length - 1) setCurrent(c => c + 1)
  }

  const goPrev = () => {
    setShowExplanation(false)
    if (current > 0) setCurrent(c => c - 1)
  }

  const toggleFlag = () => {
    setFlagged(prev => {
      const next = new Set(prev)
      if (next.has(current)) {
        next.delete(current)
      } else {
        next.add(current)
      }
      return next
    })
  }

  const handleSubmit = useCallback(async () => {
    if (submitted) return
    setSubmitted(true)

    const correct = questions.reduce((acc, q, i) => acc + (selected[i] === q.answer ? 1 : 0), 0)
    const total = questions.length
    const score = Math.round((correct / total) * 100)
    const totalTime = Math.round((Date.now() - startTime) / 1000)
    const avgTime = (totalTime / total).toFixed(1)
    const wrong = total - correct
    const skipped = total - Object.keys(selected).length
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0
    const passingMarks = activeQuizMeta?.passingMarks || 50
    const isPassed = score >= passingMarks
    const grade = score >= 90 ? 'A+' : score >= 75 ? 'A' : score >= 60 ? 'B' : score >= 50 ? 'C' : 'F'
    const status = score >= 75 ? 'Good' : score >= 50 ? 'Moderate' : 'Poor'

    const quizSubject = activeQuizMeta?.subject || questions[0]?.subject || 'General Knowledge'
    const quizTitle = activeQuizMeta?.title || `${quizSubject} Exam`
    const quizId = activeQuizMeta?.id || selectedQuizId || 'quiz_' + Date.now()

    const nowIso = new Date().toISOString()
    const todayDate = nowIso.split('T')[0]

    // Complete quiz result document
    const resultDoc = {
      _id: 'res_' + Date.now(),
      id: 'res_' + Date.now(),
      quizId,
      quizTitle,
      subject: quizSubject,
      difficulty: activeQuizMeta?.difficulty || questions[0]?.difficulty || 'Medium',
      eduLevel: activeQuizMeta?.eduLevel || questions[0]?.eduLevel || 'Bachelor’s / Undergraduate',
      score,
      correct,
      total,
      wrong,
      skipped,
      accuracy,
      totalTime,
      avgTime,
      grade,
      status,
      passed: isPassed,
      passingMarks,
      certificateId: 'OQES-CERT-' + Math.random().toString(36).substring(2, 10).toUpperCase(),
      certificateIssued: true,
      violations: warningCount,
      selectedAnswers: selected,
      selected: selected,
      questions,
      instructions: activeQuizMeta?.instructions || '',
      userId: currentUser?.id || currentUser?._id || 'guest',
      userName: currentUser?.name || 'Student',
      userEmail: currentUser?.email || '',
      date: todayDate,
      createdAt: nowIso,
      timestamp: nowIso
    }

    // Save full result as the latest completed result for immediate display
    try {
      localStorage.setItem('oqes_last_result', JSON.stringify(resultDoc))
    } catch (e) {
      console.warn('Could not store last result:', e)
    }

    // Save full quiz attempt history in localStorage
    try {
      const existing = JSON.parse(localStorage.getItem('oqes_quiz_history') || '[]')
      // Prepend so latest appears first
      existing.unshift(resultDoc)
      localStorage.setItem('oqes_quiz_history', JSON.stringify(existing))

      // Also persist to user-specific storage if logged in
      const uId = currentUser?.id || currentUser?._id
      if (uId) {
        const userSpecific = JSON.parse(localStorage.getItem(`oqes_user_results_${uId}`) || '[]')
        userSpecific.unshift(resultDoc)
        localStorage.setItem(`oqes_user_results_${uId}`, JSON.stringify(userSpecific))
      }
    } catch (e) {
      console.warn('History save error:', e)
    }

    // Save quiz result to MongoDB database with server-side scoring & automatic result email
    let savedToDb = false
    let finalResult = { ...resultDoc }
    try {
      const token = localStorage.getItem('oqes_token')
      const attemptId = 'att_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7)
      const res = await fetch('http://localhost:5000/api/results/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          quizId,
          quizTitle,
          subject: quizSubject,
          selectedAnswers: selected,
          totalTime,
          violations: warningCount,
          questions,
          userId: currentUser?.id || currentUser?._id || 'guest',
          userName: currentUser?.name || 'Student',
          userEmail: currentUser?.email || '',
          attemptId,
          passingMarks
        })
      })
      if (res.ok) {
        savedToDb = true
        const data = await res.json()
        if (data.result) {
          finalResult = { ...resultDoc, ...data.result, savedToDb: true }
          try {
            localStorage.setItem('oqes_last_result', JSON.stringify(finalResult))
          } catch { /* ignore */ }
        }
      }
    } catch (err) {
      console.warn('Could not save result to MongoDB server:', err.message)
    }

    setTimeout(() => {
      navigate('results', { ...finalResult, savedToDb })
    }, 400)
  }, [submitted, questions, selected, startTime, navigate, activeQuizMeta, selectedQuizId, warningCount, currentUser])

  // Trigger violation warning handler (max 3 warnings, auto-submit on 3rd)
  const triggerViolationWarning = useCallback((customReason) => {
    if (submitted || phase !== 'quiz') return

    const now = Date.now()
    if (now - lastViolationTimeRef.current < 3500) return // 3.5s cooldown
    lastViolationTimeRef.current = now

    setWarningCount(prev => {
      const nextCount = prev + 1
      let msg = ''
      if (nextCount === 1) {
        msg = customReason || '⚠️ Warning 1/3: Face movement / turning away detected! Please stay centered in front of the camera.'
      } else if (nextCount === 2) {
        msg = customReason || '⚠️ Warning 2/3: Unusual movement or face missing detected! 1 final warning remaining before auto-submission.'
      } else if (nextCount >= 3) {
        msg = '🚨 Warning 3/3 EXCEEDED: Maximum exam monitoring violations reached! Submitting your exam automatically.'
        setTimeout(() => {
          handleSubmit()
        }, 800)
      }

      setWarningAlert({ count: nextCount, message: msg })
      return nextCount
    })
  }, [submitted, phase, handleSubmit])

  // Camera & Proctoring Face Tracking & Device Monitor Loop
  useEffect(() => {
    if (phase !== 'quiz') return

    let stream = null
    let frameTimer = null

    async function initCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 }, audio: false })
        if (videoRef.current) {
          videoRef.current.srcObject = stream
        }

        // Detect if user turns off camera or track ends
        const videoTrack = stream.getVideoTracks()[0]
        if (videoTrack) {
          videoTrack.onended = () => {
            triggerViolationWarning('⚠️ Warning: Camera feed turned off or disconnected!')
          }
          videoTrack.onmute = () => {
            triggerViolationWarning('⚠️ Warning: Camera video stream muted or hardware switch turned off!')
          }
        }

        // Periodically capture frame and run face movement & camera active status analysis
        frameTimer = setInterval(() => {
          if (phase !== 'quiz' || submitted) return

          // Check if camera track was disabled or stopped
          const tracks = stream ? stream.getVideoTracks() : []
          const activeTrack = tracks[0]
          if (!activeTrack || !activeTrack.enabled || activeTrack.readyState === 'ended') {
            triggerViolationWarning('⚠️ Warning: Camera feed is turned off or disabled!')
            return
          }

          if (videoRef.current && canvasRef.current) {
            const video = videoRef.current
            if (video.paused || video.ended || (video.videoWidth === 0 && video.videoHeight === 0)) {
              triggerViolationWarning('⚠️ Warning: Camera feed stopped playing or camera is turned off!')
              return
            }

            const canvas = canvasRef.current
            canvas.width = 160
            canvas.height = 120
            const ctx = canvas.getContext('2d')
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
            const frameData = ctx.getImageData(0, 0, canvas.width, canvas.height)

            // Analyze pixel variance for motion / face leaving view
            const pixels = frameData.data
            const prevPixels = prevFrameDataRef.current ? prevFrameDataRef.current.data : null
            let totalLuminance = 0
            let diffCount = 0

            for (let i = 0; i < pixels.length; i += 8) {
              const r = pixels[i]
              const g = pixels[i + 1]
              const b = pixels[i + 2]
              const lum = 0.299 * r + 0.587 * g + 0.114 * b
              totalLuminance += lum

              if (prevPixels) {
                const prevLum = 0.299 * prevPixels[i] + 0.587 * prevPixels[i + 1] + 0.114 * prevPixels[i + 2]
                if (Math.abs(lum - prevLum) > 35) {
                  diffCount++
                }
              }
            }

            const totalSamples = pixels.length / 8
            const avgLum = totalLuminance / totalSamples
            const motionRatio = diffCount / totalSamples
            prevFrameDataRef.current = frameData

            const isMovingOrMissing = avgLum < 12 || motionRatio > 0.25
            setIsFaceMoving(isMovingOrMissing)

            if (isMovingOrMissing) {
              triggerViolationWarning('⚠️ Warning: Excessive face movement or turning away detected!')
            }

            // Send snapshot to server
            const token = localStorage.getItem('oqes_token')
            fetch('http://localhost:5000/api/proctor/stream', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {})
              },
              body: JSON.stringify({
                quizId: selectedQuizId || 'quiz_default_1',
                userId: currentUser?.id || currentUser?._id || 'candidate_active',
                userName: currentUser?.name || 'Student Candidate',
                frame: canvas.toDataURL('image/jpeg', 0.5),
                status: isMovingOrMissing ? `⚠️ Violation Warning (${warningCountRef.current + 1}/3)` : 'Active Proctoring'
              })
            }).catch(() => { })
          }
        }, 1000)
      } catch (err) {
        console.warn('Webcam permission or device error:', err.message)
        setCameraError(true)
        triggerViolationWarning('⚠️ Warning: Camera access turned off or permission denied!')
      }
    }

    initCamera()

    return () => {
      if (frameTimer) clearInterval(frameTimer)
      if (stream) {
        stream.getTracks().forEach(track => track.stop())
      }
      const token = localStorage.getItem('oqes_token')
      fetch('http://localhost:5000/api/proctor/stop', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          quizId: selectedQuizId || 'quiz_default_1',
          userId: currentUser?.id || currentUser?._id || 'candidate_active'
        })
      }).catch(() => { })
    }
  }, [phase, selectedQuizId, submitted, triggerViolationWarning, currentUser])

  // Screen Minimization & Tab Switch Monitor
  useEffect(() => {
    if (phase !== 'quiz' || submitted) return

    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerViolationWarning('⚠️ Warning: Screen minimized or tab switched during exam! Screen monitoring violation logged.')
      }
    }

    const handleWindowBlur = () => {
      triggerViolationWarning('⚠️ Warning: Screen focus lost or window minimized! Please remain focused on the exam screen.')
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('blur', handleWindowBlur)

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('blur', handleWindowBlur)
    }
  }, [phase, submitted, triggerViolationWarning])

  // Timer
  useEffect(() => {
    if (phase !== 'quiz' || submitted) return
    const t = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) { clearInterval(t); handleSubmit(); return 0 }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(t)
  }, [phase, submitted, handleSubmit])

  const q = questions[current]
  const answered = Object.keys(selected).length
  const timerDanger = timeLeft < 60

  const uniqueSubjects = useMemo(() => {
    const subs = new Set()
    availableQuizzes.forEach(qz => {
      if (qz.subject) subs.add(qz.subject)
      if (qz.category) subs.add(qz.category)
    })
    return Array.from(subs)
  }, [availableQuizzes])

  const filteredQuizzes = useMemo(() => {
    return availableQuizzes.filter(qz => {
      if (quizSearch.trim()) {
        const s = quizSearch.toLowerCase()
        const matchTitle = qz.title?.toLowerCase().includes(s)
        const matchSubject = qz.subject?.toLowerCase().includes(s)
        const matchCategory = qz.category?.toLowerCase().includes(s)
        if (!matchTitle && !matchSubject && !matchCategory) return false
      }
      if (difficultyFilter !== 'all' && qz.difficulty !== difficultyFilter) {
        return false
      }
      if (subjectFilter !== 'all' && qz.subject !== subjectFilter && qz.category !== subjectFilter) {
        return false
      }
      return true
    })
  }, [availableQuizzes, quizSearch, difficultyFilter, subjectFilter])

  if (phase === 'setup') {
    return (
      <div className="quiz-page">
        <div className="container quiz-setup-container" style={{ display: 'block', maxWidth: '1040px', margin: '0 auto' }}>
          <div className="quiz-setup-card anim-scaleIn" style={{ maxWidth: '1000px', width: '100%' }}>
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
            <div className="setup-header-row" style={{ marginBottom: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span className="setup-icon" style={{ fontSize: '2.4rem', marginBottom: 0 }}>📝</span>
                <div>
                  <h1 className="section-title" style={{ margin: 0 }}>Take Quiz & Examinations</h1>
                  <p className="text-muted" style={{ marginTop: '4px', fontSize: '0.95rem' }}>
                    Choose your exam mode below: Generate an instant dynamic <strong>AI Quiz</strong> or select from curated <strong>Manual Quizzes</strong>.
                  </p>
                </div>
              </div>
            </div>

            {/* Two Primary Options: AI Quiz & Manual Quiz */}
            <div className="take-quiz-mode-selector">
              <button
                type="button"
                id="option-ai-quiz-btn"
                className={`take-quiz-option-btn ${setupTab === 'ai' ? 'active' : ''}`}
                onClick={() => setSetupTab('ai')}
              >
                <span className="take-quiz-option-icon">🤖</span>
                <div className="take-quiz-option-text">
                  <span className="take-quiz-option-title">AI Quiz</span>
                  <span className="take-quiz-option-desc">Auto-generate dynamic questions on any topic, difficulty & level</span>
                </div>
              </button>

              <button
                type="button"
                id="option-manual-quiz-btn"
                className={`take-quiz-option-btn ${setupTab === 'manual' ? 'active' : ''}`}
                onClick={() => setSetupTab('manual')}
              >
                <span className="take-quiz-option-icon">📝</span>
                <div className="take-quiz-option-text">
                  <span className="take-quiz-option-title">Manual Quiz ({availableQuizzes.length})</span>
                  <span className="take-quiz-option-desc">Take curated exams crafted by instructors and administrators</span>
                </div>
              </button>
            </div>

            {setupTab === 'manual' ? (
              <div className="all-quizzes-section">
                {/* Search & Filter Bar */}
                <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <div style={{ flex: '1 1 240px', position: 'relative' }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="🔍 Search quizzes by title, subject..."
                      value={quizSearch}
                      onChange={e => setQuizSearch(e.target.value)}
                      style={{ paddingLeft: '14px', height: '42px', fontSize: '0.9rem' }}
                    />
                  </div>

                  {uniqueSubjects.length > 0 && (
                    <select
                      className="form-select"
                      value={subjectFilter}
                      onChange={e => setSubjectFilter(e.target.value)}
                      style={{ width: 'auto', minWidth: '150px', height: '42px', fontSize: '0.85rem' }}
                    >
                      <option value="all">All Subjects ({uniqueSubjects.length})</option>
                      {uniqueSubjects.map(s => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  )}

                  <div style={{ display: 'flex', gap: '6px', background: 'rgba(255,255,255,0.03)', padding: '4px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                    {['all', 'Easy', 'Medium', 'Hard'].map(d => (
                      <button
                        key={d}
                        type="button"
                        className={`btn btn-sm ${difficultyFilter === d ? 'btn-primary' : 'btn-ghost'}`}
                        onClick={() => setDifficultyFilter(d)}
                        style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                      >
                        {d === 'all' ? 'All' : d}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="take-quiz-grid">
                  {filteredQuizzes.length > 0 ? (
                    filteredQuizzes.map((qz) => {
                      const qzId = qz._id || qz.id
                      const isAiGenerated = qz.createdByName?.includes('AI') || qz.title?.includes('AI')
                      const isSystemAdmin = qz.createdByName?.includes('Admin') || qz.createdByRole === 'admin'
                      const isExpanded = expandedInstructions[qzId]
                      return (
                        <div key={qzId} className="take-quiz-card anim-fadeInUp">
                          <div>
                            <div className="take-quiz-card-header">
                              <span className={`badge ${isSystemAdmin ? 'badge-primary' : isAiGenerated ? 'badge-cyan' : 'badge-success'}`}>
                                {isSystemAdmin ? '👑 Admin' : isAiGenerated ? '🤖 AI Generator' : `👤 ${qz.createdByName || 'User'}`}
                              </span>
                              <span className={`badge ${qz.difficulty === 'Easy' ? 'badge-success' : qz.difficulty === 'Hard' ? 'badge-danger' : 'badge-warning'}`}>
                                {qz.difficulty || 'Medium'}
                              </span>
                            </div>

                            <h3 className="take-quiz-title">{qz.title}</h3>

                            <div className="take-quiz-meta">
                              <div>📖 Subject: <strong>{qz.subject || 'General Knowledge'}</strong></div>
                              {qz.eduLevel && <div>🎓 Level: <strong>{qz.eduLevel}</strong></div>}
                              <div>❓ Questions: <strong>{qz.questions ? qz.questions.length : 0} Questions</strong></div>
                              <div>⏱️ Duration: <strong>{qz.timeLimit ? Math.round(qz.timeLimit / 60) : 5} Mins</strong></div>
                              <div>🎯 Passing Score: <strong style={{ color: '#10b981' }}>{qz.passingMarks || 50}%</strong></div>
                            </div>

                            {qz.instructions && (
                              <div style={{ marginTop: '10px' }}>
                                <button
                                  type="button"
                                  onClick={() => setExpandedInstructions(prev => ({ ...prev, [qzId]: !prev[qzId] }))}
                                  style={{ background: 'none', border: 'none', color: '#818cf8', fontSize: '0.8rem', cursor: 'pointer', padding: 0 }}
                                >
                                  {isExpanded ? '▲ Hide Instructions' : 'ℹ️ View Instructions & Guidelines'}
                                </button>
                                {isExpanded && (
                                  <div style={{ marginTop: '6px', padding: '8px 10px', background: 'rgba(99, 102, 241, 0.08)', borderRadius: '6px', fontSize: '0.8rem', color: '#cbd5e1', border: '1px solid rgba(99, 102, 241, 0.2)' }}>
                                    {qz.instructions}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="take-quiz-footer">
                            <button
                              className="btn btn-primary"
                              style={{ width: '100%', background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}
                              onClick={() => startQuiz(qz)}
                            >
                              🚀 Start Exam
                            </button>
                          </div>
                        </div>
                      )
                    })
                  ) : (
                    <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '48px 24px', background: 'rgba(255,255,255,0.02)', borderRadius: '16px', border: '1px dashed var(--clr-border)' }}>
                      <div style={{ fontSize: '2.4rem', marginBottom: '10px' }}>📝</div>
                      <h3 style={{ fontSize: '1.15rem', color: 'var(--clr-text-primary)', marginBottom: '8px' }}>No Manual Quizzes Found</h3>
                      <p className="text-muted" style={{ maxWidth: '420px', margin: '0 auto 16px', fontSize: '0.9rem' }}>
                        {availableQuizzes.length === 0
                          ? 'No manual quizzes are published in the catalog yet. Try our instant AI Quiz instead!'
                          : 'No quizzes match your current search and filter criteria.'}
                      </p>
                      <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                        {availableQuizzes.length > 0 && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => { setQuizSearch(''); setDifficultyFilter('all'); setSubjectFilter('all') }}
                          >
                            Reset Filters
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => setSetupTab('ai')}
                          style={{ background: 'linear-gradient(135deg, #8b5cf6, #06b6d4)' }}
                        >
                          🤖 Switch to AI Quiz
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="ai-setup-wrap">
                {!generatedAiQuiz ? (
                  <form onSubmit={handleGenerateAiQuizOffline} className="setup-form">
                    <div className="form-group">
                      <label className="form-label" htmlFor="ai-topic-input">
                        1. Enter Quiz Topic / Subject Name
                      </label>
                      <input
                        id="ai-topic-input"
                        type="text"
                        className="form-input"
                        placeholder="e.g. Artificial Intelligence, Python, Cyber Security, Operating Systems..."
                        value={aiTopic}
                        onChange={e => setAiTopic(e.target.value)}
                        required
                        disabled={isGenerating}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">2. Preparation / Education Level</label>
                      <select
                        className="form-select"
                        value={aiEduLevel}
                        onChange={e => setAiEduLevel(e.target.value)}
                      >
                        {EDU_LEVELS.map(lvl => (
                          <option key={lvl} value={lvl}>{lvl}</option>
                        ))}
                      </select>
                    </div>

                    <div className="form-group">
                      <label className="form-label">3. Difficulty Level</label>
                      <select
                        className="form-select"
                        value={aiDifficulty}
                        onChange={e => setAiDifficulty(e.target.value)}
                      >
                        {DIFFICULTY_LEVELS.map(diff => (
                          <option key={diff} value={diff}>{diff}</option>
                        ))}
                      </select>
                    </div>

                    <div className="form-group">
                      <label className="form-label">4. Number of Questions</label>
                      <select
                        className="form-select"
                        value={aiNumQuestions}
                        onChange={e => setAiNumQuestions(e.target.value)}
                      >
                        {QUESTION_COUNT_OPTIONS.map(count => (
                          <option key={count} value={count}>{count} Questions ({count} mins)</option>
                        ))}
                      </select>
                    </div>

                    <div className="form-group">
                      <label className="form-label" style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Quick Suggestions:</label>
                      <div className="topic-chips" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {['Artificial Intelligence', 'Cyber Security', 'Operating Systems', 'Cloud Computing', 'React Web Development', 'Python Programming', 'Database Systems', 'Data Structures & Algorithms'].map(t => (
                          <button
                            type="button"
                            key={t}
                            className="badge badge-cyan"
                            style={{ cursor: 'pointer', padding: '6px 12px', border: '1px solid rgba(6, 182, 212, 0.3)' }}
                            onClick={() => setAiTopic(t)}
                          >
                            + {t}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="btn btn-primary btn-lg"
                      style={{ width: '100%', background: 'linear-gradient(135deg, #8b5cf6, #06b6d4)' }}
                      disabled={isGenerating}
                    >
                      {isGenerating ? '🤖 AI Generating Questions...' : `✨ Generate AI Quiz (${aiNumQuestions} Questions)`}
                    </button>
                  </form>
                ) : (
                  <div className="ai-quiz-preview-card">
                    <div className="preview-header" style={{ padding: '16px', background: 'rgba(139, 92, 246, 0.12)', border: '1px solid rgba(139, 92, 246, 0.3)', borderRadius: '14px', marginBottom: '20px' }}>
                      <span className="badge badge-primary">✨ AI Quiz Generated & Ready</span>
                      <h3 style={{ marginTop: '8px', fontSize: '1.2rem', color: 'var(--clr-text-primary)' }}>{generatedAiQuiz.title}</h3>
                      <div style={{ display: 'flex', gap: '12px', fontSize: '0.82rem', color: '#94a3b8', marginTop: '6px', flexWrap: 'wrap' }}>
                        <span>📖 Subject: <strong>{generatedAiQuiz.subject}</strong></span>
                        <span>🎓 Level: <strong>{generatedAiQuiz.eduLevel}</strong></span>
                        <span>📊 Difficulty: <strong>{generatedAiQuiz.difficulty}</strong></span>
                        <span>❓ <strong>{generatedAiQuiz.questions.length} Questions</strong></span>
                        <span>⏱️ <strong>{Math.round(generatedAiQuiz.timeLimit / 60)} Mins</strong></span>
                      </div>
                    </div>

                    <h4 style={{ fontSize: '0.92rem', marginBottom: '12px', color: '#cbd5e1' }}>📋 Generated Questions & Answer Review:</h4>
                    <div className="generated-questions-list" style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '300px', overflowY: 'auto', paddingRight: '6px', marginBottom: '24px' }}>
                      {generatedAiQuiz.questions.map((q, idx) => (
                        <div key={idx} className="card" style={{ padding: '14px', background: '#0f1030', border: '1px solid rgba(99, 102, 241, 0.15)' }}>
                          <div style={{ fontWeight: '600', fontSize: '0.9rem', color: '#f1f5f9', marginBottom: '8px' }}>
                            {idx + 1}. {q.question}
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', fontSize: '0.8rem', marginBottom: '8px' }}>
                            {q.options.map((opt, oIdx) => (
                              <div
                                key={oIdx}
                                style={{
                                  padding: '6px 10px',
                                  borderRadius: '6px',
                                  background: oIdx === q.correct ? 'rgba(16, 185, 129, 0.15)' : 'rgba(255, 255, 255, 0.03)',
                                  border: oIdx === q.correct ? '1px solid rgba(16, 185, 129, 0.4)' : '1px solid rgba(255, 255, 255, 0.05)',
                                  color: oIdx === q.correct ? '#6ee7b7' : '#94a3b8'
                                }}
                              >
                                {String.fromCharCode(65 + oIdx)}. {opt} {oIdx === q.correct && '✓'}
                              </div>
                            ))}
                          </div>
                          {q.explanation && (
                            <div style={{ fontSize: '0.78rem', color: '#a5b4fc', background: 'rgba(99, 102, 241, 0.08)', padding: '6px 10px', borderRadius: '6px' }}>
                              💡 <strong>Explanation:</strong> {q.explanation}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <div style={{ display: 'flex', gap: '12px' }}>
                      <button
                        className="btn btn-outline"
                        style={{ flex: 1 }}
                        onClick={() => setGeneratedAiQuiz(null)}
                      >
                        🔄 New Topic
                      </button>
                      <button
                        className="btn btn-primary btn-lg"
                        style={{ flex: 2, background: 'linear-gradient(135deg, #10b981, #06b6d4)' }}
                        onClick={() => startQuiz(generatedAiQuiz)}
                      >
                        🚀 Start AI Quiz Now
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="quiz-page">
      <div className="container quiz-container">
        {/* Red Warning Alert Banner */}
        {warningAlert && (
          <div className="alert alert-danger warning-banner anim-fadeInUp" style={{ marginBottom: '20px', border: '2px solid #ef4444', background: 'rgba(239, 68, 68, 0.25)', boxShadow: '0 0 30px rgba(239, 68, 68, 0.4)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '0.95rem', fontWeight: '700' }}>
                🔴 RED WARNING INDICATOR (Warning {warningAlert.count}/3): {warningAlert.message}
              </div>
              {warningAlert.count < 3 && (
                <button className="btn btn-sm btn-ghost" onClick={() => setWarningAlert(null)} style={{ color: '#ffffff' }}>
                  Dismiss ✕
                </button>
              )}
            </div>
          </div>
        )}

        {/* Quiz Header */}
        <div className="quiz-header anim-fadeInUp">
          <div className="quiz-progress-info">
            <span className="badge badge-primary">{q?.subject}</span>
            <span className={`badge ${q?.difficulty === 'Easy' ? 'badge-success' : q?.difficulty === 'Medium' ? 'badge-warning' : 'badge-danger'}`}>
              {q?.difficulty || 'Medium'}
            </span>
            {q?.eduLevel && <span className="badge badge-cyan">{q.eduLevel}</span>}
            <span className="text-muted text-sm">{answered}/{questions.length} answered</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                if (window.confirm('Are you sure you want to exit the exam? Your current progress will be lost.')) {
                  setPhase('setup')
                }
              }}
              style={{ color: '#94a3b8', fontSize: '0.85rem' }}
            >
              ✕ Exit Exam
            </button>
            <div className={`timer-display ${timerDanger ? 'danger' : ''}`} aria-live="polite">
              ⏱ {formatTime(timeLeft)}
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="progress-wrap" style={{ marginBottom: '28px', height: '6px' }}>
          <div
            className="progress-bar"
            style={{ width: `${((current + 1) / questions.length) * 100}%` }}
          />
        </div>

        <div className="quiz-body">
          {/* Question Panel */}
          <div className="quiz-main-panel">
            {/* Question Card */}
            <div className="card quiz-question-card anim-fadeInUp">
              <div className="question-number">Question {current + 1} of {questions.length}</div>
              <h2 className="question-text">{q?.question}</h2>

              {/* Options */}
              <div className="options-list">
                {q?.options.map((opt, i) => {
                  const isSelected = selected[current] === i
                  const isCorrect = submitted && i === q.answer
                  const isWrong = submitted && isSelected && i !== q.answer
                  return (
                    <button
                      key={i}
                      id={`option-${i}-btn`}
                      className={`option-btn ${isSelected ? 'option-sel' : ''} ${isCorrect ? 'option-correct' : ''} ${isWrong ? 'option-wrong' : ''}`}
                      onClick={() => handleSelect(i)}
                      disabled={submitted}
                    >
                      <span className="option-bullet">{String.fromCharCode(65 + i)}</span>
                      <span>{opt}</span>
                      {isCorrect && <span className="option-check">✓</span>}
                      {isWrong && <span className="option-check">✕</span>}
                    </button>
                  )
                })}
              </div>

              {/* Explanation */}
              {submitted && showExplanation && (
                <div className="explanation-box anim-fadeInUp">
                  <div className="explanation-title">💡 Explanation</div>
                  <div className="explanation-text">{q?.explanation}</div>
                </div>
              )}

              {submitted && (
                <button
                  className="btn btn-ghost btn-sm"
                  style={{ marginTop: '12px' }}
                  onClick={() => setShowExplanation(v => !v)}
                >
                  {showExplanation ? '▲ Hide' : '💡 Show'} Explanation
                </button>
              )}
            </div>

            {/* Navigation */}
            <div className="quiz-nav anim-fadeInUp delay-1">
              <button
                id="prev-question-btn"
                className="btn btn-ghost"
                onClick={goPrev}
                disabled={current === 0}
              >
                ← Previous
              </button>
              <div className="quiz-nav-mid">
                <button
                  id="flag-question-btn"
                  className={`btn btn-sm ${flagged.has(current) ? 'btn-outline' : 'btn-ghost'}`}
                  onClick={toggleFlag}
                  aria-label={flagged.has(current) ? 'Unflag question' : 'Flag for review'}
                >
                  {flagged.has(current) ? '🚩 Flagged' : '🏳️ Flag'}
                </button>
              </div>
              {current < questions.length - 1 ? (
                <button
                  id="next-question-btn"
                  className="btn btn-primary"
                  onClick={goNext}
                >
                  Next →
                </button>
              ) : (
                <button
                  id="submit-quiz-btn"
                  className="btn btn-primary"
                  onClick={handleSubmit}
                  style={{ background: 'linear-gradient(135deg,#10b981,#06b6d4)' }}
                >
                  Submit Quiz ✓
                </button>
              )}
            </div>
          </div>

          {/* Side Panel */}
          <div className="quiz-side-panel anim-fadeInUp delay-2">
            {/* Webcam & Proctor Live Stream Card */}
            <div className="card proctor-cam-card" style={{ padding: '16px', marginBottom: '16px', background: 'var(--clr-surface)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--clr-text-primary)' }}>
                  📷 Live Proctor Monitor
                </span>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    style={{ fontSize: '0.72rem', padding: '2px 8px', color: '#67e8f9' }}
                    onClick={() => window.open('#spectate', '_blank')}
                    title="Open Live Camera Activity Spectator Feed in new window"
                  >
                    🎥 Spectate Cam ↗
                  </button>
                  <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                    ● Secured
                  </span>
                </div>
              </div>

              <div className="proctor-video-wrap" style={{ position: 'relative', width: '100%', height: '160px', background: '#090d16', borderRadius: '10px', overflow: 'hidden', border: '1px solid var(--clr-border)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <video ref={videoRef} autoPlay playsInline muted className="proctor-video-feed" />
                <canvas ref={canvasRef} style={{ display: 'none' }} />
                {cameraError && (
                  <div className="camera-fallback-overlay">
                    <div style={{ fontSize: '1.8rem', marginBottom: '4px' }}>📷</div>
                    <div style={{ fontSize: '0.75rem', color: '#cbd5e1' }}>Simulated Camera Active</div>
                  </div>
                )}
                <div className="proctor-live-tag">🔴 REC</div>
                {isFaceMoving && <div className="face-motion-overlay">⚠️ Motion Detected</div>}
              </div>

              <div className="proctor-cam-footer" style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'stretch' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className={`badge ${warningCount > 0 ? 'badge-danger' : 'badge-success'}`} style={{ fontSize: '0.72rem' }}>
                    {warningCount > 0 ? `🔴 Warnings: ${warningCount}/3` : '🟢 Face Monitor Active'}
                  </span>
                  <button
                    className="btn btn-sm btn-ghost"
                    style={{ fontSize: '0.75rem', padding: '4px 8px' }}
                    onClick={() => navigate('live')}
                    title="Open Live Data Dashboard"
                  >
                    📡 Live Data
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    style={{ fontSize: '0.72rem', borderColor: 'rgba(244, 63, 94, 0.4)', color: '#fda4af', textAlign: 'left' }}
                    onClick={() => triggerViolationWarning('⚠️ Face Movement Violation: Excessive motion detected!')}
                    disabled={submitted || warningCount >= 3}
                  >
                    ⚠️ Test Face Motion Warning
                  </button>

                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    style={{ fontSize: '0.72rem', borderColor: 'rgba(245, 158, 11, 0.4)', color: '#fcd34d', textAlign: 'left' }}
                    onClick={() => triggerViolationWarning('⚠️ Screen Minimize Violation: Window focus lost / tab switched!')}
                    disabled={submitted || warningCount >= 3}
                  >
                    ⚠️ Test Screen Minimize Warning
                  </button>

                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    style={{ fontSize: '0.72rem', borderColor: 'rgba(239, 68, 68, 0.4)', color: '#fca5a5', textAlign: 'left' }}
                    onClick={() => triggerViolationWarning('⚠️ Camera Off Violation: Camera feed turned off or blocked!')}
                    disabled={submitted || warningCount >= 3}
                  >
                    ⚠️ Test Camera Off Warning
                  </button>
                </div>
              </div>
            </div>

            {/* Question Navigator */}
            <div className="card qnav-card">
              <div className="qnav-title">Question Navigator ({questions.length} Qs)</div>
              <div className="qnav-grid">
                {questions.map((_, i) => {
                  const isAns = selected[i] !== undefined
                  const isCur = i === current
                  const isFlg = flagged.has(i)
                  return (
                    <button
                      key={i}
                      id={`qnav-${i + 1}-btn`}
                      className={`qnav-btn ${isCur ? 'qnav-cur' : ''} ${isFlg ? 'qnav-flag' : isAns ? 'qnav-ans' : ''}`}
                      onClick={() => { setShowExplanation(false); setCurrent(i) }}
                      aria-label={`Go to question ${i + 1}`}
                    >
                      {i + 1}
                    </button>
                  )
                })}
              </div>
              <div className="qnav-legend">
                <div className="qnav-leg-item"><span className="qnav-leg-dot qnav-cur" />Current</div>
                <div className="qnav-leg-item"><span className="qnav-leg-dot qnav-ans" />Answered</div>
                <div className="qnav-leg-item"><span className="qnav-leg-dot qnav-flag" />Flagged</div>
                <div className="qnav-leg-item"><span className="qnav-leg-dot" />Not Visited</div>
              </div>
            </div>

            {/* Stats */}
            <div className="card" style={{ marginTop: '16px' }}>
              <div className="qnav-title">Session Stats</div>
              <div className="q-stats">
                <div className="q-stat"><span className="q-stat-val">{answered}</span><span className="q-stat-lbl">Answered</span></div>
                <div className="q-stat"><span className="q-stat-val" style={{ color: '#fda4af' }}>{questions.length - answered}</span><span className="q-stat-lbl">Skipped</span></div>
                <div className="q-stat"><span className="q-stat-val" style={{ color: '#fcd34d' }}>{flagged.size}</span><span className="q-stat-lbl">Flagged</span></div>
              </div>
            </div>

            <button
              id="submit-quiz-side-btn"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: '16px' }}
              onClick={handleSubmit}
            >
              ✓ Submit Quiz
            </button>
          </div>
        </div>
      </div>

      {/* Warning Modal Overlay */}
      {warningAlert && warningAlert.count < 3 && (
        <div className="warning-modal-overlay">
          <div className="warning-modal-card anim-scaleIn">
            <div className="warning-icon">🚨</div>
            <h3 className="warning-title">Red Warning Indicator</h3>
            <div className="warning-count-tag">Warning {warningAlert.count} of 3</div>
            <p className="warning-desc">{warningAlert.message}</p>
            <div className="warning-rules-note">
              ⚠️ Maximum 3 warnings allowed. Upon receiving Warning 3, your exam will be automatically submitted immediately.
            </div>
            <button className="btn btn-danger btn-lg" style={{ width: '100%', marginTop: '16px' }} onClick={() => setWarningAlert(null)}>
              I Understand & Resume Exam
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
