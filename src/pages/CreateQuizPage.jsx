import { useState } from 'react'
import './CreateQuizPage.css'

const EDU_LEVELS = [
  'Bachelor’s / Undergraduate',
  'Master’s / Postgraduate',
  'Competitive Exams',
  'School Level',
  'Other'
]

const DIFFICULTY_LEVELS = ['Easy', 'Medium', 'Hard']

const DURATION_OPTIONS = [5, 10, 15, 20, 30, 45, 60]

const POPULAR_SUBJECTS = [
  'Computer Science',
  'Web Development',
  'Data Structures & Algorithms',
  'Python Programming',
  'Cyber Security',
  'Database Management',
  'Cloud Computing',
  'General Knowledge'
]

export default function CreateQuizPage({ currentUser, navigate, goBack }) {
  // Quiz Metadata State
  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState('')
  const [eduLevel, setEduLevel] = useState('Bachelor’s / Undergraduate')
  const [difficulty, setDifficulty] = useState('Medium')
  const [timeLimit, setTimeLimit] = useState(15) // minutes
  const [passingMarks, setPassingMarks] = useState(50) // percentage
  const [instructions, setInstructions] = useState('Answer all multiple-choice questions within the allotted time. Choose the single best answer for each question.')
  const [isPublished, setIsPublished] = useState(true)

  // Questions Array State
  const [questions, setQuestions] = useState([
    {
      question: 'Which of the following is a fundamental data structure based on the LIFO (Last In, First Out) principle?',
      options: ['Queue', 'Stack', 'Linked List', 'Binary Tree'],
      correct: 1,
      marks: 1,
      explanation: 'A Stack operates strictly on a Last In, First Out (LIFO) basis.'
    }
  ])

  // Active Question Editor State
  const [qText, setQText] = useState('')
  const [qOptions, setQOptions] = useState(['', '', '', ''])
  const [qCorrect, setQCorrect] = useState(0)
  const [qMarks, setQMarks] = useState(1)
  const [qExplanation, setQExplanation] = useState('')
  const [editingIndex, setEditingIndex] = useState(null)

  // Feedback State
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [savedQuiz, setSavedQuiz] = useState(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  // Handle Option Input Change
  const handleOptionChange = (idx, value) => {
    const updated = [...qOptions]
    updated[idx] = value
    setQOptions(updated)
  }

  // Add or Update Question in Quiz
  const handleSaveQuestion = (e) => {
    if (e) e.preventDefault()
    setError('')

    const trimmedQuestion = qText.trim()
    if (!trimmedQuestion) {
      setError('Please enter question statement text.')
      return
    }

    const trimmedOptions = qOptions.map(o => o.trim())
    if (trimmedOptions.some(o => !o)) {
      setError('All 4 answer options must be filled out.')
      return
    }

    const questionItem = {
      question: trimmedQuestion,
      options: trimmedOptions,
      correct: Number(qCorrect),
      marks: Math.max(1, Number(qMarks) || 1),
      explanation: qExplanation.trim()
    }

    if (editingIndex !== null) {
      const updatedList = [...questions]
      updatedList[editingIndex] = questionItem
      setQuestions(updatedList)
      setEditingIndex(null)
      setMessage(`✓ Question #${editingIndex + 1} updated successfully!`)
    } else {
      setQuestions([...questions, questionItem])
      setMessage(`✓ Added Question #${questions.length + 1} to your quiz!`)
    }

    // Reset editor for next question
    setQText('')
    setQOptions(['', '', '', ''])
    setQCorrect(0)
    setQMarks(1)
    setQExplanation('')
  }

  // Edit Existing Question
  const handleEditQuestion = (index) => {
    const target = questions[index]
    if (!target) return
    setQText(target.question)
    setQOptions([...target.options])
    setQCorrect(target.correct)
    setQMarks(target.marks || 1)
    setQExplanation(target.explanation || '')
    setEditingIndex(index)
    setError('')
    setMessage('')
    // Scroll smoothly to question editor
    const el = document.getElementById('question-editor-anchor')
    if (el) el.scrollIntoView({ behavior: 'smooth' })
  }

  // Delete Question
  const handleDeleteQuestion = (index) => {
    if (questions.length <= 1) {
      setError('Your quiz must have at least 1 question.')
      return
    }
    const updated = questions.filter((_, i) => i !== index)
    setQuestions(updated)
    if (editingIndex === index) {
      setEditingIndex(null)
      setQText('')
      setQOptions(['', '', '', ''])
      setQCorrect(0)
    }
    setMessage(`Question #${index + 1} removed.`)
  }

  // Cancel Question Edit
  const handleCancelEdit = () => {
    setEditingIndex(null)
    setQText('')
    setQOptions(['', '', '', ''])
    setQCorrect(0)
    setQMarks(1)
    setQExplanation('')
  }

  // Submit and Save Complete Quiz
  const handleSubmitQuiz = async (e) => {
    if (e) e.preventDefault()
    setError('')
    setMessage('')

    if (!title.trim()) {
      setError('Please provide a Quiz Title.')
      return
    }

    if (!subject.trim()) {
      setError('Please provide a Subject or Category.')
      return
    }

    if (questions.length === 0) {
      setError('Please add at least 1 question to your quiz before saving.')
      return
    }

    setIsSubmitting(true)

    const quizPayload = {
      title: title.trim(),
      subject: subject.trim(),
      category: subject.trim(),
      eduLevel,
      difficulty,
      instructions: instructions.trim() || 'Answer all questions within the allotted time limit.',
      numQuestions: questions.length,
      timeLimit: Math.max(60, Number(timeLimit) * 60), // seconds
      passingMarks: Math.max(1, Math.min(100, Number(passingMarks) || 50)),
      totalMarks: questions.reduce((sum, q) => sum + (Number(q.marks) || 1), 0),
      published: isPublished,
      isPublic: isPublished,
      questions: questions.map(q => ({
        question: q.question.trim(),
        options: q.options.map(o => o.trim()),
        correct: Number(q.correct) || 0,
        marks: Number(q.marks) || 1,
        explanation: (q.explanation || '').trim()
      })),
      createdBy: currentUser?.id || currentUser?._id || 'manual_user',
      createdByName: currentUser?.name || 'Instructor',
      createdByRole: currentUser?.role || 'user',
      createdAt: new Date().toISOString()
    }

    // Save to backend MongoDB
    try {
      const token = localStorage.getItem('oqes_token')
      const res = await fetch('http://localhost:5000/api/quizzes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(quizPayload)
      })
      const data = await res.json()
      if (res.ok && data.quiz) {
        quizPayload._id = data.quiz._id
      }
    } catch (err) {
      console.warn('Backend quiz creation offline fallback:', err.message)
      quizPayload._id = 'quiz_manual_' + Date.now()
    }

    // Persist to local storage so it immediately appears in Take Quiz
    const offlineQuizzes = JSON.parse(localStorage.getItem('oqes_offline_quizzes') || '[]')
    const filtered = offlineQuizzes.filter(q => (q._id || q.id) !== quizPayload._id)
    filtered.unshift(quizPayload)
    localStorage.setItem('oqes_offline_quizzes', JSON.stringify(filtered))

    setIsSubmitting(false)
    setSavedQuiz(quizPayload)
    setMessage(`🎉 Quiz "${quizPayload.title}" has been successfully published with ${questions.length} questions!`)
  }

  // Launch newly created quiz directly
  const handleLaunchQuiz = (quiz) => {
    if (!quiz) return
    localStorage.setItem('oqes_selected_quiz_id', quiz._id || quiz.id)
    localStorage.setItem('oqes_auto_start_quiz', JSON.stringify(quiz))
    navigate('quiz')
  }

  // Reset entire form to create another quiz
  const handleResetForNewQuiz = () => {
    setTitle('')
    setSubject('')
    setEduLevel('Bachelor’s / Undergraduate')
    setDifficulty('Medium')
    setTimeLimit(15)
    setPassingMarks(50)
    setInstructions('Answer all multiple-choice questions within the allotted time.')
    setQuestions([])
    setSavedQuiz(null)
    setMessage('')
    setError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="create-quiz-page">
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

        {/* Header */}
        <div className="page-header anim-fadeInUp" style={{ marginBottom: '32px' }}>
          <div>
            <span className="badge badge-primary">✍️ Manual Quiz Builder</span>
            <h1 className="section-title" style={{ marginTop: '8px' }}>Create Your Custom Quiz</h1>
            <p className="text-muted" style={{ marginTop: '6px', fontSize: '1rem', maxWidth: '680px' }}>
              Design and publish your own custom exams manually. Specify the exam details, formulate questions, define answer choices, mark correct answers, and configure scoring rules.
            </p>
          </div>
        </div>

        {message && <div className="alert alert-success anim-fadeIn" style={{ marginBottom: '24px' }}>{message}</div>}
        {error && <div className="alert alert-danger anim-fadeIn" style={{ marginBottom: '24px' }}>⚠️ {error}</div>}

        {savedQuiz ? (
          /* Success Screen */
          <div className="card anim-scaleIn" style={{ padding: '40px', maxWidth: '820px', margin: '0 auto', textAlign: 'center' }}>
            <div style={{ fontSize: '3.4rem', marginBottom: '16px' }}>🎉</div>
            <span className="badge badge-success" style={{ fontSize: '0.9rem', padding: '6px 14px' }}>🟢 Quiz Published Successfully</span>
            <h2 style={{ fontSize: '1.8rem', marginTop: '14px', marginBottom: '8px' }}>{savedQuiz.title}</h2>
            <p className="text-muted" style={{ fontSize: '1rem', marginBottom: '24px' }}>
              Subject: <strong>{savedQuiz.subject}</strong> • Difficulty: <strong>{savedQuiz.difficulty}</strong> • Questions: <strong>{savedQuiz.questions.length}</strong> • Duration: <strong>{Math.round(savedQuiz.timeLimit / 60)} Mins</strong>
            </p>

            <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-outline"
                onClick={handleResetForNewQuiz}
                style={{ minWidth: '180px' }}
              >
                ➕ Create Another Quiz
              </button>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => handleLaunchQuiz(savedQuiz)}
                style={{ minWidth: '220px', background: 'linear-gradient(135deg, #10b981, #06b6d4)', fontWeight: 700 }}
              >
                🚀 Take This Quiz Now
              </button>
            </div>
          </div>
        ) : (
          /* Manual Quiz Builder Form */
          <form onSubmit={handleSubmitQuiz} className="create-quiz-form">
            {/* Step 1: General Quiz Information */}
            <div className="card form-section anim-fadeInUp">
              <div className="section-header-row">
                <div>
                  <h3 className="section-subtitle" style={{ fontSize: '1.25rem', margin: 0 }}>
                    1. General Exam Information
                  </h3>
                  <p className="text-muted" style={{ fontSize: '0.88rem', marginTop: '4px' }}>
                    Define the core title, subject, duration, and exam guidelines.
                  </p>
                </div>
              </div>

              <div className="form-grid">
                {/* Title */}
                <div className="form-group span-2">
                  <label className="form-label" htmlFor="quiz-title-input">
                    Quiz Title *
                  </label>
                  <input
                    id="quiz-title-input"
                    type="text"
                    className="form-input"
                    placeholder="e.g. Midterm Examination: Database Systems & SQL"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    required
                    style={{ fontSize: '1rem', padding: '14px 18px' }}
                  />
                </div>

                {/* Subject / Category */}
                <div className="form-group">
                  <label className="form-label" htmlFor="quiz-subject-input">
                    Subject / Category *
                  </label>
                  <input
                    id="quiz-subject-input"
                    type="text"
                    className="form-input"
                    placeholder="e.g. Computer Science"
                    value={subject}
                    onChange={e => setSubject(e.target.value)}
                    required
                  />
                </div>

                {/* Academic Level */}
                <div className="form-group">
                  <label className="form-label">Academic / Preparation Level</label>
                  <select
                    className="form-select"
                    value={eduLevel}
                    onChange={e => setEduLevel(e.target.value)}
                  >
                    {EDU_LEVELS.map(lvl => (
                      <option key={lvl} value={lvl}>{lvl}</option>
                    ))}
                  </select>
                </div>

                {/* Difficulty */}
                <div className="form-group">
                  <label className="form-label">Difficulty Level</label>
                  <select
                    className="form-select"
                    value={difficulty}
                    onChange={e => setDifficulty(e.target.value)}
                  >
                    {DIFFICULTY_LEVELS.map(diff => (
                      <option key={diff} value={diff}>{diff}</option>
                    ))}
                  </select>
                </div>

                {/* Exam Duration */}
                <div className="form-group">
                  <label className="form-label">Duration (Minutes)</label>
                  <select
                    className="form-select"
                    value={timeLimit}
                    onChange={e => setTimeLimit(Number(e.target.value))}
                  >
                    {DURATION_OPTIONS.map(mins => (
                      <option key={mins} value={mins}>{mins} Minutes</option>
                    ))}
                  </select>
                </div>

                {/* Passing Score */}
                <div className="form-group">
                  <label className="form-label">Passing Score Percentage (%)</label>
                  <input
                    type="number"
                    min="10"
                    max="100"
                    className="form-input"
                    value={passingMarks}
                    onChange={e => setPassingMarks(Number(e.target.value))}
                    required
                  />
                </div>

                {/* Publishing Status */}
                <div className="form-group">
                  <label className="form-label">Visibility Status</label>
                  <div style={{ display: 'flex', gap: '16px', alignItems: 'center', marginTop: '10px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 600 }}>
                      <input
                        type="radio"
                        name="quizPublish"
                        checked={isPublished === true}
                        onChange={() => setIsPublished(true)}
                      />
                      <span style={{ color: '#10b981' }}>🟢 Published & Live</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 600 }}>
                      <input
                        type="radio"
                        name="quizPublish"
                        checked={isPublished === false}
                        onChange={() => setIsPublished(false)}
                      />
                      <span style={{ color: '#f59e0b' }}>🟡 Private Draft</span>
                    </label>
                  </div>
                </div>

                {/* Instructions */}
                <div className="form-group span-2">
                  <label className="form-label" htmlFor="quiz-instructions-input">
                    Candidate Exam Instructions
                  </label>
                  <textarea
                    id="quiz-instructions-input"
                    className="form-input"
                    rows="3"
                    value={instructions}
                    onChange={e => setInstructions(e.target.value)}
                    placeholder="Instructions displayed to candidates before starting the exam..."
                    style={{ resize: 'vertical' }}
                  />
                </div>
              </div>

              {/* Fast Subject Quick-Select Chips */}
              <div style={{ marginTop: '14px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--clr-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Quick Subject Suggestions:
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                  {POPULAR_SUBJECTS.map(s => (
                    <button
                      type="button"
                      key={s}
                      className="badge badge-cyan"
                      style={{ cursor: 'pointer', padding: '6px 12px', border: '1px solid rgba(6, 182, 212, 0.3)' }}
                      onClick={() => setSubject(s)}
                    >
                      + {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Step 2: Question Builder & Current Questions */}
            <div className="card form-section anim-fadeInUp" id="question-editor-anchor">
              <div className="section-header-row">
                <div>
                  <h3 className="section-subtitle" style={{ fontSize: '1.25rem', margin: 0 }}>
                    2. Question Builder ({questions.length} Added)
                  </h3>
                  <p className="text-muted" style={{ fontSize: '0.88rem', marginTop: '4px' }}>
                    {editingIndex !== null ? `Editing Question #${editingIndex + 1}` : 'Add multiple-choice questions with answer choices and explanations.'}
                  </p>
                </div>
                {editingIndex !== null && (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={handleCancelEdit}
                  >
                    ✕ Cancel Editing
                  </button>
                )}
              </div>

              {/* Question Editor Box */}
              <div className="question-editor-card">
                <div className="form-group" style={{ marginBottom: '18px' }}>
                  <label className="form-label" style={{ fontWeight: 700 }}>
                    Question Statement / Prompt *
                  </label>
                  <textarea
                    className="form-input"
                    rows="2"
                    placeholder="Enter the question text here..."
                    value={qText}
                    onChange={e => setQText(e.target.value)}
                    style={{ resize: 'vertical' }}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: '20px' }}>
                  <label className="form-label" style={{ fontWeight: 700, marginBottom: '10px' }}>
                    Answer Options (Select the radio button next to the correct answer) *
                  </label>
                  <div className="options-editor-grid">
                    {['A', 'B', 'C', 'D'].map((letter, idx) => {
                      const isCorrect = qCorrect === idx
                      return (
                        <div
                          key={letter}
                          className="option-input-wrap"
                          style={{
                            background: isCorrect ? 'rgba(16, 185, 129, 0.1)' : 'var(--input-bg)',
                            border: `1.5px solid ${isCorrect ? '#10b981' : 'var(--clr-border)'}`,
                            borderRadius: '12px',
                            padding: '8px 14px'
                          }}
                        >
                          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 800 }}>
                            <input
                              type="radio"
                              name="activeQuestionCorrectRadio"
                              checked={isCorrect}
                              onChange={() => setQCorrect(idx)}
                            />
                            <span style={{ color: isCorrect ? '#10b981' : 'var(--clr-text-muted)' }}>{letter}.</span>
                          </label>
                          <input
                            type="text"
                            className="form-input"
                            placeholder={`Option ${letter} text...`}
                            value={qOptions[idx]}
                            onChange={e => handleOptionChange(idx, e.target.value)}
                            style={{ border: 'none', background: 'transparent', padding: '8px 0', fontSize: '0.92rem' }}
                          />
                          {isCorrect && (
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#10b981', whiteSpace: 'nowrap' }}>
                              ✓ Correct Key
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div className="form-grid" style={{ marginBottom: '18px' }}>
                  <div className="form-group">
                    <label className="form-label">Marks for this Question</label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      className="form-input"
                      value={qMarks}
                      onChange={e => setQMarks(Number(e.target.value))}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Explanation / Solution Rationale (Optional)</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Explain why this answer is correct..."
                      value={qExplanation}
                      onChange={e => setQExplanation(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleSaveQuestion}
                    style={{ background: 'var(--grad-primary)', fontWeight: 700 }}
                  >
                    {editingIndex !== null ? '✓ Update Question' : '➕ Add Question to Quiz'}
                  </button>
                </div>
              </div>

              {/* Added Questions List */}
              <div style={{ marginTop: '28px' }}>
                <h4 style={{ fontSize: '1.05rem', marginBottom: '16px', color: 'var(--clr-text-primary)' }}>
                  Questions in this Quiz ({questions.length}):
                </h4>

                {questions.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '36px', background: 'rgba(255,255,255,0.02)', borderRadius: '14px', border: '1px dashed var(--clr-border)' }}>
                    <p className="text-muted" style={{ margin: 0 }}>No questions added yet. Use the question editor above to formulate your first question.</p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {questions.map((q, idx) => (
                      <div
                        key={idx}
                        className="card"
                        style={{
                          padding: '18px 22px',
                          background: editingIndex === idx ? 'rgba(99, 102, 241, 0.08)' : 'var(--clr-surface)',
                          border: `1.5px solid ${editingIndex === idx ? 'var(--clr-primary)' : 'var(--clr-border)'}`
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                          <div>
                            <span className="badge badge-primary" style={{ fontSize: '0.75rem', marginRight: '8px' }}>
                              #{idx + 1}
                            </span>
                            <span style={{ fontSize: '0.78rem', color: 'var(--clr-text-muted)' }}>
                              Marks: {q.marks || 1}
                            </span>
                            <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--clr-text-primary)', marginTop: '6px' }}>
                              {q.question}
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                              type="button"
                              className="btn btn-sm btn-ghost"
                              onClick={() => handleEditQuestion(idx)}
                              title="Edit Question"
                            >
                              ✏️ Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-ghost"
                              onClick={() => handleDeleteQuestion(idx)}
                              style={{ color: 'var(--clr-danger)' }}
                              title="Delete Question"
                            >
                              🗑️ Delete
                            </button>
                          </div>
                        </div>

                        {/* Options preview */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px', marginTop: '12px' }}>
                          {q.options.map((opt, oIdx) => {
                            const isCorrect = q.correct === oIdx
                            return (
                              <div
                                key={oIdx}
                                style={{
                                  padding: '6px 12px',
                                  borderRadius: '8px',
                                  fontSize: '0.85rem',
                                  background: isCorrect ? 'rgba(16, 185, 129, 0.12)' : 'rgba(255,255,255,0.03)',
                                  border: `1px solid ${isCorrect ? 'rgba(16, 185, 129, 0.4)' : 'rgba(255,255,255,0.06)'}`,
                                  color: isCorrect ? '#10b981' : 'var(--clr-text-secondary)',
                                  fontWeight: isCorrect ? 700 : 400
                                }}
                              >
                                {String.fromCharCode(65 + oIdx)}. {opt} {isCorrect && '✓'}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Submit & Publish Bar */}
            <div className="card" style={{ padding: '24px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
              <div>
                <span style={{ fontSize: '0.9rem', color: 'var(--clr-text-muted)' }}>
                  Summary: <strong>{questions.length} Questions</strong> • <strong>{questions.reduce((sum, q) => sum + (q.marks || 1), 0)} Total Marks</strong> • <strong>{timeLimit} Mins</strong>
                </span>
              </div>

              <div style={{ display: 'flex', gap: '12px' }}>
                <button
                  type="submit"
                  className="btn btn-primary btn-lg"
                  disabled={isSubmitting || questions.length === 0}
                  style={{ background: 'var(--grad-primary)', padding: '14px 32px', fontWeight: 800 }}
                >
                  {isSubmitting ? 'Saving Quiz...' : `💾 Save & Publish Quiz (${questions.length} Qs)`}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
