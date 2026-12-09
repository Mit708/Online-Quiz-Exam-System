import { useState, useEffect, useMemo, useCallback } from 'react'
import { downloadCertificatePdf } from '../utils/certificateDownloader'
import { generateAiQuizForTopic } from '../utils/aiGenerator'
import QuizSpectatePage from './QuizSpectatePage'
import './AdminDashboardPage.css'

const getAuthHeaders = (includeJson = false) => {
  const token = localStorage.getItem('oqes_token')
  const headers = {}
  if (includeJson) headers['Content-Type'] = 'application/json'
  if (token && token !== 'null' && token !== 'undefined') {
    headers.Authorization = `Bearer ${token}`
  }
  return headers
}

export default function AdminDashboardPage({ currentUser, navigate, onLogout }) {
  // Navigation tabs
  const [activeTab, setActiveTab] = useState('overview')
  // 'overview' | 'quizzes' | 'categories' | 'questions' | 'users' | 'results' | 'leaderboard' | 'email' | 'analytics' | 'system' | 'settings'

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  // Real-time server stats & telemetry
  const [dashboardData, setDashboardData] = useState({
    stats: {
      totalUsers: 0,
      totalQuizzes: 0,
      totalQuestions: 0,
      totalAttempts: 0,
      completedQuizzes: 0,
      avgScore: 0,
      passRate: 0
    },
    recentUsers: [],
    recentAttempts: [],
    popularQuizzes: [],
    attemptsTrend: [],
    subjectBreakdown: {},
    emailStats: { total: 0, sent: 0, failed: 0, notConfigured: 0 },
    dbSource: 'MongoDB'
  })

  // Data sets
  const [quizzes, setQuizzes] = useState([])
  const [users, setUsers] = useState([])
  const [results, setResults] = useState([])
  const [certificates, setCertificates] = useState([])
  const [questionsBank, setQuestionsBank] = useState([])
  const [emailLogs, setEmailLogs] = useState([])
  const [emailConfig, setEmailConfig] = useState(null)
  const [leaderboard, setLeaderboard] = useState([])
  const [requests, setRequests] = useState([])
  const [serverCategories, setServerCategories] = useState([])
  const [categorySearch, setCategorySearch] = useState('')

  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  // Search & Filters
  const [quizSearch, setQuizSearch] = useState('')
  const [quizSubjectFilter, setQuizSubjectFilter] = useState('all')
  const [quizStatusFilter, setQuizStatusFilter] = useState('all') // 'all' | 'published' | 'unpublished'

  const [certSearch, setCertSearch] = useState('')
  const [certStatusFilter, setCertStatusFilter] = useState('all') // 'all' | 'sent' | 'pending' | 'failed'
  const [previewCertificate, setPreviewCertificate] = useState(null)
  const [resendingEmailId, setResendingEmailId] = useState(null)

  // Admin AI Quiz Generator Modal State
  const [showAdminAiModal, setShowAdminAiModal] = useState(false)
  const [adminAiTopic, setAdminAiTopic] = useState('')
  const [adminAiSubject, setAdminAiSubject] = useState('')
  const [adminAiDifficulty, setAdminAiDifficulty] = useState('Medium')
  const [adminAiNumQuestions, setAdminAiNumQuestions] = useState(5)
  const [adminAiPassingMarks, setAdminAiPassingMarks] = useState(50)
  const [adminAiInstructions, setAdminAiInstructions] = useState('')
  const [adminAiGenerating, setAdminAiGenerating] = useState(false)

  const [userSearch, setUserSearch] = useState('')
  const [userRoleFilter, setUserRoleFilter] = useState('all')
  const [userPage, setUserPage] = useState(1)
  const USERS_PER_PAGE = 8

  const [resultSearch, setResultSearch] = useState('')
  const [resultPassFilter, setResultPassFilter] = useState('all')
  const [resultSubjectFilter, setResultSubjectFilter] = useState('all')
  const [resultPage, setResultPage] = useState(1)
  const RESULTS_PER_PAGE = 8

  const [questionSearch, setQuestionSearch] = useState('')
  const [questionSubjectFilter, setQuestionSubjectFilter] = useState('all')

  const [emailSearch, setEmailSearch] = useState('')
  const [emailStatusFilter, setEmailStatusFilter] = useState('all')

  // Modals & Drawers
  const [showAddUserModal, setShowAddUserModal] = useState(false)
  const [showEditUserModal, setShowEditUserModal] = useState(false)
  const [editingUser, setEditingUser] = useState(null)
  const [leaderboardSubjectFilter, setLeaderboardSubjectFilter] = useState('all')
  const [leaderboardTimeframeFilter, setLeaderboardTimeframeFilter] = useState('all')
  const [showQuizEditModal, setShowQuizEditModal] = useState(false)
  const [editingQuiz, setEditingQuiz] = useState(null)
  const [previewQuiz, setPreviewQuiz] = useState(null)

  const [showQuestionModal, setShowQuestionModal] = useState(false)
  const [editingQuestion, setEditingQuestion] = useState(null)
  const [previewQuestion, setPreviewQuestion] = useState(null)

  const [selectedUserDetail, setSelectedUserDetail] = useState(null)
  const [selectedResultDetail, setSelectedResultDetail] = useState(null)
  const [showTestEmailModal, setShowTestEmailModal] = useState(false)
  const [showSettingsModal, setShowSettingsModal] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(null) // { type, id, name, onConfirm }

  // Quick Action Form States
  const [newUserName, setNewUserName] = useState('')
  const [newUserEmail, setNewUserEmail] = useState('')
  const [newUserPassword, setNewUserPassword] = useState('')
  const [newUserRole, setNewUserRole] = useState('user')

  const [testEmailAddress, setTestEmailAddress] = useState('')
  const [testEmailLoading, setTestEmailLoading] = useState(false)
  const [testEmailFeedback, setTestEmailFeedback] = useState(null)

  // SMTP Configuration State
  const [smtpForm, setSmtpForm] = useState({
    preset: 'gmail',
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    user: '',
    password: '',
    from: '',
    fromName: 'OQES Online Quiz & Exam System'
  })
  const [showSmtpPassword, setShowSmtpPassword] = useState(false)
  const [smtpSaving, setSmtpSaving] = useState(false)
  const [smtpTesting, setSmtpTesting] = useState(false)
  const [smtpTestResult, setSmtpTestResult] = useState(null)
  const [showGmailHelp, setShowGmailHelp] = useState(false)

  // Dynamic Audit Activity Stream
  const [auditLogs, setAuditLogs] = useState([])

  const notify = (msg, isErr = false) => {
    if (isErr) {
      setError(msg)
      setTimeout(() => setError(''), 4500)
    } else {
      setMessage(msg)
      setTimeout(() => setMessage(''), 4000)
    }
  }

  const handleAdminLogout = useCallback(() => {
    if (onLogout) {
      onLogout('admin')
    } else {
      localStorage.removeItem('oqes_user')
      localStorage.removeItem('oqes_token')
      navigate('auth')
    }
  }, [onLogout, navigate])

  // RBAC Access Control - strictly allow Admins only
  useEffect(() => {
    if (!currentUser) {
      navigate('auth')
    } else if (currentUser.role !== 'admin') {
      navigate('home')
    }
  }, [currentUser, navigate])

  const addAuditLog = (type, icon, title, desc, metadata = {}) => {
    setAuditLogs(prev => [
      { id: 'log_' + Date.now(), type, icon, title, desc, time: 'Just now' },
      ...prev.slice(0, 49)
    ])

    // Save to MongoDB activity collection
    try {
      fetch('http://localhost:5000/api/activity/log', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          action: title.toLowerCase().replace(/\s+/g, '_'),
          category: type,
          icon,
          title,
          description: desc,
          metadata
        })
      }).catch(() => {})
    } catch {}
  }


  // Comprehensive Fetch of All Administrative Data from Server
  const fetchAllAdminData = useCallback(async (isSilent = false) => {
    if (!isSilent) {
      setLoading(true)
    }
    try {
      const headers = getAuthHeaders()

      const [
        statsRes,
        quizzesRes,
        usersRes,
        resultsRes,
        questionsRes,
        emailsRes,
        emailConfigRes,
        leaderboardRes,
        requestsRes,
        certificatesRes,
        activityRes,
        categoriesRes
      ] = await Promise.all([
        fetch('http://localhost:5000/api/admin/dashboard-stats', { headers }).catch(() => null),
        fetch('http://localhost:5000/api/quizzes', { headers }).catch(() => null),
        fetch('http://localhost:5000/api/admin/users', { headers }).catch(() => null),
        fetch('http://localhost:5000/api/results', { headers }).catch(() => null),
        fetch('http://localhost:5000/api/admin/questions', { headers }).catch(() => null),
        fetch('http://localhost:5000/api/admin/emails', { headers }).catch(() => null),
        fetch('http://localhost:5000/api/admin/email-config', { headers }).catch(() => null),
        fetch('http://localhost:5000/api/leaderboard').catch(() => null),
        fetch('http://localhost:5000/api/admin/requests', { headers }).catch(() => null),
        fetch('http://localhost:5000/api/admin/certificates', { headers }).catch(() => null),
        fetch('http://localhost:5000/api/admin/activity', { headers }).catch(() => null),
        fetch('http://localhost:5000/api/admin/categories', { headers }).catch(() => null)
      ])

      const adminResponses = [statsRes, usersRes, questionsRes, emailsRes, emailConfigRes, requestsRes, certificatesRes, activityRes, categoriesRes]
      if (adminResponses.some(r => r && (r.status === 401 || r.status === 403))) {
        handleAdminLogout()
        return
      }

      if (!statsRes && !quizzesRes && !usersRes) {
        setError('Backend server on http://localhost:5000 is starting or offline. Retrying automatically...')
        if (!isSilent) {
          setTimeout(() => { fetchAllAdminData(true) }, 2200)
        }
        return
      }

      setError('')

      if (statsRes && statsRes.ok) {
        const statsData = await statsRes.json()
        setDashboardData(prev => ({
          ...prev,
          ...statsData
        }))
      }

      if (quizzesRes && quizzesRes.ok) {
        const qData = await quizzesRes.json()
        if (qData.quizzes) setQuizzes(qData.quizzes)
      }

      if (usersRes && usersRes.ok) {
        const uData = await usersRes.json()
        if (uData.users) setUsers(uData.users)
      }

      if (resultsRes && resultsRes.ok) {
        const rData = await resultsRes.json()
        if (rData.results) setResults(rData.results)
      }

      if (certificatesRes && certificatesRes.ok) {
        const cData = await certificatesRes.json()
        if (cData.certificates) setCertificates(cData.certificates)
      }

      if (questionsRes && questionsRes.ok) {
        const questData = await questionsRes.json()
        if (questData.questions) setQuestionsBank(questData.questions)
      }

      if (emailsRes && emailsRes.ok) {
        const eData = await emailsRes.json()
        if (eData.logs) setEmailLogs(eData.logs)
      }

      if (emailConfigRes && emailConfigRes.ok) {
        const ecData = await emailConfigRes.json()
        if (ecData.config) setEmailConfig(ecData.config)
      }

      if (leaderboardRes && leaderboardRes.ok) {
        const lbData = await leaderboardRes.json()
        if (lbData.leaderboard) setLeaderboard(lbData.leaderboard)
      }

      if (requestsRes && requestsRes.ok) {
        const reqData = await requestsRes.json()
        if (reqData.requests) setRequests(reqData.requests)
      }

      if (categoriesRes && categoriesRes.ok) {
        const catData = await categoriesRes.json()
        if (catData.categories) setServerCategories(catData.categories)
      }

      if (activityRes && activityRes.ok) {
        const actData = await activityRes.json()
        if (actData.logs && actData.logs.length > 0) {
          setAuditLogs(actData.logs.map(l => ({
            id: l._id || l.id,
            type: l.category || 'system',
            icon: l.icon || '📌',
            title: l.title,
            desc: l.description,
            time: l.createdAt ? new Date(l.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recently'
          })))
        }
      }
    } catch (err) {
      console.warn('Admin fetch error:', err.message)
      notify('Notice: Operating with current cached data', true)
    } finally {
      if (!isSilent) {
        setLoading(false)
      }
    }
  }, [handleAdminLogout])

  // Automatic Real-Time Synchronization with User Panel & MongoDB
  useEffect(() => {
    fetchAllAdminData(false)

    // Poll silently every 10 seconds to keep admin stats, results, and audit stream live
    const interval = setInterval(() => {
      fetchAllAdminData(true)
    }, 10000)

    // Re-fetch silently when admin returns to tab
    const handleFocus = () => fetchAllAdminData(true)
    window.addEventListener('focus', handleFocus)

    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', handleFocus)
    }
  }, [fetchAllAdminData, activeTab])

  useEffect(() => {
    if (emailConfig) {
      setSmtpForm(prev => ({
        ...prev,
        host: emailConfig.host || 'smtp.gmail.com',
        port: emailConfig.port || 587,
        secure: Boolean(emailConfig.secure),
        user: emailConfig.user || '',
        from: emailConfig.from || '',
        fromName: emailConfig.fromName || 'OQES Online Quiz & Exam System',
        preset: (emailConfig.host || '').includes('gmail')
          ? 'gmail'
          : (emailConfig.host || '').includes('office365') || (emailConfig.host || '').includes('outlook')
            ? 'outlook'
            : 'custom'
      }))
    }
  }, [emailConfig])

  // ==========================================
  // QUIZ ACTIONS
  // ==========================================
  const handleTogglePublish = async (quiz) => {
    const id = quiz._id || quiz.id
    const newStatus = !quiz.published
    try {
      const res = await fetch(`http://localhost:5000/api/quizzes/${id}/publish`, {
        method: 'PATCH',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ published: newStatus })
      })
      if (!res.ok) throw new Error('Failed to update publish status')
      setQuizzes(prev => prev.map(q => (q._id === id || q.id === id) ? { ...q, published: newStatus } : q))
      notify(`Quiz "${quiz.title}" is now ${newStatus ? 'Published (Live)' : 'Unpublished (Draft)'}`)
      addAuditLog('quiz', '🔄', 'Quiz Status Changed', `Set "${quiz.title}" to ${newStatus ? 'Published' : 'Draft'}`)
    } catch {
      // Local fallback
      setQuizzes(prev => prev.map(q => (q._id === id || q.id === id) ? { ...q, published: newStatus } : q))
      notify(`Status updated to ${newStatus ? 'Published' : 'Draft'}`)
    }
  }

  const handleDeleteQuiz = async (quiz) => {
    const id = quiz._id || quiz.id
    try {
      const res = await fetch(`http://localhost:5000/api/quizzes/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(false)
      })
      if (!res.ok) throw new Error('Failed to delete quiz')
      setQuizzes(prev => prev.filter(q => q._id !== id && q.id !== id))
      notify(`Quiz "${quiz.title}" deleted successfully`)
      addAuditLog('quiz', '🗑️', 'Quiz Deleted', `Admin deleted quiz: ${quiz.title}`)
      setDeleteConfirm(null)
      fetchAllAdminData()
    } catch (err) {
      notify(err.message, true)
    }
  }

  const handleSaveQuizModal = async (e) => {
    e.preventDefault()
    if (!editingQuiz) return

    try {
      const id = editingQuiz._id || editingQuiz.id
      const isNew = !id

      const url = isNew ? 'http://localhost:5000/api/quizzes' : `http://localhost:5000/api/quizzes/${id}`
      const method = isNew ? 'POST' : 'PUT'

      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(true),
        body: JSON.stringify(editingQuiz)
      })

      if (!res.ok) {
        const d = await res.json()
        throw new Error(d.message || 'Failed to save quiz')
      }

      notify(`Quiz "${editingQuiz.title}" saved successfully!`)
      addAuditLog('quiz', '💾', isNew ? 'Quiz Created' : 'Quiz Modified', `Saved quiz: ${editingQuiz.title}`)
      setShowQuizEditModal(false)
      setEditingQuiz(null)
      fetchAllAdminData()
    } catch (err) {
      notify(err.message, true)
    }
  }

  // ==========================================
  // QUESTION BANK ACTIONS
  // ==========================================
  const handleSaveQuestion = async (e) => {
    e.preventDefault()
    if (!editingQuestion) return

    try {
      const isNew = editingQuestion.questionIndex === undefined || editingQuestion.questionIndex === null
      const quizId = editingQuestion.quizId

      if (!quizId) {
        notify('Please select a target quiz for this question', true)
        return
      }

      const url = isNew
        ? 'http://localhost:5000/api/admin/questions'
        : `http://localhost:5000/api/admin/questions/${quizId}/${editingQuestion.questionIndex}`
      const method = isNew ? 'POST' : 'PUT'

      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(true),
        body: JSON.stringify(editingQuestion)
      })

      if (!res.ok) {
        const d = await res.json()
        throw new Error(d.message || 'Failed to save question')
      }

      notify('Question saved to Question Bank successfully!')
      addAuditLog('quiz', '❓', 'Question Bank Updated', `Saved question in quiz ID: ${quizId}`)
      setShowQuestionModal(false)
      setEditingQuestion(null)
      fetchAllAdminData()
    } catch (err) {
      notify(err.message, true)
    }
  }

  const handleDeleteQuestion = async (qItem) => {
    try {
      const res = await fetch(`http://localhost:5000/api/admin/questions/${qItem.quizId}/${qItem.questionIndex}`, {
        method: 'DELETE',
        headers: getAuthHeaders(false)
      })
      if (!res.ok) throw new Error('Failed to delete question')
      notify('Question deleted from Question Bank')
      addAuditLog('quiz', '🗑️', 'Question Removed', `Deleted question from ${qItem.quizTitle}`)
      setDeleteConfirm(null)
      fetchAllAdminData()
    } catch (err) {
      notify(err.message, true)
    }
  }

  // ==========================================
  // USER MANAGEMENT ACTIONS
  // ==========================================
  const handleCreateUser = async (e) => {
    e.preventDefault()
    try {
      const token = localStorage.getItem('oqes_token')
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
      const res = await fetch('http://localhost:5000/api/admin/users', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: newUserName,
          email: newUserEmail,
          password: newUserPassword,
          role: newUserRole
        })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Could not create user account')

      notify(`User "${newUserName}" created successfully!`)
      addAuditLog('auth', '👤', 'User Created', `Created ${newUserRole} account for ${newUserName}`)
      setShowAddUserModal(false)
      setNewUserName('')
      setNewUserEmail('')
      setNewUserPassword('')
      fetchAllAdminData()
    } catch (err) {
      notify(err.message, true)
    }
  }

  const handleToggleUserRole = async (user) => {
    const id = user._id || user.id
    const newRole = user.role === 'admin' ? 'user' : 'admin'
    const nameLabel = user.name || user.email || 'User'
    try {
      const token = localStorage.getItem('oqes_token')
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
      const res = await fetch(`http://localhost:5000/api/admin/users/${id}/role`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ role: newRole })
      })
      if (!res.ok) throw new Error('Role update failed')
      setUsers(prev => prev.map(u => (u._id === id || u.id === id) ? { ...u, role: newRole } : u))
      notify(`Role for "${nameLabel}" updated to ${newRole.toUpperCase()}`)
      addAuditLog('security', '🛡️', 'Role Adjusted', `Changed ${nameLabel} role to ${newRole}`)
      fetchAllAdminData()
    } catch (err) {
      notify(err.message, true)
    }
  }

  const handleDeleteUser = async (user) => {
    const id = user._id || user.id
    const nameLabel = user.name || user.email || 'User'
    try {
      const token = localStorage.getItem('oqes_token')
      const headers = token ? { Authorization: `Bearer ${token}` } : {}
      const res = await fetch(`http://localhost:5000/api/admin/users/${id}`, {
        method: 'DELETE',
        headers
      })
      if (!res.ok) throw new Error('Failed to delete user')
      setUsers(prev => prev.filter(u => u._id !== id && u.id !== id))
      notify(`User "${nameLabel}" deleted successfully`)
      addAuditLog('security', '🗑️', 'User Removed', `Admin deleted user account: ${nameLabel}`)
      setDeleteConfirm(null)
      fetchAllAdminData()
    } catch (err) {
      notify(err.message, true)
    }
  }

  const handleOpenEditUser = (user) => {
    setEditingUser({
      id: user._id || user.id,
      name: user.name || '',
      email: user.email || '',
      role: user.role || 'user',
      status: user.status || 'active'
    })
    setShowEditUserModal(true)
  }

  const handleSaveEditUser = async (e) => {
    e.preventDefault()
    if (!editingUser) return
    try {
      const token = localStorage.getItem('oqes_token')
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
      const res = await fetch(`http://localhost:5000/api/admin/users/${editingUser.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          name: editingUser.name,
          email: editingUser.email,
          role: editingUser.role,
          status: editingUser.status
        })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Failed to update user')
      notify(`User "${editingUser.name || editingUser.email}" details updated successfully!`)
      setShowEditUserModal(false)
      setEditingUser(null)
      fetchAllAdminData()
    } catch (err) {
      notify(err.message, true)
    }
  }

  const handleFilterLeaderboard = async (subj, time) => {
    setLeaderboardSubjectFilter(subj)
    setLeaderboardTimeframeFilter(time)
    try {
      const q = new URLSearchParams()
      if (subj && subj !== 'all') q.set('subject', subj)
      if (time && time !== 'all') q.set('timeframe', time)
      const res = await fetch(`http://localhost:5000/api/leaderboard?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setLeaderboard(data.leaderboard || [])
      }
    } catch (e) {
      console.warn('Leaderboard filter error:', e.message)
    }
  }

  // ==========================================
  // ACCESS REQUEST ACTIONS
  // ==========================================
  const handleApproveAdminRequest = async (id) => {
    try {
      const res = await fetch(`http://localhost:5000/api/admin/requests/${id}/approve`, {
        method: 'PUT',
        headers: getAuthHeaders(false)
      })
      if (!res.ok) throw new Error('Approval failed')
      notify('Admin access approved!')
      addAuditLog('security', '✅', 'Admin Approved', `Approved pending admin request ${id}`)
      fetchAllAdminData()
    } catch (err) {
      notify(err.message, true)
    }
  }

  const handleRejectAdminRequest = async (id) => {
    try {
      const res = await fetch(`http://localhost:5000/api/admin/requests/${id}/reject`, {
        method: 'PUT',
        headers: getAuthHeaders(false)
      })
      if (!res.ok) throw new Error('Rejection failed')
      notify('Admin access request declined')
      addAuditLog('security', '❌', 'Admin Request Declined', `Declined admin request ${id}`)
      fetchAllAdminData()
    } catch (err) {
      notify(err.message, true)
    }
  }

  // ==========================================
  // EMAIL ACTIONS & SMTP MANAGEMENT
  // ==========================================
  const handleSmtpPresetChange = (preset) => {
    if (preset === 'gmail') {
      setSmtpForm(prev => ({
        ...prev,
        preset: 'gmail',
        host: 'smtp.gmail.com',
        port: 587,
        secure: false
      }))
    } else if (preset === 'outlook') {
      setSmtpForm(prev => ({
        ...prev,
        preset: 'outlook',
        host: 'smtp.office365.com',
        port: 587,
        secure: false
      }))
    } else {
      setSmtpForm(prev => ({
        ...prev,
        preset: 'custom'
      }))
    }
  }

  const [generatingTestAccount, setGeneratingTestAccount] = useState(false)

  const handleGenerateTestAccount = async () => {
    setGeneratingTestAccount(true)
    setSmtpTestResult(null)
    try {
      const res = await fetch('http://localhost:5000/api/admin/email-config/generate-test-account', {
        method: 'POST',
        headers: getAuthHeaders(true)
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to generate test account')
      }
      setEmailConfig(data.config)
      setSmtpForm({
        preset: 'custom',
        host: data.account.smtp.host,
        port: data.account.smtp.port,
        secure: Boolean(data.account.smtp.secure),
        user: data.account.user,
        password: data.account.pass,
        from: data.account.user,
        fromName: 'OQES Exam Platform (Ethereal Test)'
      })
      setSmtpTestResult({
        success: true,
        msg: `✅ Free Ethereal test inbox activated! User: "${data.account.user}". You can now send test emails immediately without Google setup!`
      })
      notify('Free test SMTP account created and active!')
      addAuditLog('email', '🧪', 'Test Email Account Generated', `Active test inbox: ${data.account.user}`)
      fetchAllAdminData()
    } catch (err) {
      setSmtpTestResult({
        success: false,
        msg: `❌ ${err.message}`
      })
      notify(err.message, true)
    } finally {
      setGeneratingTestAccount(false)
    }
  }

  const handleTestSmtpConnection = async () => {
    if (!smtpForm.user.trim()) {
      notify('Please enter your SMTP Email Username', true)
      return
    }
    setSmtpTesting(true)
    setSmtpTestResult(null)
    try {
      const res = await fetch('http://localhost:5000/api/admin/email-config/verify', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          host: smtpForm.host,
          port: Number(smtpForm.port),
          secure: Boolean(smtpForm.secure),
          user: smtpForm.user.trim(),
          password: smtpForm.password
        })
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'SMTP Connection test failed')
      }
      setSmtpTestResult({
        success: true,
        msg: `✅ ${data.message || 'SMTP connection verified successfully!'}`
      })
      notify('SMTP Connection Verified Successfully!')
    } catch (err) {
      setSmtpTestResult({
        success: false,
        msg: `❌ ${err.message}`
      })
      notify(err.message, true)
    } finally {
      setSmtpTesting(false)
    }
  }

  const handleSaveSmtpConfig = async (e) => {
    if (e && e.preventDefault) e.preventDefault()
    if (!smtpForm.user.trim()) {
      notify('Please enter your SMTP Email Username', true)
      return
    }

    setSmtpSaving(true)
    setSmtpTestResult(null)
    try {
      const res = await fetch('http://localhost:5000/api/admin/email-config', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          host: smtpForm.host,
          port: Number(smtpForm.port),
          secure: Boolean(smtpForm.secure),
          user: smtpForm.user.trim(),
          password: smtpForm.password,
          from: smtpForm.from.trim() || smtpForm.user.trim(),
          fromName: smtpForm.fromName.trim() || 'OQES Online Quiz & Exam System',
          testConnection: false
        })
      })

      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to save SMTP configuration')
      }

      setEmailConfig(data.config)
      setSmtpTestResult({
        success: true,
        msg: '✅ SMTP Configuration successfully saved and activated in server!'
      })
      notify('Email settings saved and active!')
      addAuditLog('email', '⚙️', 'SMTP Settings Updated', `Configured host ${smtpForm.host} with user ${smtpForm.user}`)
      fetchAllAdminData()
    } catch (err) {
      setSmtpTestResult({
        success: false,
        msg: `❌ ${err.message}`
      })
      notify(err.message, true)
    } finally {
      setSmtpSaving(false)
    }
  }

  const handleSendTestEmail = async (e) => {
    e.preventDefault()
    if (!testEmailAddress.trim()) {
      notify('Please provide a valid recipient email address', true)
      return
    }

    setTestEmailLoading(true)
    setTestEmailFeedback(null)

    try {
      const res = await fetch('http://localhost:5000/api/admin/emails/test', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ recipientEmail: testEmailAddress.trim() })
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.message || 'Test email delivery failed')
      }

      setTestEmailFeedback({
        type: 'success',
        msg: `✅ Test email successfully delivered to ${testEmailAddress}! (Message ID: ${data.result?.messageId || 'delivered'})`,
        previewUrl: data.result?.previewUrl || null
      })
      notify(`Test email delivered to ${testEmailAddress}`)
      addAuditLog('email', '✉️', 'Test Email Sent', `Dispatched test email to ${testEmailAddress}`)
      fetchAllAdminData()
    } catch (err) {
      setTestEmailFeedback({
        type: 'error',
        msg: `❌ Delivery Error: ${err.message}`
      })
      notify(err.message, true)
    } finally {
      setTestEmailLoading(false)
    }
  }

  const handleRetryEmail = async (log) => {
    const id = log._id || log.id
    try {
      const res = await fetch(`http://localhost:5000/api/admin/emails/${id}/retry`, {
        method: 'POST',
        headers: getAuthHeaders(false)
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Retry failed')
      notify('Email retry initiated successfully!')
      addAuditLog('email', '🔁', 'Email Retried', `Retried email for ${log.recipientEmail}`)
      fetchAllAdminData()
    } catch (err) {
      notify(err.message, true)
    }
  }

  // ==========================================
  // FILTERED DATA COMPUTATIONS
  // ==========================================
  const uniqueSubjects = useMemo(() => {
    const set = new Set()
    quizzes.forEach(q => { if (q.subject) set.add(q.subject) })
    return Array.from(set)
  }, [quizzes])

  const filteredQuizzes = useMemo(() => {
    return quizzes.filter(q => {
      const matchesSearch = !quizSearch ||
        q.title.toLowerCase().includes(quizSearch.toLowerCase()) ||
        (q.subject && q.subject.toLowerCase().includes(quizSearch.toLowerCase())) ||
        (q.category && q.category.toLowerCase().includes(quizSearch.toLowerCase()))
      const matchesSubject = quizSubjectFilter === 'all' || q.subject === quizSubjectFilter || q.category === quizSubjectFilter
      const matchesStatus = quizStatusFilter === 'all' ||
        (quizStatusFilter === 'published' && q.published !== false) ||
        (quizStatusFilter === 'unpublished' && q.published === false)
      return matchesSearch && matchesSubject && matchesStatus
    })
  }, [quizzes, quizSearch, quizSubjectFilter, quizStatusFilter])

  const filteredUsers = useMemo(() => {
    const s = (userSearch || '').trim().toLowerCase()
    return users.filter(u => {
      if (!u) return false
      const name = (u.name || '').toLowerCase()
      const email = (u.email || '').toLowerCase()
      const matchesSearch = !s || name.includes(s) || email.includes(s)
      const matchesRole = userRoleFilter === 'all' || u.role === userRoleFilter
      return matchesSearch && matchesRole
    })
  }, [users, userSearch, userRoleFilter])

  const paginatedUsers = useMemo(() => {
    const start = (userPage - 1) * USERS_PER_PAGE
    return filteredUsers.slice(start, start + USERS_PER_PAGE)
  }, [filteredUsers, userPage])

  const filteredResults = useMemo(() => {
    return results.filter(r => {
      const matchesSearch = !resultSearch ||
        (r.userName && r.userName.toLowerCase().includes(resultSearch.toLowerCase())) ||
        (r.userEmail && r.userEmail.toLowerCase().includes(resultSearch.toLowerCase())) ||
        (r.quizTitle && r.quizTitle.toLowerCase().includes(resultSearch.toLowerCase()))
      const matchesPass = resultPassFilter === 'all' ||
        (resultPassFilter === 'pass' && (r.passed || r.score >= (r.passingMarks || 50))) ||
        (resultPassFilter === 'fail' && (!r.passed && r.score < (r.passingMarks || 50)))
      const matchesSubject = resultSubjectFilter === 'all' || r.subject === resultSubjectFilter
      return matchesSearch && matchesPass && matchesSubject
    })
  }, [results, resultSearch, resultPassFilter, resultSubjectFilter])

  const paginatedResults = useMemo(() => {
    const start = (resultPage - 1) * RESULTS_PER_PAGE
    return filteredResults.slice(start, start + RESULTS_PER_PAGE)
  }, [filteredResults, resultPage])

  const filteredQuestions = useMemo(() => {
    return questionsBank.filter(q => {
      const matchesSearch = !questionSearch ||
        q.question.toLowerCase().includes(questionSearch.toLowerCase()) ||
        q.quizTitle.toLowerCase().includes(questionSearch.toLowerCase())
      const matchesSubject = questionSubjectFilter === 'all' || q.subject === questionSubjectFilter || q.category === questionSubjectFilter
      return matchesSearch && matchesSubject
    })
  }, [questionsBank, questionSearch, questionSubjectFilter])

  const filteredEmailLogs = useMemo(() => {
    return emailLogs.filter(l => {
      const matchesSearch = !emailSearch ||
        l.recipientEmail.toLowerCase().includes(emailSearch.toLowerCase()) ||
        (l.quizTitle && l.quizTitle.toLowerCase().includes(emailSearch.toLowerCase())) ||
        (l.recipientName && l.recipientName.toLowerCase().includes(emailSearch.toLowerCase()))
      const matchesStatus = emailStatusFilter === 'all' || l.status === emailStatusFilter
      return matchesSearch && matchesStatus
    })
  }, [emailLogs, emailSearch, emailStatusFilter])

  const filteredCertificates = useMemo(() => {
    return certificates.filter(c => {
      const q = certSearch.toLowerCase().trim()
      const matchesSearch = !q ||
        (c.userName && c.userName.toLowerCase().includes(q)) ||
        (c.userEmail && c.userEmail.toLowerCase().includes(q)) ||
        (c.quizTitle && c.quizTitle.toLowerCase().includes(q)) ||
        (c.certificateId && c.certificateId.toLowerCase().includes(q))
      const matchesStatus = certStatusFilter === 'all' || c.emailStatus === certStatusFilter
      return matchesSearch && matchesStatus
    })
  }, [certificates, certSearch, certStatusFilter])

  const handleAdminGenerateAiQuiz = async (e) => {
    if (e) e.preventDefault()
    if (!adminAiTopic.trim()) {
      notify('Please enter a topic for AI quiz generation', true)
      return
    }
    setAdminAiGenerating(true)
    try {
      const count = Number(adminAiNumQuestions) || 5
      const generated = generateAiQuizForTopic({
        topic: adminAiTopic.trim(),
        eduLevel: 'Bachelor’s / Undergraduate',
        difficulty: adminAiDifficulty,
        numQuestions: count
      })

      const res = await fetch('http://localhost:5000/api/quizzes/generate', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          topic: adminAiTopic.trim(),
          title: `${adminAiTopic.trim()} Examination`,
          subject: adminAiSubject.trim() || generated.subject || adminAiTopic.trim(),
          category: adminAiSubject.trim() || generated.subject || adminAiTopic.trim(),
          difficulty: adminAiDifficulty,
          eduLevel: generated.eduLevel,
          numQuestions: generated.questions.length,
          timeLimit: generated.timeLimit || count * 60,
          passingMarks: Number(adminAiPassingMarks) || 50,
          instructions: adminAiInstructions.trim(),
          questions: generated.questions,
          isPublic: true,
          published: true,
          createdByRole: 'admin',
          createdByName: currentUser?.name || 'Administrator'
        })
      })
      const data = await res.json()
      if (res.ok && data.quiz) {
        notify(`Quiz "${data.quiz.title}" generated and published to User Panel successfully!`)
        addAuditLog('quiz', '🤖', 'AI Quiz Published', `Admin created and published "${data.quiz.title}"`)
        setShowAdminAiModal(false)
        setAdminAiTopic('')
        setAdminAiSubject('')
        setAdminAiInstructions('')
        fetchAllAdminData()
      } else {
        notify(data.message || 'Could not generate quiz', true)
      }
    } catch (err) {
      notify('Error generating AI quiz: ' + err.message, true)
    } finally {
      setAdminAiGenerating(false)
    }
  }

  const handleResendCertificateEmail = async (cert) => {
    const certId = cert.certificateId || cert._id
    setResendingEmailId(certId)
    try {
      const token = localStorage.getItem('oqes_token')
      const res = await fetch(`http://localhost:5000/api/admin/certificates/${certId}/resend`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      })
      const data = await res.json()
      if (res.ok && data.success) {
        notify(`Certificate email dispatched to ${cert.userEmail || 'user'}!`)
        addAuditLog('email', '✉️', 'Certificate Email Sent', `Sent certificate ${cert.certificateId} to ${cert.userEmail}`)
        fetchAllAdminData()
      } else {
        notify(data.message || 'Could not send certificate email', true)
      }
    } catch (err) {
      notify('Failed to resend email: ' + err.message, true)
    } finally {
      setResendingEmailId(null)
    }
  }

  // Category aggregations
  // --- Student Results Management Actions ---
  const handleDeleteResult = (result) => {
    const resultId = typeof result === 'object' ? (result._id || result.id) : result
    const label = typeof result === 'object'
      ? `${result.userName || 'Student'} — ${result.quizTitle || 'Quiz Result'}`
      : `Result ${resultId}`
    if (!resultId) return
    setDeleteConfirm({
      type: 'result',
      id: resultId,
      name: label,
      onConfirm: async () => {
        try {
          const res = await fetch(`http://localhost:5000/api/results/${resultId}`, {
            method: 'DELETE',
            headers: getAuthHeaders(false)
          })
          if (res.ok) {
            setResults(prev => prev.filter(r => (r._id || r.id) !== resultId))
            notify('Student result record deleted successfully.')
            addAuditLog('delete', '🗑️', 'Result Deleted', `Result record ${resultId} removed from database.`)
            setDeleteConfirm(null)
            fetchAllAdminData()
          } else {
            notify('Failed to delete student result from server.', true)
          }
        } catch (err) {
          notify(err.message, true)
        }
      }
    })
  }

  const handleResendResultEmail = async (result) => {
    const resId = result._id || result.id
    const targetEmail = result.userEmail || prompt('Enter recipient student email:', '')
    if (!targetEmail) return
    try {
      setResendingEmailId(resId)
      const res = await fetch('http://localhost:5000/api/results/send-email', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ email: targetEmail, resultId: resId, resultData: result })
      })
      const data = await res.json()
      if (res.ok && data.success) {
        notify(`Result & Certificate email successfully sent to ${targetEmail}!`)
        setResults(prev => prev.map(r => ((r._id || r.id) === resId ? { ...r, emailStatus: 'sent', userEmail: targetEmail } : r)))
        addAuditLog('email', '✉️', 'Result Email Sent', `Dispatched result to ${targetEmail}`)
        fetchAllAdminData()
      } else {
        notify(data.message || 'Failed to dispatch email.', true)
      }
    } catch (err) {
      notify(err.message, true)
    } finally {
      setResendingEmailId(null)
    }
  }

  const handleDownloadResultCertificate = (result) => {
    downloadCertificatePdf({
      candidateName: result.userName || 'Student Candidate',
      quizTitle: result.quizTitle || 'Academic Assessment',
      score: result.score,
      grade: result.grade,
      accuracy: result.accuracy || result.score,
      subject: result.subject || 'General Knowledge',
      dateStr: result.createdAt || result.date || new Date().toISOString(),
      certId: result.certificateId || ('OQES-CERT-' + String(result._id || result.id || 'VERIFIED').slice(-8).toUpperCase())
    })
    notify('Certificate download initiated.')
  }

  const handleExportResultsCSV = () => {
    if (!filteredResults || filteredResults.length === 0) {
      notify('No student results available to export.', true)
      return
    }
    const headers = ['Candidate Name', 'Email', 'Quiz Title', 'Subject', 'Score (%)', 'Grade', 'Correct', 'Total', 'Time (s)', 'Outcome', 'Attempt Date & Time', 'Email Status']
    const rows = filteredResults.map(r => [
      `"${(r.userName || '').replace(/"/g, '""')}"`,
      `"${(r.userEmail || '').replace(/"/g, '""')}"`,
      `"${(r.quizTitle || '').replace(/"/g, '""')}"`,
      `"${(r.subject || '').replace(/"/g, '""')}"`,
      r.score || 0,
      r.grade || '—',
      r.correct || 0,
      r.total || 0,
      r.totalTime || 0,
      (r.passed || r.score >= (r.passingMarks || 50)) ? 'PASS' : 'FAIL',
      `"${r.createdAt ? new Date(r.createdAt).toLocaleString() : (r.date || '—')}"`,
      r.emailStatus || 'not_sent'
    ])
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `oqes_student_results_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    notify('Student results exported to CSV.')
  }

  const handleExportResultsJSON = () => {
    if (!filteredResults || filteredResults.length === 0) {
      notify('No student results available to export.', true)
      return
    }
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(filteredResults, null, 2))
    const downloadAnchor = document.createElement('a')
    downloadAnchor.setAttribute('href', dataStr)
    downloadAnchor.setAttribute('download', `oqes_student_results_${new Date().toISOString().slice(0, 10)}.json`)
    document.body.appendChild(downloadAnchor)
    downloadAnchor.click()
    downloadAnchor.remove()
    notify('Student results exported to JSON.')
  }

  // Category aggregations from server and live quizzes
  const categoriesList = useMemo(() => {
    let list = []
    if (serverCategories && serverCategories.length > 0) {
      list = serverCategories
    } else {
      const map = {}
      quizzes.forEach(q => {
        const cat = q.category || q.subject || 'General'
        if (!map[cat]) {
          map[cat] = {
            name: cat,
            quizzesCount: 0,
            questionsCount: 0,
            difficulties: { Easy: 0, Medium: 0, Hard: 0 },
            totalAttempts: 0,
            avgScore: 0
          }
        }
        map[cat].quizzesCount++
        map[cat].questionsCount += (q.questions ? q.questions.length : 0)
        if (map[cat].difficulties[q.difficulty] !== undefined) {
          map[cat].difficulties[q.difficulty]++
        }
      })
      list = Object.values(map)
    }

    if (categorySearch.trim()) {
      const q = categorySearch.toLowerCase()
      list = list.filter(c => c.name.toLowerCase().includes(q))
    }
    return list
  }, [serverCategories, quizzes, categorySearch])

  return (
    <div className="admin-app-container">
      {/* ----------------------------------------------------
          SIDEBAR NAVIGATION
          ---------------------------------------------------- */}
      <aside className={`admin-saas-sidebar ${sidebarCollapsed ? 'collapsed' : ''} ${mobileMenuOpen ? 'mobile-open' : ''}`}>
        {/* Brand */}
        <div className="admin-sidebar-header">
          <div className="sidebar-brand-box">
            <div className="sidebar-brand-icon">
              <svg viewBox="0 0 100 100" width="22" height="22" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <circle cx="47" cy="46" r="22" stroke="white" strokeWidth="7" strokeOpacity="0.95"/>
                <line x1="63" y1="62" x2="74" y2="74" stroke="white" strokeWidth="7" strokeLinecap="round" strokeOpacity="0.95"/>
                <polyline points="37,46 44,54 58,38" fill="none" stroke="#06b6d4" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            {!sidebarCollapsed && (
              <div className="sidebar-brand-text">
                <span className="brand-main">OQES ADMIN</span>
                <span className="brand-sub">Exam System v3.0</span>
              </div>
            )}
          </div>
          <button
            className="sidebar-toggle-btn"
            onClick={() => setSidebarCollapsed(c => !c)}
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            aria-label="Toggle Sidebar"
          >
            {sidebarCollapsed ? '→' : '←'}
          </button>
        </div>

        {/* Navigation Categories */}
        <nav className="admin-sidebar-menu" aria-label="Admin Navigation">
          {!sidebarCollapsed && <span className="nav-group-title">MAIN</span>}

          <button
            id="admin-nav-dashboard"
            className={`admin-menu-item ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => { setActiveTab('overview'); setMobileMenuOpen(false) }}
          >
            <span className="menu-icon">📊</span>
            {!sidebarCollapsed && <span className="menu-label">Dashboard</span>}
          </button>

          <button
            id="admin-nav-quizzes"
            className={`admin-menu-item ${activeTab === 'quizzes' ? 'active' : ''}`}
            onClick={() => { setActiveTab('quizzes'); setMobileMenuOpen(false) }}
          >
            <span className="menu-icon">📝</span>
            {!sidebarCollapsed && (
              <>
                <span className="menu-label">Quiz Management</span>
                <span className="menu-count-badge">{quizzes.length}</span>
              </>
            )}
          </button>

          <button
            id="admin-nav-categories"
            className={`admin-menu-item ${activeTab === 'categories' ? 'active' : ''}`}
            onClick={() => { setActiveTab('categories'); setMobileMenuOpen(false) }}
          >
            <span className="menu-icon">📁</span>
            {!sidebarCollapsed && <span className="menu-label">Categories</span>}
          </button>

          <button
            id="admin-nav-questions"
            className={`admin-menu-item ${activeTab === 'questions' ? 'active' : ''}`}
            onClick={() => { setActiveTab('questions'); setMobileMenuOpen(false) }}
          >
            <span className="menu-icon">❓</span>
            {!sidebarCollapsed && (
              <>
                <span className="menu-label">Question Bank</span>
                <span className="menu-count-badge">{questionsBank.length}</span>
              </>
            )}
          </button>

          {!sidebarCollapsed && <span className="nav-group-title">USERS & RESULTS</span>}

          <button
            id="admin-nav-users"
            className={`admin-menu-item ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => { setActiveTab('users'); setMobileMenuOpen(false) }}
          >
            <span className="menu-icon">👥</span>
            {!sidebarCollapsed && (
              <>
                <span className="menu-label">Users Management</span>
                <span className="menu-count-badge">{users.length}</span>
              </>
            )}
          </button>

          <button
            id="admin-nav-results"
            className={`admin-menu-item ${activeTab === 'results' ? 'active' : ''}`}
            onClick={() => { setActiveTab('results'); setMobileMenuOpen(false) }}
          >
            <span className="menu-icon">📋</span>
            {!sidebarCollapsed && (
              <>
                <span className="menu-label">Quiz Results</span>
                <span className="menu-count-badge">{results.length}</span>
              </>
            )}
          </button>

          <button
            id="admin-nav-certificates"
            className={`admin-menu-item ${activeTab === 'certificates' ? 'active' : ''}`}
            onClick={() => { setActiveTab('certificates'); setMobileMenuOpen(false) }}
          >
            <span className="menu-icon">📜</span>
            {!sidebarCollapsed && (
              <>
                <span className="menu-label">Certificate Records</span>
                <span className="menu-count-badge">{certificates.length}</span>
              </>
            )}
          </button>

          <button
            id="admin-nav-leaderboard"
            className={`admin-menu-item ${activeTab === 'leaderboard' ? 'active' : ''}`}
            onClick={() => { setActiveTab('leaderboard'); setMobileMenuOpen(false) }}
          >
            <span className="menu-icon">🏆</span>
            {!sidebarCollapsed && <span className="menu-label">Leaderboard</span>}
          </button>

          <button
            id="admin-nav-spectate"
            className={`admin-menu-item ${activeTab === 'spectate' ? 'active' : ''}`}
            onClick={() => { setActiveTab('spectate'); setMobileMenuOpen(false) }}
            title="Open Live Student Camera Proctoring Wall"
          >
            <span className="menu-icon">🎥</span>
            {!sidebarCollapsed && (
              <>
                <span className="menu-label">Live Camera Activity</span>
                <span className="menu-count-badge" style={{ background: '#ef4444', color: '#fff' }}>LIVE</span>
              </>
            )}
          </button>

          {!sidebarCollapsed && <span className="nav-group-title">COMMUNICATION & SYSTEM</span>}

          <button
            id="admin-nav-email"
            className={`admin-menu-item ${activeTab === 'email' ? 'active' : ''}`}
            onClick={() => { setActiveTab('email'); setMobileMenuOpen(false) }}
          >
            <span className="menu-icon">✉️</span>
            {!sidebarCollapsed && (
              <>
                <span className="menu-label">Email System</span>
                {emailConfig?.configured ? (
                  <span className="menu-count-badge badge-success-chip">Active</span>
                ) : (
                  <span className="menu-count-badge badge-warning-chip">Config</span>
                )}
              </>
            )}
          </button>

          <button
            id="admin-nav-analytics"
            className={`admin-menu-item ${activeTab === 'analytics' ? 'active' : ''}`}
            onClick={() => { setActiveTab('analytics'); setMobileMenuOpen(false) }}
          >
            <span className="menu-icon">📈</span>
            {!sidebarCollapsed && <span className="menu-label">Analytics & Reports</span>}
          </button>

          <button
            id="admin-nav-system"
            className={`admin-menu-item ${activeTab === 'system' ? 'active' : ''}`}
            onClick={() => { setActiveTab('system'); setMobileMenuOpen(false) }}
          >
            <span className="menu-icon">🛡️</span>
            {!sidebarCollapsed && (
              <>
                <span className="menu-label">Access & Logs</span>
                {requests.length > 0 && <span className="menu-count-badge badge-danger-chip">{requests.length}</span>}
              </>
            )}
          </button>

          <button
            id="admin-nav-settings"
            className={`admin-menu-item ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => { setActiveTab('settings'); setMobileMenuOpen(false) }}
          >
            <span className="menu-icon">⚙️</span>
            {!sidebarCollapsed && <span className="menu-label">Settings & Profile</span>}
          </button>

          <button
            id="admin-sidebar-logout-btn"
            type="button"
            className="admin-menu-item"
            style={{ color: '#fda4af', marginTop: '12px', borderTop: '1px solid var(--clr-border-subtle)' }}
            onClick={handleAdminLogout}
            title="Sign out of Admin Console"
          >
            <span className="menu-icon">🚪</span>
            {!sidebarCollapsed && <span className="menu-label">Logout</span>}
          </button>
        </nav>

        {/* Admin Profile Footer */}
        <div className="admin-sidebar-profile-card">
          <div className="admin-profile-avatar">
            {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : 'A'}
          </div>
          {!sidebarCollapsed && (
            <>
              <div className="admin-profile-meta" style={{ flex: 1 }}>
                <div className="admin-profile-name">{currentUser?.name || 'Administrator'}</div>
                <div className="admin-profile-role">
                  <span className="role-dot" /> {currentUser?.isSuperAdmin ? 'Super Admin' : 'Admin'}
                </div>
              </div>
              <button
                type="button"
                className="btn-icon btn-icon-danger"
                onClick={handleAdminLogout}
                title="Logout"
                aria-label="Logout"
                style={{ flexShrink: 0 }}
              >
                🚪
              </button>
            </>
          )}
        </div>
      </aside>

      {/* ----------------------------------------------------
          MAIN CONTENT AREA
          ---------------------------------------------------- */}
      <div className="admin-main-viewport">
        {/* Top Navbar */}
        <header className="admin-topbar">
          <div className="topbar-left">
            <button
              className="topbar-mobile-toggle"
              onClick={() => setMobileMenuOpen(o => !o)}
              aria-label="Toggle Mobile Navigation"
            >
              ☰
            </button>
            <div className="topbar-breadcrumbs">
              <span className="crumb-root">Admin</span>
              <span className="crumb-sep">/</span>
              <span className="crumb-active">
                {activeTab === 'overview' && 'Dashboard Overview'}
                {activeTab === 'quizzes' && 'Quiz Management'}
                {activeTab === 'categories' && 'Categories & Subjects'}
                {activeTab === 'questions' && 'Question Bank'}
                {activeTab === 'users' && 'Users Management'}
                {activeTab === 'results' && 'Quiz Results & Performance'}
                {activeTab === 'certificates' && 'Certificate Records & Email Status'}
                {activeTab === 'leaderboard' && 'Academic Leaderboard'}
                {activeTab === 'email' && 'Email Management & Verification'}
                {activeTab === 'analytics' && 'Analytics & Performance Reports'}
                {activeTab === 'spectate' && 'Live Camera Proctoring Monitor'}
                {activeTab === 'system' && 'Access Requests & Audit Trail'}
                {activeTab === 'settings' && 'System Configuration & Profile'}
              </span>
            </div>
            <div className="topbar-status-badge">
              <span className="live-indicator-dot" />
              <span>{loading ? 'Syncing Database...' : `${dashboardData.dbSource || 'MongoDB'} Connected`}</span>
            </div>
          </div>

          <div className="topbar-right">
            <button
              className="theme-switch-btn"
              onClick={() => {
                const current = document.documentElement.getAttribute('data-theme') || 'dark'
                const next = current === 'dark' ? 'light' : 'dark'
                document.documentElement.setAttribute('data-theme', next)
                try { localStorage.setItem('oqes_theme', next) } catch { /* ignore */ }
              }}
              title="Toggle Dark and Light mode"
              style={{ marginRight: '6px' }}
            >
              <span className="theme-icon-indicator">🌓</span>
              <span>Theme</span>
            </button>

            <span className="topbar-clock">📅 {new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>

            {/* Quick Action Buttons */}
            <button
              id="topbar-create-quiz-btn"
              className="btn btn-sm btn-primary"
              onClick={() => {
                setEditingQuiz({
                  title: '',
                  subject: 'Computer Science',
                  category: 'Computer Science',
                  difficulty: 'Medium',
                  eduLevel: 'Bachelor’s / Undergraduate',
                  timeLimit: 300,
                  passingMarks: 50,
                  totalMarks: 100,
                  published: true,
                  questions: [
                    {
                      question: '',
                      options: ['', '', '', ''],
                      correct: 0,
                      explanation: '',
                      marks: 1
                    }
                  ]
                })
                setShowQuizEditModal(true)
              }}
            >
              ➕ Create Quiz
            </button>

            <button
              id="topbar-add-question-btn"
              className="btn btn-sm btn-cyan"
              onClick={() => {
                setEditingQuestion({
                  quizId: quizzes[0]?._id || quizzes[0]?.id || '',
                  question: '',
                  options: ['', '', '', ''],
                  correct: 0,
                  explanation: '',
                  marks: 1
                })
                setShowQuestionModal(true)
              }}
            >
              ❓ Add Question
            </button>

            <button
              id="topbar-test-email-btn"
              className="btn btn-sm btn-outline"
              onClick={() => setShowTestEmailModal(true)}
              title="Verify Email Delivery"
            >
              ✉️ Test Email
            </button>

            <button
              className="btn btn-sm btn-ghost"
              onClick={fetchAllAdminData}
              title="Refresh Data"
            >
              🔄
            </button>

            {/* User Profile Dropdown Pill */}
            <div className="topbar-profile-pill" onClick={() => setShowSettingsModal(true)} title="View Admin Profile & Settings">
              <div className="pill-avatar">
                {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : 'A'}
              </div>
              <span className="pill-name">{currentUser?.name?.split(' ')[0] || 'Admin'}</span>
            </div>

            <button
              id="admin-topbar-logout-btn"
              type="button"
              className="btn btn-sm btn-outline"
              onClick={handleAdminLogout}
              title="Sign out of Admin Session"
              style={{ borderColor: 'rgba(244, 63, 94, 0.45)', color: '#fda4af', fontWeight: 600 }}
            >
              🚪 Logout
            </button>
          </div>
        </header>

        {/* Global Notifications */}
        {message && (
          <div className="admin-banner banner-success">
            <span>✅ {message}</span>
            <button onClick={() => setMessage('')}>×</button>
          </div>
        )}
        {error && (
          <div className="admin-banner banner-danger">
            <span>⚠️ {error}</span>
            <button onClick={() => setError('')}>×</button>
          </div>
        )}

        {/* Content Body */}
        <div className="admin-content-scroll">
          {/* ====================================================
              1. DASHBOARD TAB
              ==================================================== */}
          {activeTab === 'overview' && (
            <div className="admin-tab-view anim-fadeIn">
              {/* Header Title */}
              <div className="view-title-bar">
                <div>
                  <h1 className="view-heading">Platform Telemetry & Dashboard</h1>
                  <p className="view-sub">Real-time database metrics, examination trends, and operational health</p>
                </div>
              </div>

              {/* KPI Cards */}
              <div className="kpi-grid">
                <div className="kpi-card" onClick={() => setActiveTab('users')}>
                  <div className="kpi-icon-box kpi-purple">👥</div>
                  <div className="kpi-data">
                    <span className="kpi-label">Registered Students</span>
                    <span className="kpi-value">{dashboardData.stats.totalUsers}</span>
                    <span className="kpi-hint">Active accounts</span>
                  </div>
                </div>

                <div className="kpi-card" onClick={() => setActiveTab('quizzes')}>
                  <div className="kpi-icon-box kpi-indigo">📝</div>
                  <div className="kpi-data">
                    <span className="kpi-label">Available Quizzes</span>
                    <span className="kpi-value">{dashboardData.stats.totalQuizzes}</span>
                    <span className="kpi-hint">{dashboardData.stats.totalQuestions} questions in bank</span>
                  </div>
                </div>

                <div className="kpi-card" onClick={() => setActiveTab('results')}>
                  <div className="kpi-icon-box kpi-cyan">📋</div>
                  <div className="kpi-data">
                    <span className="kpi-label">Completed Attempts</span>
                    <span className="kpi-value">{dashboardData.stats.totalAttempts}</span>
                    <span className="kpi-hint">Total examinations taken</span>
                  </div>
                </div>

                <div className="kpi-card" onClick={() => setActiveTab('analytics')}>
                  <div className="kpi-icon-box kpi-emerald">🎯</div>
                  <div className="kpi-data">
                    <span className="kpi-label">Average Performance</span>
                    <span className="kpi-value">{dashboardData.stats.avgScore}%</span>
                    <span className="kpi-hint">{dashboardData.stats.passRate}% pass rate</span>
                  </div>
                </div>

                <div className="kpi-card" onClick={() => setActiveTab('email')}>
                  <div className="kpi-icon-box kpi-amber">✉️</div>
                  <div className="kpi-data">
                    <span className="kpi-label">Result Emails Dispatched</span>
                    <span className="kpi-value">{dashboardData.emailStats?.sent || 0}</span>
                    <span className="kpi-hint">
                      {dashboardData.emailStats?.failed ? `${dashboardData.emailStats.failed} failed` : 'Auto result delivery'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Charts & Trends Row */}
              <div className="charts-row">
                <div className="chart-card flex-2">
                  <div className="card-header">
                    <h3 className="card-title">📈 Quiz Attempts Trend (Last 7 Days)</h3>
                    <span className="card-badge">Real-time Submissions</span>
                  </div>
                  <div className="chart-body">
                    {dashboardData.attemptsTrend && dashboardData.attemptsTrend.length > 0 ? (
                      <div className="trend-bar-chart">
                        {dashboardData.attemptsTrend.map((item, idx) => {
                          const maxCount = Math.max(...dashboardData.attemptsTrend.map(t => t.count), 5)
                          const heightPct = Math.max(12, Math.round((item.count / maxCount) * 100))
                          return (
                            <div key={idx} className="trend-col">
                              <span className="trend-count">{item.count}</span>
                              <div className="trend-bar-wrap">
                                <div className="trend-bar-fill" style={{ height: `${heightPct}%` }} />
                              </div>
                              <span className="trend-label">{item.day}</span>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <div className="empty-chart-state">
                        <span>📊 No examination attempts recorded in this timeframe.</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="chart-card flex-1">
                  <div className="card-header">
                    <h3 className="card-title">🔥 Most Popular Quizzes</h3>
                    <button className="card-action-link" onClick={() => setActiveTab('quizzes')}>View All</button>
                  </div>
                  <div className="popular-list">
                    {dashboardData.popularQuizzes && dashboardData.popularQuizzes.length > 0 ? (
                      dashboardData.popularQuizzes.map((pq, idx) => (
                        <div key={idx} className="popular-item">
                          <div className="popular-rank">#{idx + 1}</div>
                          <div className="popular-info">
                            <span className="popular-title">{pq.title}</span>
                            <span className="popular-meta">{pq.subject} • Avg {pq.avgScore}%</span>
                          </div>
                          <span className="popular-badge">{pq.attempts} attempts</span>
                        </div>
                      ))
                    ) : (
                      <div className="empty-sub-state">
                        <span>No quiz participation records available yet.</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Recent Activity Section */}
              <div className="recent-activity-row">
                {/* Recent Completed Quizzes */}
                <div className="activity-card flex-1">
                  <div className="card-header">
                    <h3 className="card-title">🕒 Recently Completed Quizzes</h3>
                    <button className="card-action-link" onClick={() => setActiveTab('results')}>All Results</button>
                  </div>
                  <div className="table-responsive">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Quiz</th>
                          <th>Score</th>
                          <th>Status</th>
                          <th>Email</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboardData.recentAttempts && dashboardData.recentAttempts.length > 0 ? (
                          dashboardData.recentAttempts.map((ra, idx) => (
                            <tr key={idx} onClick={() => setSelectedResultDetail(ra)} className="clickable-row">
                              <td>
                                <div className="user-cell">
                                  <span className="user-cell-name">{ra.userName}</span>
                                  <span className="user-cell-email">{ra.userEmail || 'No email'}</span>
                                </div>
                              </td>
                              <td className="bold-cell">{ra.quizTitle}</td>
                              <td>
                                <span className={`score-badge ${ra.score >= 75 ? 'badge-good' : ra.score >= 50 ? 'badge-avg' : 'badge-poor'}`}>
                                  {ra.score}%
                                </span>
                              </td>
                              <td>
                                <span className={`status-pill ${ra.passed || ra.score >= (ra.passingMarks || 50) ? 'pill-pass' : 'pill-fail'}`}>
                                  {ra.passed || ra.score >= (ra.passingMarks || 50) ? 'PASS' : 'FAIL'}
                                </span>
                              </td>
                              <td>
                                <span className={`email-chip ${ra.emailStatus === 'sent' ? 'chip-sent' : ra.emailStatus === 'failed' ? 'chip-failed' : 'chip-skipped'}`}>
                                  {ra.emailStatus === 'sent' ? '✉️ Sent' : ra.emailStatus === 'failed' ? '❌ Failed' : '—'}
                                </span>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan="5" className="empty-cell">No completed attempts recorded yet.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Recent Registrations & Live Audit */}
                <div className="activity-card flex-1">
                  <div className="card-header">
                    <h3 className="card-title">📜 System Audit & Live Activity</h3>
                    <button className="card-action-link" onClick={() => setActiveTab('system')}>Full Log</button>
                  </div>
                  <div className="audit-feed">
                    {auditLogs.length === 0 ? (
                      <p style={{ color: 'var(--text-muted, #94a3b8)', padding: '16px', textAlign: 'center', fontSize: '0.875rem' }}>
                        No audit activities recorded yet.
                      </p>
                    ) : (
                      auditLogs.slice(0, 5).map(log => (
                        <div key={log.id} className="audit-item">
                          <div className="audit-icon">{log.icon}</div>
                          <div className="audit-details">
                            <div className="audit-title-row">
                              <span className="audit-title">{log.title}</span>
                              <span className="audit-time">{log.time}</span>
                            </div>
                            <p className="audit-desc">{log.desc}</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ====================================================
              2. QUIZ MANAGEMENT TAB
              ==================================================== */}
          {activeTab === 'quizzes' && (
            <div className="admin-tab-view anim-fadeIn">
              <div className="view-title-bar">
                <div>
                  <h1 className="view-heading">Quiz Master Management</h1>
                  <p className="view-sub">Create, edit, publish, preview, and configure academic quizzes and examinations</p>
                </div>
                <div className="view-title-actions">
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      setEditingQuiz({
                        title: '',
                        subject: 'Computer Science',
                        category: 'Computer Science',
                        difficulty: 'Medium',
                        eduLevel: 'Bachelor’s / Undergraduate',
                        timeLimit: 300,
                        passingMarks: 50,
                        totalMarks: 100,
                        published: true,
                        isPublic: true,
                        instructions: '',
                        questions: [
                          {
                            question: '',
                            options: ['', '', '', ''],
                            correct: 0,
                            explanation: '',
                            marks: 1
                          }
                        ]
                      })
                      setShowQuizEditModal(true)
                    }}
                  >
                    ➕ New Quiz
                  </button>
                  <button
                    className="btn btn-outline"
                    onClick={() => setShowAdminAiModal(true)}
                    style={{ background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.2), rgba(6, 182, 212, 0.2))', border: '1px solid rgba(139, 92, 246, 0.4)' }}
                  >
                    🤖 AI Quiz Generator
                  </button>
                </div>
              </div>

              {/* Filter Bar */}
              <div className="filter-controls-bar">
                <div className="search-input-wrap">
                  <span className="search-icon">🔍</span>
                  <input
                    type="text"
                    placeholder="Search quizzes by title or subject..."
                    value={quizSearch}
                    onChange={e => setQuizSearch(e.target.value)}
                    className="filter-search-field"
                  />
                </div>
                <select
                  value={quizSubjectFilter}
                  onChange={e => setQuizSubjectFilter(e.target.value)}
                  className="filter-dropdown"
                >
                  <option value="all">All Subjects</option>
                  {uniqueSubjects.map((s, i) => (
                    <option key={i} value={s}>{s}</option>
                  ))}
                </select>
                <select
                  value={quizStatusFilter}
                  onChange={e => setQuizStatusFilter(e.target.value)}
                  className="filter-dropdown"
                >
                  <option value="all">All Visibility</option>
                  <option value="published">Live Published</option>
                  <option value="unpublished">Draft / Unpublished</option>
                </select>
              </div>

              {/* Quizzes Table */}
              <div className="card-container">
                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Quiz Title</th>
                        <th>Subject / Category</th>
                        <th>Difficulty</th>
                        <th>Questions</th>
                        <th>Time Limit</th>
                        <th>Pass Mark</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredQuizzes.length > 0 ? (
                        filteredQuizzes.map(quiz => {
                          const id = quiz._id || quiz.id
                          return (
                            <tr key={id}>
                              <td>
                                <div className="quiz-title-cell">
                                  <strong>{quiz.title}</strong>
                                  <span className="meta-text">{quiz.eduLevel || 'Undergraduate'}</span>
                                </div>
                              </td>
                              <td>
                                <span className="subject-tag">{quiz.subject}</span>
                              </td>
                              <td>
                                <span className={`diff-chip diff-${(quiz.difficulty || 'medium').toLowerCase()}`}>
                                  {quiz.difficulty}
                                </span>
                              </td>
                              <td>{quiz.questions ? quiz.questions.length : quiz.numQuestions || 0} Qs</td>
                              <td>{Math.floor((quiz.timeLimit || 300) / 60)} mins</td>
                              <td>{quiz.passingMarks || 50}%</td>
                              <td>
                                <button
                                  className={`publish-toggle-btn ${quiz.published !== false ? 'published' : 'draft'}`}
                                  onClick={() => handleTogglePublish(quiz)}
                                  title="Click to toggle publish status"
                                >
                                  {quiz.published !== false ? '● Live' : '○ Draft'}
                                </button>
                              </td>
                              <td>
                                <div className="action-buttons-cell">
                                  <button
                                    className="btn-icon"
                                    onClick={() => setPreviewQuiz(quiz)}
                                    title="Preview Quiz Questions"
                                  >
                                    👁️
                                  </button>
                                  <button
                                    className="btn-icon"
                                    onClick={() => {
                                      setEditingQuiz(JSON.parse(JSON.stringify(quiz)))
                                      setShowQuizEditModal(true)
                                    }}
                                    title="Edit Quiz"
                                  >
                                    ✏️
                                  </button>
                                  <button
                                    className="btn-icon btn-icon-danger"
                                    onClick={() => {
                                      setDeleteConfirm({
                                        type: 'quiz',
                                        id,
                                        name: quiz.title,
                                        onConfirm: () => handleDeleteQuiz(quiz)
                                      })
                                    }}
                                    title="Delete Quiz"
                                  >
                                    🗑️
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })
                      ) : (
                        <tr>
                          <td colSpan="8" className="empty-cell">
                            No quizzes found matching your search criteria.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ====================================================
              3. CATEGORIES & SUBJECTS TAB
              ==================================================== */}
          {activeTab === 'categories' && (
            <div className="admin-tab-view anim-fadeIn">
              <div className="view-title-bar">
                <div>
                  <h1 className="view-heading">Academic Categories & Modules</h1>
                  <p className="view-sub">Manage subject groupings, question counts, difficulty breakdown, and curriculum organization</p>
                </div>
                <div className="view-title-actions">
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      setEditingQuiz({
                        title: '',
                        subject: '',
                        category: '',
                        timeLimit: 900,
                        eduLevel: 'Bachelor’s / Undergraduate',
                        totalMarks: 100,
                        passingMarks: 50,
                        difficulty: 'Medium',
                        published: true,
                        isPublic: true,
                        instructions: '',
                        questions: [
                          {
                            question: '',
                            options: ['', '', '', ''],
                            correct: 0,
                            explanation: '',
                            marks: 1
                          }
                        ]
                      })
                      setShowQuizEditModal(true)
                    }}
                  >
                    ➕ New Quiz in Subject
                  </button>
                </div>
              </div>

              {/* Category Search & Filter */}
              <div className="filter-controls-bar">
                <div className="search-input-wrap">
                  <span className="search-icon">🔍</span>
                  <input
                    type="text"
                    placeholder="Search academic categories, subjects, or modules..."
                    value={categorySearch}
                    onChange={e => setCategorySearch(e.target.value)}
                    className="filter-search-field"
                  />
                </div>
                {categorySearch && (
                  <button className="btn btn-outline btn-sm" onClick={() => setCategorySearch('')}>
                    ✕ Clear Filter
                  </button>
                )}
                <button className="btn btn-outline btn-sm" onClick={fetchAllAdminData}>
                  🔄 Sync Categories
                </button>
              </div>

              <div className="categories-grid">
                {categoriesList.length > 0 ? (
                  categoriesList.map((cat, idx) => (
                    <div key={idx} className="category-card">
                      <div className="category-card-header">
                        <div className="category-icon">📁</div>
                        <div>
                          <h3 className="category-title">{cat.name}</h3>
                          <span className="category-sub">
                            {cat.quizzesCount} Quizzes • {cat.questionsCount} Questions • {cat.totalAttempts || 0} Student Attempts
                          </span>
                        </div>
                      </div>

                      <div className="category-metrics-row" style={{ display: 'flex', gap: '8px', margin: '12px 0 8px', padding: '8px 12px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                        <div style={{ flex: 1, textAlign: 'center' }}>
                          <div style={{ fontSize: '11px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Attempts</div>
                          <div style={{ fontSize: '15px', fontWeight: 'bold', color: '#38bdf8' }}>{cat.totalAttempts || 0}</div>
                        </div>
                        <div style={{ width: '1px', background: 'rgba(255,255,255,0.08)' }} />
                        <div style={{ flex: 1, textAlign: 'center' }}>
                          <div style={{ fontSize: '11px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Avg Score</div>
                          <div style={{ fontSize: '15px', fontWeight: 'bold', color: (cat.avgScore || 0) >= 50 ? '#34d399' : '#fb7185' }}>
                            {cat.avgScore !== undefined && cat.totalAttempts > 0 ? `${cat.avgScore}%` : '—'}
                          </div>
                        </div>
                      </div>

                      <div className="category-diff-breakdown">
                        <div className="diff-stat">
                          <span className="diff-label">Easy</span>
                          <span className="diff-val">{cat.difficulties?.Easy || 0}</span>
                        </div>
                        <div className="diff-stat">
                          <span className="diff-label">Medium</span>
                          <span className="diff-val">{cat.difficulties?.Medium || 0}</span>
                        </div>
                        <div className="diff-stat">
                          <span className="diff-label">Hard</span>
                          <span className="diff-val">{cat.difficulties?.Hard || 0}</span>
                        </div>
                      </div>

                      <div className="category-card-actions" style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                        <button
                          className="btn btn-outline btn-sm"
                          style={{ flex: 1 }}
                          title={`Filter quizzes for ${cat.name}`}
                          onClick={() => {
                            setQuizSubjectFilter(cat.name)
                            setActiveTab('quizzes')
                          }}
                        >
                          📚 Quizzes ({cat.quizzesCount})
                        </button>
                        <button
                          className="btn btn-outline btn-sm"
                          style={{ flex: 1 }}
                          title={`Browse questions in ${cat.name}`}
                          onClick={() => {
                            setQuestionSubjectFilter(cat.name)
                            setActiveTab('questions')
                          }}
                        >
                          ❓ Questions ({cat.questionsCount})
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="empty-cell" style={{ gridColumn: '1 / -1', padding: '40px', textAlign: 'center' }}>
                    No categories found matching "{categorySearch}".
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ====================================================
              4. QUESTION BANK MANAGEMENT TAB
              ==================================================== */}
          {activeTab === 'questions' && (
            <div className="admin-tab-view anim-fadeIn">
              <div className="view-title-bar">
                <div>
                  <h1 className="view-heading">Question Bank Repository</h1>
                  <p className="view-sub">Create, edit, preview, and curate questions across all quizzes and subjects</p>
                </div>
                <div className="view-title-actions">
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      setEditingQuestion({
                        quizId: quizzes[0]?._id || quizzes[0]?.id || '',
                        question: '',
                        options: ['', '', '', ''],
                        correct: 0,
                        explanation: '',
                        marks: 1
                      })
                      setShowQuestionModal(true)
                    }}
                  >
                    ➕ Add Question
                  </button>
                </div>
              </div>

              {/* Filter Bar */}
              <div className="filter-controls-bar">
                <div className="search-input-wrap">
                  <span className="search-icon">🔍</span>
                  <input
                    type="text"
                    placeholder="Search question statements or quizzes..."
                    value={questionSearch}
                    onChange={e => setQuestionSearch(e.target.value)}
                    className="filter-search-field"
                  />
                </div>
                <select
                  value={questionSubjectFilter}
                  onChange={e => setQuestionSubjectFilter(e.target.value)}
                  className="filter-dropdown"
                >
                  <option value="all">All Subjects</option>
                  {uniqueSubjects.map((s, i) => (
                    <option key={i} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              {/* Questions List */}
              <div className="questions-bank-grid">
                {filteredQuestions.length > 0 ? (
                  filteredQuestions.map((qItem, idx) => (
                    <div key={idx} className="question-bank-card">
                      <div className="qb-card-header">
                        <span className="qb-subject-tag">{qItem.subject}</span>
                        <span className="qb-quiz-tag">From: {qItem.quizTitle}</span>
                        <span className="qb-marks-badge">{qItem.marks || 1} Mark</span>
                      </div>
                      <div className="qb-statement">
                        <strong>Q{qItem.questionIndex + 1}.</strong> {qItem.question}
                      </div>
                      <div className="qb-options-list">
                        {qItem.options.map((opt, oIdx) => (
                          <div
                            key={oIdx}
                            className={`qb-option-item ${oIdx === qItem.correct ? 'qb-correct' : ''}`}
                          >
                            <span className="qb-opt-letter">{String.fromCharCode(65 + oIdx)}.</span>
                            <span className="qb-opt-text">{opt}</span>
                            {oIdx === qItem.correct && <span className="qb-correct-badge">✓ Correct Key</span>}
                          </div>
                        ))}
                      </div>
                      {qItem.explanation && (
                        <div className="qb-explanation">
                          💡 <strong>Explanation:</strong> {qItem.explanation}
                        </div>
                      )}
                      <div className="qb-card-footer">
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => setPreviewQuestion(qItem)}
                        >
                          👁️ Preview
                        </button>
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            setEditingQuestion(JSON.parse(JSON.stringify(qItem)))
                            setShowQuestionModal(true)
                          }}
                        >
                          ✏️ Edit
                        </button>
                        <button
                          className="btn btn-outline btn-sm btn-danger-text"
                          onClick={() => {
                            setDeleteConfirm({
                              type: 'question',
                              id: qItem.id,
                              name: `Q${qItem.questionIndex + 1} from ${qItem.quizTitle}`,
                              onConfirm: () => handleDeleteQuestion(qItem)
                            })
                          }}
                        >
                          🗑️ Delete
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="empty-sub-state">
                    <span>No questions found matching your search.</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ====================================================
              5. USERS MANAGEMENT TAB
              ==================================================== */}
          {activeTab === 'users' && (
            <div className="admin-tab-view anim-fadeIn">
              <div className="view-title-bar">
                <div>
                  <h1 className="view-heading">User Directory & Authorization</h1>
                  <p className="view-sub">Manage registered student and instructor accounts, role escalation, and security access</p>
                </div>
                <div className="view-title-actions">
                  <button className="btn btn-primary" onClick={() => setShowAddUserModal(true)}>
                    ➕ Add User
                  </button>
                </div>
              </div>

              {/* Filters */}
              <div className="filter-controls-bar">
                <div className="search-input-wrap">
                  <span className="search-icon">🔍</span>
                  <input
                    type="text"
                    placeholder="Search by name or email address..."
                    value={userSearch}
                    onChange={e => { setUserSearch(e.target.value); setUserPage(1) }}
                    className="filter-search-field"
                  />
                </div>
                <select
                  value={userRoleFilter}
                  onChange={e => { setUserRoleFilter(e.target.value); setUserPage(1) }}
                  className="filter-dropdown"
                >
                  <option value="all">All Roles</option>
                  <option value="user">Students (Users)</option>
                  <option value="admin">Administrators</option>
                </select>
              </div>

              {/* Users Table */}
              <div className="card-container">
                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>User Name</th>
                        <th>Email Address</th>
                        <th>Role</th>
                        <th>Account Status</th>
                        <th>Registered Date</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedUsers.length > 0 ? (
                        paginatedUsers.map(user => {
                          const id = user._id || user.id
                          const displayName = user.name || user.email || 'User'
                          const initial = (displayName || 'U').charAt(0).toUpperCase()
                          return (
                            <tr key={id}>
                              <td>
                                <div className="user-name-cell">
                                  <div className="user-avatar-sm">
                                    {initial}
                                  </div>
                                  <div>
                                    <strong>{displayName}</strong>
                                    {user.isSuperAdmin && <span className="super-badge">Super Admin</span>}
                                    <div style={{ fontSize: '0.76rem', color: 'var(--clr-text-secondary)', marginTop: '2px' }}>
                                      {user.totalAttempts || user.quizCount ? (
                                        <span>📝 {user.totalAttempts || user.quizCount} Quizzes • Avg: {user.avgScore || 0}%</span>
                                      ) : (
                                        <span>No attempts yet</span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="meta-text">{user.email}</td>
                              <td>
                                <span className={`role-chip role-${user.role}`}>
                                  {user.role === 'admin' ? '👑 Admin' : '👤 Student'}
                                </span>
                              </td>
                              <td>
                                <span className="status-pill pill-active">
                                  ● {user.status || 'Active'}
                                </span>
                              </td>
                              <td className="meta-text">
                                {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'N/A'}
                              </td>
                              <td>
                                <div className="action-buttons-cell">
                                  <button
                                    className="btn-icon"
                                    onClick={() => setSelectedUserDetail(user)}
                                    title="View Profile Details"
                                  >
                                    👁️
                                  </button>
                                  <button
                                    className="btn-icon"
                                    onClick={() => handleOpenEditUser(user)}
                                    title="Edit User Details"
                                  >
                                    ✏️
                                  </button>
                                  <button
                                    className="btn-icon"
                                    onClick={() => handleToggleUserRole(user)}
                                    title={`Toggle role to ${user.role === 'admin' ? 'User' : 'Admin'}`}
                                  >
                                    🔄
                                  </button>
                                  {!user.isSuperAdmin && (
                                    <button
                                      className="btn-icon btn-icon-danger"
                                      onClick={() => {
                                        setDeleteConfirm({
                                          type: 'user',
                                          id,
                                          name: user.name,
                                          onConfirm: () => handleDeleteUser(user)
                                        })
                                      }}
                                      title="Delete User"
                                    >
                                      🗑️
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )
                        })
                      ) : (
                        <tr>
                          <td colSpan="6" className="empty-cell">
                            No users found matching your criteria.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {filteredUsers.length > USERS_PER_PAGE && (
                  <div className="pagination-bar">
                    <span className="pagination-info">
                      Showing {(userPage - 1) * USERS_PER_PAGE + 1} to {Math.min(userPage * USERS_PER_PAGE, filteredUsers.length)} of {filteredUsers.length} users
                    </span>
                    <div className="pagination-btns">
                      <button
                        className="btn btn-sm btn-outline"
                        disabled={userPage === 1}
                        onClick={() => setUserPage(p => p - 1)}
                      >
                        ← Prev
                      </button>
                      <span className="current-page-num">{userPage}</span>
                      <button
                        className="btn btn-sm btn-outline"
                        disabled={userPage * USERS_PER_PAGE >= filteredUsers.length}
                        onClick={() => setUserPage(p => p + 1)}
                      >
                        Next →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ====================================================
              6. QUIZ RESULTS & PERFORMANCE TAB
              ==================================================== */}
          {activeTab === 'results' && (
            <div className="admin-tab-view anim-fadeIn">
              <div className="view-title-bar">
                <div>
                  <h1 className="view-heading">Quiz Results & Attempt Records</h1>
                  <p className="view-sub">Inspect genuine student scores, pass/fail metrics, attempt timestamps, question breakdowns, and certificates</p>
                </div>
                <div className="view-title-actions" style={{ display: 'flex', gap: '8px' }}>
                  <button className="btn btn-outline btn-sm" onClick={handleExportResultsCSV}>
                    📥 Export CSV
                  </button>
                  <button className="btn btn-outline btn-sm" onClick={handleExportResultsJSON}>
                    📥 Export JSON
                  </button>
                  <button className="btn btn-outline btn-sm" onClick={fetchAllAdminData}>
                    🔄 Refresh
                  </button>
                </div>
              </div>

              {/* Filters */}
              <div className="filter-controls-bar">
                <div className="search-input-wrap">
                  <span className="search-icon">🔍</span>
                  <input
                    type="text"
                    placeholder="Search by student candidate, email, or quiz title..."
                    value={resultSearch}
                    onChange={e => { setResultSearch(e.target.value); setResultPage(1) }}
                    className="filter-search-field"
                  />
                </div>
                <select
                  value={resultPassFilter}
                  onChange={e => { setResultPassFilter(e.target.value); setResultPage(1) }}
                  className="filter-dropdown"
                >
                  <option value="all">All Outcomes</option>
                  <option value="pass">Passed Only</option>
                  <option value="fail">Failed Only</option>
                </select>
                <select
                  value={resultSubjectFilter}
                  onChange={e => { setResultSubjectFilter(e.target.value); setResultPage(1) }}
                  className="filter-dropdown"
                >
                  <option value="all">All Subjects</option>
                  {uniqueSubjects.map((s, i) => (
                    <option key={i} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              {/* Results Table */}
              <div className="card-container">
                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Student Candidate</th>
                        <th>Quiz Title</th>
                        <th>Score & Grade</th>
                        <th>Accuracy</th>
                        <th>Attempt Date & Time</th>
                        <th>Result</th>
                        <th>Email Status</th>
                        <th>Student Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedResults.length > 0 ? (
                        paginatedResults.map((r, idx) => {
                          const isPass = r.passed || r.score >= (r.passingMarks || 50)
                          return (
                            <tr key={idx}>
                              <td>
                                <div className="user-cell">
                                  <strong>{r.userName}</strong>
                                  <span className="user-cell-email">{r.userEmail || '—'}</span>
                                </div>
                              </td>
                              <td>
                                <div className="quiz-title-cell">
                                  <strong>{r.quizTitle}</strong>
                                  <span className="meta-text">{r.subject}</span>
                                </div>
                              </td>
                              <td>
                                <span className={`score-badge ${r.score >= 75 ? 'badge-good' : r.score >= 50 ? 'badge-avg' : 'badge-poor'}`}>
                                  {r.score}% • {r.grade || '—'}
                                </span>
                              </td>
                              <td>{r.correct} / {r.total} ({r.accuracy || r.score}%)</td>
                              <td>
                                <span className="meta-text" style={{ whiteSpace: 'nowrap', fontSize: '12px' }}>
                                  {r.createdAt ? new Date(r.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : (r.date || '—')}
                                </span>
                              </td>
                              <td>
                                <span className={`status-pill ${isPass ? 'pill-pass' : 'pill-fail'}`}>
                                  {isPass ? 'PASS' : 'FAIL'}
                                </span>
                              </td>
                              <td>
                                <span className={`email-chip ${r.emailStatus === 'sent' ? 'chip-sent' : r.emailStatus === 'failed' ? 'chip-failed' : 'chip-skipped'}`}>
                                  {r.emailStatus === 'sent' ? '✉️ Delivered' : r.emailStatus === 'failed' ? '❌ Failed' : '— Skipped'}
                                </span>
                              </td>
                              <td>
                                <div className="table-actions" style={{ display: 'flex', gap: '4px', flexWrap: 'nowrap' }}>
                                  <button
                                    className="btn btn-outline btn-sm"
                                    title="Review full student answers and details"
                                    onClick={() => setSelectedResultDetail(r)}
                                  >
                                    👁️
                                  </button>
                                  <button
                                    className="btn btn-outline btn-sm"
                                    title="Download Student Certificate PDF"
                                    onClick={() => handleDownloadResultCertificate(r)}
                                  >
                                    🎓
                                  </button>
                                  <button
                                    className="btn btn-outline btn-sm"
                                    title="Resend result and certificate email"
                                    disabled={resendingEmailId === (r._id || r.id)}
                                    onClick={() => handleResendResultEmail(r)}
                                  >
                                    {resendingEmailId === (r._id || r.id) ? '⏳' : '✉️'}
                                  </button>
                                  <button
                                    className="btn btn-outline btn-sm btn-danger"
                                    title="Permanently delete result record"
                                    onClick={() => handleDeleteResult(r)}
                                  >
                                    🗑️
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })
                      ) : (
                        <tr>
                          <td colSpan="8" className="empty-cell">
                            No quiz attempt results found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {filteredResults.length > RESULTS_PER_PAGE && (
                  <div className="pagination-bar">
                    <span className="pagination-info">
                      Showing {(resultPage - 1) * RESULTS_PER_PAGE + 1} to {Math.min(resultPage * RESULTS_PER_PAGE, filteredResults.length)} of {filteredResults.length} records
                    </span>
                    <div className="pagination-btns">
                      <button
                        className="btn btn-sm btn-outline"
                        disabled={resultPage === 1}
                        onClick={() => setResultPage(p => p - 1)}
                      >
                        ← Prev
                      </button>
                      <span className="current-page-num">{resultPage}</span>
                      <button
                        className="btn btn-sm btn-outline"
                        disabled={resultPage * RESULTS_PER_PAGE >= filteredResults.length}
                        onClick={() => setResultPage(p => p + 1)}
                      >
                        Next →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ====================================================
              6B. CERTIFICATE RECORDS TAB
              ==================================================== */}
          {activeTab === 'certificates' && (
            <div className="admin-tab-view anim-fadeIn">
              <div className="view-title-bar">
                <div>
                  <h1 className="view-heading">Academic Certificate Records</h1>
                  <p className="view-sub">All certificates issued to passed candidates, verification codes, and automated email dispatch status</p>
                </div>
                <div className="view-title-actions">
                  <button className="btn btn-outline btn-sm" onClick={fetchAllAdminData}>
                    🔄 Refresh Records
                  </button>
                </div>
              </div>

              {/* KPI Mini Row */}
              <div className="kpi-grid" style={{ marginBottom: '24px' }}>
                <div className="kpi-card">
                  <div className="kpi-icon-box kpi-amber">📜</div>
                  <div className="kpi-data">
                    <span className="kpi-label">Total Issued</span>
                    <span className="kpi-value">{certificates.length}</span>
                    <span className="kpi-hint">Passed candidate certificates</span>
                  </div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-icon-box kpi-emerald">✉️</div>
                  <div className="kpi-data">
                    <span className="kpi-label">Emails Delivered</span>
                    <span className="kpi-value">{certificates.filter(c => c.emailStatus === 'sent').length}</span>
                    <span className="kpi-hint">PDF attached in user inbox</span>
                  </div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-icon-box kpi-cyan">⏳</div>
                  <div className="kpi-data">
                    <span className="kpi-label">Pending / Retry</span>
                    <span className="kpi-value">{certificates.filter(c => c.emailStatus !== 'sent').length}</span>
                    <span className="kpi-hint">Available for instant retry</span>
                  </div>
                </div>
              </div>

              {/* Filter Controls */}
              <div className="filter-controls-bar">
                <div className="search-input-wrap">
                  <span className="search-icon">🔍</span>
                  <input
                    type="text"
                    placeholder="Search by student name, email, cert ID, or quiz title..."
                    value={certSearch}
                    onChange={e => setCertSearch(e.target.value)}
                    className="filter-search-field"
                  />
                </div>
                <select
                  value={certStatusFilter}
                  onChange={e => setCertStatusFilter(e.target.value)}
                  className="filter-dropdown"
                >
                  <option value="all">All Email Delivery Statuses</option>
                  <option value="sent">✉️ Delivered (Sent)</option>
                  <option value="pending">⏳ Pending Dispatch</option>
                  <option value="failed">❌ Delivery Failed</option>
                </select>
              </div>

              {/* Certificates Table */}
              <div className="card-container">
                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Certificate ID</th>
                        <th>Student Name & Email</th>
                        <th>Quiz Title & Subject</th>
                        <th>Score & Grade</th>
                        <th>Date Issued</th>
                        <th>Email Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCertificates.length > 0 ? (
                        filteredCertificates.map(cert => {
                          const cId = cert.certificateId || cert._id
                          return (
                            <tr key={cId}>
                              <td>
                                <strong style={{ color: '#fbbf24', fontFamily: 'monospace', fontSize: '0.85rem' }}>
                                  {cert.certificateId || `CERT-${cId.slice(-8).toUpperCase()}`}
                                </strong>
                              </td>
                              <td>
                                <div><strong>{cert.userName || 'Student'}</strong></div>
                                <span className="meta-text">{cert.userEmail || 'No email registered'}</span>
                              </td>
                              <td>
                                <div><strong>{cert.quizTitle}</strong></div>
                                <span className="subject-tag">{cert.subject || 'General'}</span>
                              </td>
                              <td>
                                <strong style={{ color: '#10b981' }}>{cert.score}%</strong>
                                <span className="badge badge-success" style={{ marginLeft: '6px' }}>{cert.grade || 'A'}</span>
                              </td>
                              <td style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                                {cert.issueDate ? new Date(cert.issueDate).toLocaleDateString() : 'Recent'}
                              </td>
                              <td>
                                <span className={`badge ${cert.emailStatus === 'sent' ? 'badge-success' : cert.emailStatus === 'failed' ? 'badge-danger' : 'badge-warning'}`}>
                                  {cert.emailStatus === 'sent' ? '✅ Sent' : cert.emailStatus === 'failed' ? '❌ Failed' : '⏳ Pending'}
                                </span>
                              </td>
                              <td>
                                <div className="action-buttons-cell">
                                  <button
                                    className="btn-icon"
                                    onClick={() => setPreviewCertificate(cert)}
                                    title="View Certificate"
                                  >
                                    👁️
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-icon"
                                    title="Download PDF"
                                    onClick={() => downloadCertificatePdf({
                                      candidateName: cert.userName || 'Candidate',
                                      quizTitle: cert.quizTitle || 'Academic Examination',
                                      score: cert.score,
                                      grade: cert.grade,
                                      accuracy: cert.accuracy,
                                      subject: cert.subject,
                                      certId: cId,
                                      dateStr: cert.issueDate || cert.createdAt
                                    })}
                                  >
                                    📥
                                  </button>
                                  <button
                                    className="btn-icon"
                                    onClick={() => handleResendCertificateEmail(cert)}
                                    title="Resend Certificate to Candidate Email"
                                    disabled={resendingEmailId === cId}
                                  >
                                    {resendingEmailId === cId ? '⏳' : '🔄'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })
                      ) : (
                        <tr>
                          <td colSpan="7" className="empty-cell">
                            No certificate records found matching your query.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ====================================================
              7. LEADERBOARD TAB
              ==================================================== */}
          {activeTab === 'leaderboard' && (
            <div className="admin-tab-view anim-fadeIn">
              <div className="view-title-bar">
                <div>
                  <h1 className="view-heading">Academic Leaderboard & Top Scorers</h1>
                  <p className="view-sub">Student rankings computed based on quiz completion volume, highest marks, and aggregate accuracy</p>
                </div>
              </div>

              {/* Leaderboard Filters */}
              <div className="filter-controls-bar">
                <select
                  value={leaderboardSubjectFilter}
                  onChange={e => handleFilterLeaderboard(e.target.value, leaderboardTimeframeFilter)}
                  className="filter-dropdown"
                >
                  <option value="all">All Subjects</option>
                  {uniqueSubjects.map((s, i) => (
                    <option key={i} value={s}>{s}</option>
                  ))}
                </select>
                <select
                  value={leaderboardTimeframeFilter}
                  onChange={e => handleFilterLeaderboard(leaderboardSubjectFilter, e.target.value)}
                  className="filter-dropdown"
                >
                  <option value="all">All Time</option>
                  <option value="today">Today</option>
                  <option value="week">This Week</option>
                  <option value="month">This Month</option>
                </select>
              </div>

              <div className="card-container">
                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Rank</th>
                        <th>Student Name</th>
                        <th>Quizzes Taken</th>
                        <th>Top Score</th>
                        <th>Average Score</th>
                        <th>Total Correct Qs</th>
                        <th>Award Badge</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leaderboard.length > 0 ? (
                        leaderboard.map((u, idx) => (
                          <tr key={idx} className={idx < 3 ? `top-rank-row rank-${idx + 1}` : ''}>
                            <td>
                              <span className={`rank-badge ${idx === 0 ? 'rank-gold' : idx === 1 ? 'rank-silver' : idx === 2 ? 'rank-bronze' : ''}`}>
                                #{u.rank || idx + 1}
                              </span>
                            </td>
                            <td>
                              <div className="user-cell">
                                <strong>{u.name}</strong>
                                <span className="user-cell-email">{u.email || '—'}</span>
                              </div>
                            </td>
                            <td>{u.attempts}</td>
                            <td><strong style={{ color: '#10b981' }}>{u.highestScore}%</strong></td>
                            <td>{u.avgScore}%</td>
                            <td>{u.totalCorrect}</td>
                            <td>
                              {idx === 0 && <span className="medal-tag gold">🥇 Valedictorian</span>}
                              {idx === 1 && <span className="medal-tag silver">🥈 High Distinction</span>}
                              {idx === 2 && <span className="medal-tag bronze">🥉 Honor Roll</span>}
                              {idx >= 3 && <span className="medal-tag standard">⭐ Scholar</span>}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="7" className="empty-cell">
                            No rankings available yet. Students will appear here once they complete quizzes.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ====================================================
              8. EMAIL MANAGEMENT TAB
              ==================================================== */}
          {activeTab === 'email' && (
            <div className="admin-tab-view anim-fadeIn">
              <div className="view-title-bar">
                <div>
                  <h1 className="view-heading">Automatic Email Management & Telemetry</h1>
                  <p className="view-sub">Monitor result email delivery logs, test SMTP connectivity, and retry failed transmissions</p>
                </div>
                <div className="view-title-actions">
                  <button className="btn btn-primary" onClick={() => setShowTestEmailModal(true)}>
                    ✉️ Send Test Email
                  </button>
                </div>
              </div>

              {/* Email Config Banner */}
              <div className={`email-config-banner ${emailConfig?.configured ? 'config-active' : 'config-warning'}`}>
                <div className="banner-icon-col">
                  {emailConfig?.configured ? '✅' : '⚠️'}
                </div>
                <div className="banner-info-col">
                  <h4 className="banner-title">
                    {emailConfig?.configured
                      ? 'Automatic Email Dispatch System Active'
                      : 'SMTP Email Service Requires Configuration'}
                  </h4>
                  <p className="banner-desc">
                    {emailConfig?.configured
                      ? `Transmitting quiz completion emails via ${emailConfig.host}:${emailConfig.port} from "${emailConfig.fromName}" (${emailConfig.userMasked}).`
                      : 'To automatically send result emails to students upon quiz submission, add your EMAIL_HOST, EMAIL_PORT, EMAIL_USER, and EMAIL_PASSWORD credentials to your .env file.'}
                  </p>
                </div>
                <div className="banner-action-col">
                  <button
                    className="btn btn-sm btn-outline"
                    onClick={() => {
                      setShowGmailHelp(true)
                      const el = document.getElementById('smtp-config-card')
                      if (el) el.scrollIntoView({ behavior: 'smooth' })
                    }}
                  >
                    {emailConfig?.configured ? '⚙️ Edit SMTP Settings' : '🚀 Configure SMTP Service'}
                  </button>
                </div>
              </div>

              {/* SMTP Server Configuration & Credentials Form */}
              <div id="smtp-config-card" className="card-container mb-4" style={{ border: '1px solid rgba(99, 102, 241, 0.3)', background: 'var(--clr-bg-surface)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                  <div>
                    <h3 className="card-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span>⚙️ SMTP Mail Server Settings & Verification</span>
                      <span className={`role-chip ${emailConfig?.configured ? 'role-admin' : 'role-user'}`} style={{ fontSize: '0.75rem', padding: '2px 8px' }}>
                        {emailConfig?.configured ? '🟢 Live SMTP Active' : '🟡 Simulated Test Mode'}
                      </span>
                    </h3>
                    <p className="meta-text mt-1" style={{ margin: '4px 0 0' }}>
                      Configure your email service (Gmail, Outlook, or Custom SMTP) to automatically deliver quiz results and PDF certificates to candidates.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => setShowGmailHelp(prev => !prev)}
                    style={{ border: '1px solid var(--clr-border-subtle)' }}
                  >
                    {showGmailHelp ? '▲ Hide Gmail Setup Guide' : '💡 Gmail App Password Guide'}
                  </button>
                </div>

                {showGmailHelp && (
                  <div className="admin-banner banner-info mb-3" style={{ background: 'rgba(99, 102, 241, 0.1)', border: '1px solid rgba(99, 102, 241, 0.3)', padding: '16px', borderRadius: '12px' }}>
                    <div style={{ fontWeight: '700', color: '#818cf8', marginBottom: '6px' }}>
                      🔑 Using Gmail? Google requires an App Password (not your regular login password):
                    </div>
                    <ol style={{ margin: '0 0 8px 18px', padding: 0, fontSize: '0.85rem', color: 'var(--clr-text-secondary)', lineHeight: '1.6' }}>
                      <li>Go to your <strong>Google Account Security</strong> settings (<a href="https://myaccount.google.com/security" target="_blank" rel="noreferrer" style={{ color: '#38bdf8' }}>myaccount.google.com/security</a>).</li>
                      <li>Ensure <strong>2-Step Verification</strong> is switched <strong>ON</strong>.</li>
                      <li>Open <strong>App passwords</strong> (<a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer" style={{ color: '#38bdf8' }}>myaccount.google.com/apppasswords</a>).</li>
                      <li>Enter an App name (e.g. <code>OQES Quiz Portal</code>) and click <strong>Create</strong>.</li>
                      <li>Copy the generated <strong>16-character code</strong> (e.g. <code>abcd efgh ijkl mnop</code>) and paste it into the <strong>Password</strong> field below.</li>
                    </ol>
                    <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                      ℹ️ Using your standard personal Google password will result in a <code>535-5.7.8 BadCredentials</code> error from Google SMTP.
                    </div>
                  </div>
                )}

                {/* Preset Selector */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--clr-text-secondary)' }}>
                    Quick Preset:
                  </span>
                  <button
                    type="button"
                    className={`btn btn-sm ${smtpForm.preset === 'gmail' ? 'btn-primary' : 'btn-ghost'}`}
                    style={smtpForm.preset !== 'gmail' ? { border: '1px solid var(--clr-border-subtle)' } : {}}
                    onClick={() => handleSmtpPresetChange('gmail')}
                  >
                    🔴 Gmail (Recommended)
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${smtpForm.preset === 'outlook' ? 'btn-primary' : 'btn-ghost'}`}
                    style={smtpForm.preset !== 'outlook' ? { border: '1px solid var(--clr-border-subtle)' } : {}}
                    onClick={() => handleSmtpPresetChange('outlook')}
                  >
                    🔵 Outlook / Office 365
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${smtpForm.preset === 'custom' ? 'btn-primary' : 'btn-ghost'}`}
                    style={smtpForm.preset !== 'custom' ? { border: '1px solid var(--clr-border-subtle)' } : {}}
                    onClick={() => handleSmtpPresetChange('custom')}
                  >
                    ⚙️ Custom SMTP
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    style={{ border: '1.5px dashed #10b981', color: '#10b981', fontWeight: 600 }}
                    disabled={generatingTestAccount}
                    onClick={handleGenerateTestAccount}
                    title="Automatically creates a free disposable SMTP test inbox with zero setup needed"
                  >
                    {generatingTestAccount ? '⏳ Generating Test Inbox...' : '🧪 1-Click Free Test Inbox (No Setup Needed)'}
                  </button>
                </div>

                <form onSubmit={handleSaveSmtpConfig}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '16px' }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label">SMTP Host *</label>
                      <input
                        type="text"
                        required
                        className="form-input"
                        placeholder="e.g. smtp.gmail.com"
                        value={smtpForm.host}
                        onChange={e => setSmtpForm(prev => ({ ...prev, host: e.target.value }))}
                      />
                    </div>

                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label">SMTP Port *</label>
                      <input
                        type="number"
                        required
                        className="form-input"
                        placeholder="587 or 465"
                        value={smtpForm.port}
                        onChange={e => setSmtpForm(prev => ({ ...prev, port: e.target.value }))}
                      />
                    </div>

                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label">Email User / Address *</label>
                      <input
                        type="email"
                        required
                        className="form-input"
                        placeholder="e.g. your_email@gmail.com"
                        value={smtpForm.user}
                        onChange={e => setSmtpForm(prev => ({ ...prev, user: e.target.value }))}
                      />
                    </div>

                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label">Password / Google App Password *</label>
                      <div style={{ position: 'relative' }}>
                        <input
                          type={showSmtpPassword ? 'text' : 'password'}
                          className="form-input"
                          style={{ paddingRight: '40px' }}
                          placeholder={emailConfig?.hasPassword ? '•••••••• (Saved - leave empty to keep)' : '16-character App Password'}
                          value={smtpForm.password}
                          onChange={e => setSmtpForm(prev => ({ ...prev, password: e.target.value }))}
                        />
                        <button
                          type="button"
                          onClick={() => setShowSmtpPassword(prev => !prev)}
                          style={{
                            position: 'absolute',
                            right: '10px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: 'var(--clr-text-muted)'
                          }}
                        >
                          {showSmtpPassword ? '👁️' : '🔒'}
                        </button>
                      </div>
                    </div>

                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label">Sender Email (From)</label>
                      <input
                        type="email"
                        className="form-input"
                        placeholder={smtpForm.user || 'no-reply@oqes.com'}
                        value={smtpForm.from}
                        onChange={e => setSmtpForm(prev => ({ ...prev, from: e.target.value }))}
                      />
                    </div>

                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label">Sender Display Name</label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="e.g. OQES Online Quiz & Exam System"
                        value={smtpForm.fromName}
                        onChange={e => setSmtpForm(prev => ({ ...prev, fromName: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                    <input
                      type="checkbox"
                      id="smtp-secure-toggle"
                      checked={smtpForm.secure}
                      onChange={e => setSmtpForm(prev => ({ ...prev, secure: e.target.checked }))}
                    />
                    <label htmlFor="smtp-secure-toggle" style={{ fontSize: '0.85rem', cursor: 'pointer', color: 'var(--clr-text-secondary)' }}>
                      Use SSL direct connection (typically port 465). For port 587 (TLS/STARTTLS), leave unchecked.
                    </label>
                  </div>

                  {smtpTestResult && (
                    <div className={`admin-banner ${smtpTestResult.success ? 'banner-success' : 'banner-danger'} mb-3`} style={{ padding: '12px 16px', borderRadius: '8px', fontSize: '0.88rem' }}>
                      {smtpTestResult.msg}
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={smtpSaving || smtpTesting}
                    >
                      {smtpSaving ? '💾 Saving Configuration...' : '💾 Save SMTP Settings'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      disabled={smtpSaving || smtpTesting}
                      onClick={handleTestSmtpConnection}
                    >
                      {smtpTesting ? '⏳ Testing Connection...' : '⚡ Test Connection'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ border: '1px solid var(--clr-border-subtle)' }}
                      onClick={() => setShowTestEmailModal(true)}
                    >
                      ✉️ Send Test Email
                    </button>
                  </div>
                </form>
              </div>

              {/* Email Delivery Statistics */}
              <div className="kpi-grid">
                <div className="kpi-card">
                  <div className="kpi-icon-box kpi-purple">✉️</div>
                  <div className="kpi-data">
                    <span className="kpi-label">Total Email Attempts</span>
                    <span className="kpi-value">{emailLogs.length}</span>
                    <span className="kpi-hint">All submission dispatches</span>
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-icon-box kpi-emerald">✅</div>
                  <div className="kpi-data">
                    <span className="kpi-label">Successfully Delivered</span>
                    <span className="kpi-value">{emailLogs.filter(l => l.status === 'sent').length}</span>
                    <span className="kpi-hint">Accepted by SMTP provider</span>
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-icon-box kpi-rose">❌</div>
                  <div className="kpi-data">
                    <span className="kpi-label">Failed Transmissions</span>
                    <span className="kpi-value">{emailLogs.filter(l => l.status === 'failed').length}</span>
                    <span className="kpi-hint">Eligible for safe retry</span>
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-icon-box kpi-amber">⚙️</div>
                  <div className="kpi-data">
                    <span className="kpi-label">Unconfigured Skips</span>
                    <span className="kpi-value">{emailLogs.filter(l => l.status === 'not_configured').length}</span>
                    <span className="kpi-hint">Pending SMTP configuration</span>
                  </div>
                </div>
              </div>

              {/* Filters */}
              <div className="filter-controls-bar">
                <div className="search-input-wrap">
                  <span className="search-icon">🔍</span>
                  <input
                    type="text"
                    placeholder="Search email logs by recipient, quiz title..."
                    value={emailSearch}
                    onChange={e => setEmailSearch(e.target.value)}
                    className="filter-search-field"
                  />
                </div>
                <select
                  value={emailStatusFilter}
                  onChange={e => setEmailStatusFilter(e.target.value)}
                  className="filter-dropdown"
                >
                  <option value="all">All Email Statuses</option>
                  <option value="sent">Delivered (Sent)</option>
                  <option value="failed">Failed Delivery</option>
                  <option value="not_configured">Not Configured</option>
                </select>
              </div>

              {/* Email Logs Table */}
              <div className="card-container">
                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Recipient Email</th>
                        <th>Student Name</th>
                        <th>Related Quiz</th>
                        <th>Score</th>
                        <th>Status</th>
                        <th>Attempts</th>
                        <th>Last Dispatched</th>
                        <th>Actions / Error</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEmailLogs.length > 0 ? (
                        filteredEmailLogs.map((log, idx) => (
                          <tr key={idx}>
                            <td><strong>{log.recipientEmail}</strong></td>
                            <td className="meta-text">{log.recipientName}</td>
                            <td>{log.quizTitle}</td>
                            <td><span className="score-badge badge-good">{log.score}%</span></td>
                            <td>
                              <span className={`email-chip ${log.status === 'sent' ? 'chip-sent' : log.status === 'failed' ? 'chip-failed' : 'chip-skipped'}`}>
                                {log.status === 'sent' && '✅ Accepted'}
                                {log.status === 'failed' && '❌ Failed'}
                                {log.status === 'not_configured' && '⚙️ Unconfigured'}
                              </span>
                            </td>
                            <td>{log.attemptCount || 1}</td>
                            <td className="meta-text">
                              {log.lastAttemptAt ? new Date(log.lastAttemptAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                            </td>
                            <td>
                              {log.status === 'failed' ? (
                                <button
                                  className="btn btn-sm btn-outline"
                                  onClick={() => handleRetryEmail(log)}
                                  title={log.error || 'Retry sending this result email'}
                                >
                                  🔁 Retry Delivery
                                </button>
                              ) : log.error ? (
                                <span className="meta-error-text" title={log.error}>
                                  {log.error.substring(0, 30)}...
                                </span>
                              ) : (
                                <span className="meta-text">—</span>
                              )}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="8" className="empty-cell">
                            No email activity logs recorded yet. Once students finish quizzes, outgoing emails will appear here.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ====================================================
              9. ANALYTICS & REPORTS TAB
              ==================================================== */}
          {activeTab === 'analytics' && (
            <div className="admin-tab-view anim-fadeIn">
              <div className="view-title-bar">
                <div>
                  <h1 className="view-heading">Performance Analytics & Academic Insights</h1>
                  <p className="view-sub">Aggregate grade distributions, subject pass rates, and candidate accuracy indices</p>
                </div>
              </div>

              <div className="analytics-grid">
                <div className="card-container flex-1">
                  <h3 className="card-title">🎯 Pass vs Fail Ratio</h3>
                  <div className="stat-progress-block">
                    <div className="stat-progress-labels">
                      <span>Passing Scores (≥50%)</span>
                      <strong>{dashboardData.stats.passRate}%</strong>
                    </div>
                    <div className="stat-progress-track">
                      <div className="stat-progress-fill fill-green" style={{ width: `${dashboardData.stats.passRate}%` }} />
                    </div>
                  </div>

                  <div className="stat-progress-block">
                    <div className="stat-progress-labels">
                      <span>High Distinction (≥75%)</span>
                      <strong>{Math.round((results.filter(r => r.score >= 75).length / (results.length || 1)) * 100)}%</strong>
                    </div>
                    <div className="stat-progress-track">
                      <div className="stat-progress-fill fill-purple" style={{ width: `${Math.round((results.filter(r => r.score >= 75).length / (results.length || 1)) * 100)}%` }} />
                    </div>
                  </div>

                  <div className="stat-progress-block">
                    <div className="stat-progress-labels">
                      <span>Average Response Accuracy</span>
                      <strong>{dashboardData.stats.avgScore}%</strong>
                    </div>
                    <div className="stat-progress-track">
                      <div className="stat-progress-fill fill-cyan" style={{ width: `${dashboardData.stats.avgScore}%` }} />
                    </div>
                  </div>
                </div>

                <div className="card-container flex-1">
                  <h3 className="card-title">📚 Subject Distribution Breakdown</h3>
                  <div className="subject-breakdown-list">
                    {categoriesList.map((cat, idx) => (
                      <div key={idx} className="subject-breakdown-item">
                        <div className="sb-name-col">
                          <strong>{cat.name}</strong>
                          <span className="meta-text">{cat.questionsCount} Questions</span>
                        </div>
                        <div className="sb-count-badge">
                          {cat.quizzesCount} Quizzes
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'spectate' && (
            <div className="admin-tab-view anim-fadeIn">
              <QuizSpectatePage
                currentUser={currentUser}
                navigate={() => setActiveTab('overview')}
              />
            </div>
          )}

          {/* ====================================================
              10. SYSTEM ACCESS & AUDIT LOGS TAB
              ==================================================== */}
          {activeTab === 'system' && (
            <div className="admin-tab-view anim-fadeIn">
              <div className="view-title-bar">
                <div>
                  <h1 className="view-heading">Security Clearance & System Activity</h1>
                  <p className="view-sub">Review pending administrator access applications and immutable audit events</p>
                </div>
              </div>

              {/* Pending Approvals */}
              <div className="card-container mb-4">
                <div className="card-header">
                  <h3 className="card-title">👑 Pending Administrator Access Requests</h3>
                  <span className="card-badge">{requests.length} Pending</span>
                </div>
                {requests.length > 0 ? (
                  <div className="table-responsive">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Candidate Name</th>
                          <th>Email Address</th>
                          <th>Requested Role</th>
                          <th>Application Date</th>
                          <th>Clearance Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {requests.map(req => {
                          const id = req._id || req.id
                          return (
                            <tr key={id}>
                              <td><strong>{req.name}</strong></td>
                              <td>{req.email}</td>
                              <td><span className="role-chip role-admin">👑 Administrator</span></td>
                              <td>{req.createdAt ? new Date(req.createdAt).toLocaleDateString() : 'Today'}</td>
                              <td>
                                <div className="action-buttons-cell">
                                  <button
                                    className="btn btn-sm btn-primary"
                                    onClick={() => handleApproveAdminRequest(id)}
                                  >
                                    ✓ Approve
                                  </button>
                                  <button
                                    className="btn btn-sm btn-outline btn-danger-text"
                                    onClick={() => handleRejectAdminRequest(id)}
                                  >
                                    ✕ Decline
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="empty-sub-state">
                    <span>✅ No pending admin requests. All administrator clearances are up to date.</span>
                  </div>
                )}
              </div>

              {/* Audit Stream */}
              <div className="card-container">
                <h3 className="card-title mb-3">📜 Complete Session Audit Trail</h3>
                <div className="audit-feed">
                  {auditLogs.length === 0 ? (
                    <p style={{ color: 'var(--text-muted, #94a3b8)', padding: '24px', textAlign: 'center', fontSize: '0.875rem' }}>
                      No session audit logs recorded yet.
                    </p>
                  ) : (
                    auditLogs.map(log => (
                      <div key={log.id} className="audit-item">
                        <div className="audit-icon">{log.icon}</div>
                        <div className="audit-details">
                          <div className="audit-title-row">
                            <span className="audit-title">{log.title}</span>
                            <span className="audit-time">{log.time}</span>
                          </div>
                          <p className="audit-desc">{log.desc}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ====================================================
              11. PROFILE & SETTINGS TAB
              ==================================================== */}
          {activeTab === 'settings' && (
            <div className="admin-tab-view anim-fadeIn">
              <div className="view-title-bar">
                <div>
                  <h1 className="view-heading">Settings & System Configuration</h1>
                  <p className="view-sub">Manage your administrative credentials, environment status, and email integration instructions</p>
                </div>
              </div>

              <div className="settings-grid">
                {/* Admin Profile Box */}
                <div className="card-container flex-1">
                  <h3 className="card-title">👤 Current Administrator Profile</h3>
                  <div className="profile-detail-card">
                    <div className="profile-avatar-large">
                      {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : 'A'}
                    </div>
                    <div>
                      <h2 className="profile-heading-name">{currentUser?.name || 'Main Administrator'}</h2>
                      <span className="profile-heading-role">
                        {currentUser?.isSuperAdmin ? '👑 Super Administrator (Full Clearance)' : '🛡️ Platform Administrator'}
                      </span>
                      <p className="meta-text mt-1">Email: {currentUser?.email || 'admin@oqes.com'}</p>
                    </div>
                  </div>
                  <div className="settings-info-list">
                    <div className="info-row">
                      <span className="info-label">Active Session:</span>
                      <span className="info-val">JWT Authenticated (7-day validity)</span>
                    </div>
                    <div className="info-row">
                      <span className="info-label">Security Role:</span>
                      <span className="info-val">{currentUser?.role || 'admin'}</span>
                    </div>
                    <div className="info-row">
                      <span className="info-label">Database Backend:</span>
                      <span className="info-val">{dashboardData.dbSource}</span>
                    </div>
                  </div>
                  <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      style={{ borderColor: 'rgba(244, 63, 94, 0.45)', color: '#fda4af', fontWeight: 600 }}
                      onClick={handleAdminLogout}
                    >
                      🚪 Logout from Admin Session
                    </button>
                  </div>
                </div>

                {/* Email Setup Card */}
                <div className="card-container flex-1">
                  <h3 className="card-title">✉️ Automatic Email & SMTP Integration</h3>
                  <p className="meta-text mb-3">
                    Quiz results and official certificates are automatically formatted as responsive HTML reports and dispatched to students upon quiz submission.
                  </p>

                  <div className="settings-info-list mb-3">
                    <div className="info-row">
                      <span className="info-label">Service Status:</span>
                      <span className="info-val">
                        {emailConfig?.configured ? '🟢 Live SMTP Active' : '🟡 Simulated Test Delivery'}
                      </span>
                    </div>
                    <div className="info-row">
                      <span className="info-label">SMTP Server:</span>
                      <span className="info-val">{emailConfig?.host || 'smtp.gmail.com'}:{emailConfig?.port || 587}</span>
                    </div>
                    <div className="info-row">
                      <span className="info-label">Sender Account:</span>
                      <span className="info-val">{emailConfig?.userMasked || 'Not configured'}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => setActiveTab('email')}
                    >
                      ⚙️ Manage SMTP Settings in Email Tab
                    </button>
                    <button
                      className="btn btn-outline btn-sm"
                      onClick={() => setShowTestEmailModal(true)}
                    >
                      ✉️ Send Test Verification Email
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ====================================================
          MODAL: ADD USER
          ==================================================== */}
      {showAddUserModal && (
        <div className="admin-modal-overlay" onClick={() => setShowAddUserModal(false)}>
          <div className="admin-modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">➕ Add New User</h3>
              <button className="modal-close-btn" onClick={() => setShowAddUserModal(false)}>×</button>
            </div>
            <form onSubmit={handleCreateUser} className="modal-form">
              <div className="form-group">
                <label className="form-label">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. John Doe"
                  value={newUserName}
                  onChange={e => setNewUserName(e.target.value)}
                  className="form-input"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Email Address</label>
                <input
                  type="email"
                  required
                  placeholder="e.g. student@university.edu"
                  value={newUserEmail}
                  onChange={e => setNewUserEmail(e.target.value)}
                  className="form-input"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Password</label>
                <input
                  type="password"
                  required
                  placeholder="Min 6 characters"
                  value={newUserPassword}
                  onChange={e => setNewUserPassword(e.target.value)}
                  className="form-input"
                />
              </div>
              <div className="form-group">
                <label className="form-label">System Role</label>
                <select
                  value={newUserRole}
                  onChange={e => setNewUserRole(e.target.value)}
                  className="form-input"
                >
                  <option value="user">Student (User)</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setShowAddUserModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: CREATE / EDIT QUIZ
          ==================================================== */}
      {showQuizEditModal && editingQuiz && (
        <div className="admin-modal-overlay" onClick={() => setShowQuizEditModal(false)}>
          <div className="admin-modal-card modal-large" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {editingQuiz._id || editingQuiz.id ? '✏️ Edit Quiz' : '➕ Create New Quiz'}
              </h3>
              <button className="modal-close-btn" onClick={() => setShowQuizEditModal(false)}>×</button>
            </div>
            <form onSubmit={handleSaveQuizModal} className="modal-form">
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Quiz Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Data Structures & Algorithms Mastery"
                    value={editingQuiz.title}
                    onChange={e => setEditingQuiz(prev => ({ ...prev, title: e.target.value }))}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Subject / Topic *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Computer Science"
                    value={editingQuiz.subject}
                    onChange={e => setEditingQuiz(prev => ({ ...prev, subject: e.target.value }))}
                    className="form-input"
                  />
                </div>
              </div>

              <div className="form-grid-3">
                <div className="form-group">
                  <label className="form-label">Category</label>
                  <input
                    type="text"
                    placeholder="Category name"
                    value={editingQuiz.category || ''}
                    onChange={e => setEditingQuiz(prev => ({ ...prev, category: e.target.value }))}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Difficulty</label>
                  <select
                    value={editingQuiz.difficulty}
                    onChange={e => setEditingQuiz(prev => ({ ...prev, difficulty: e.target.value }))}
                    className="form-input"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Education Level</label>
                  <select
                    value={editingQuiz.eduLevel}
                    onChange={e => setEditingQuiz(prev => ({ ...prev, eduLevel: e.target.value }))}
                    className="form-input"
                  >
                    <option value="High School">High School</option>
                    <option value="Bachelor’s / Undergraduate">Bachelor’s / Undergraduate</option>
                    <option value="Master’s / Graduate">Master’s / Graduate</option>
                  </select>
                </div>
              </div>

              <div className="form-grid-3">
                <div className="form-group">
                  <label className="form-label">Time Limit (Seconds)</label>
                  <input
                    type="number"
                    min="30"
                    value={editingQuiz.timeLimit || 300}
                    onChange={e => setEditingQuiz(prev => ({ ...prev, timeLimit: Number(e.target.value) }))}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Passing Marks (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={editingQuiz.passingMarks || 50}
                    onChange={e => setEditingQuiz(prev => ({ ...prev, passingMarks: Number(e.target.value) }))}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Publish Live Status</label>
                  <select
                    value={editingQuiz.published !== false ? 'true' : 'false'}
                    onChange={e => setEditingQuiz(prev => ({ ...prev, published: e.target.value === 'true' }))}
                    className="form-input"
                  >
                    <option value="true">Live (Published to Students)</option>
                    <option value="false">Draft (Hidden)</option>
                  </select>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '18px' }}>
                <label className="form-label">Quiz Instructions & Guidelines (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Ensure your camera is properly centered. Passing score is required for official certificate."
                  value={editingQuiz.instructions || ''}
                  onChange={e => setEditingQuiz(prev => ({ ...prev, instructions: e.target.value }))}
                  className="form-input"
                />
              </div>

              {/* Questions Section */}
              <div className="questions-form-block">
                <div className="section-head-flex">
                  <h4 className="section-sub-title">
                    Questions ({editingQuiz.questions?.length || 0})
                  </h4>
                  <button
                    type="button"
                    className="btn btn-sm btn-cyan"
                    onClick={() => {
                      const cur = editingQuiz.questions || []
                      setEditingQuiz(prev => ({
                        ...prev,
                        questions: [
                          ...cur,
                          {
                            question: `Question ${cur.length + 1}`,
                            options: ['Option A', 'Option B', 'Option C', 'Option D'],
                            correct: 0,
                            explanation: '',
                            marks: 1
                          }
                        ]
                      }))
                    }}
                  >
                    ➕ Add Question
                  </button>
                </div>

                <div className="quiz-questions-scroll">
                  {editingQuiz.questions?.map((q, qIdx) => (
                    <div key={qIdx} className="quiz-q-box">
                      <div className="q-box-header">
                        <strong>Question #{qIdx + 1}</strong>
                        {editingQuiz.questions.length > 1 && (
                          <button
                            type="button"
                            className="btn-text-danger"
                            onClick={() => {
                              const updated = editingQuiz.questions.filter((_, i) => i !== qIdx)
                              setEditingQuiz(prev => ({ ...prev, questions: updated }))
                            }}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        required
                        placeholder="Enter question statement..."
                        value={q.question}
                        onChange={e => {
                          const val = e.target.value
                          setEditingQuiz(prev => {
                            const qs = [...prev.questions]
                            qs[qIdx].question = val
                            return { ...prev, questions: qs }
                          })
                        }}
                        className="form-input mb-2"
                      />

                      <div className="options-grid">
                        {q.options?.map((opt, oIdx) => (
                          <div key={oIdx} className="opt-input-row">
                            <input
                              type="radio"
                              name={`correct_${qIdx}`}
                              checked={q.correct === oIdx}
                              onChange={() => {
                                setEditingQuiz(prev => {
                                  const qs = [...prev.questions]
                                  qs[qIdx].correct = oIdx
                                  return { ...prev, questions: qs }
                                })
                              }}
                              title="Mark as correct answer"
                            />
                            <input
                              type="text"
                              required
                              placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                              value={opt}
                              onChange={e => {
                                const val = e.target.value
                                setEditingQuiz(prev => {
                                  const qs = [...prev.questions]
                                  qs[qIdx].options[oIdx] = val
                                  return { ...prev, questions: qs }
                                })
                              }}
                              className="form-input form-input-sm"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="explanation-input-wrap mt-2">
                        <input
                          type="text"
                          placeholder="Explanation for correct answer (optional)..."
                          value={q.explanation || ''}
                          onChange={e => {
                            const val = e.target.value
                            setEditingQuiz(prev => {
                              const qs = [...prev.questions]
                              qs[qIdx].explanation = val
                              return { ...prev, questions: qs }
                            })
                          }}
                          className="form-input form-input-sm"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setShowQuizEditModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Quiz to Database
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: ADMIN AI QUIZ GENERATOR
          ==================================================== */}
      {showAdminAiModal && (
        <div className="admin-modal-overlay" onClick={() => setShowAdminAiModal(false)}>
          <div className="admin-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '640px' }}>
            <div className="modal-header">
              <h3 className="modal-title">🤖 AI Quiz Generator (Admin Mode)</h3>
              <button className="modal-close-btn" onClick={() => setShowAdminAiModal(false)}>×</button>
            </div>
            <form onSubmit={handleAdminGenerateAiQuiz} className="modal-form">
              <div className="form-group">
                <label className="form-label">Quiz Topic *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Distributed Systems, Quantum Computing, Machine Learning..."
                  value={adminAiTopic}
                  onChange={e => setAdminAiTopic(e.target.value)}
                  className="form-input"
                  disabled={adminAiGenerating}
                />
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Subject / Category</label>
                  <input
                    type="text"
                    placeholder="e.g. Computer Science"
                    value={adminAiSubject}
                    onChange={e => setAdminAiSubject(e.target.value)}
                    className="form-input"
                    disabled={adminAiGenerating}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Difficulty</label>
                  <select
                    value={adminAiDifficulty}
                    onChange={e => setAdminAiDifficulty(e.target.value)}
                    className="form-input"
                    disabled={adminAiGenerating}
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Number of Questions</label>
                  <select
                    value={adminAiNumQuestions}
                    onChange={e => setAdminAiNumQuestions(e.target.value)}
                    className="form-input"
                    disabled={adminAiGenerating}
                  >
                    <option value="3">3 Questions (Quick Test)</option>
                    <option value="5">5 Questions (Standard)</option>
                    <option value="10">10 Questions (Comprehensive)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Passing Score (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={adminAiPassingMarks}
                    onChange={e => setAdminAiPassingMarks(Number(e.target.value))}
                    className="form-input"
                    disabled={adminAiGenerating}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Quiz Instructions & Guidelines</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Candidates must keep camera active. Passing score required for certificate issuance."
                  value={adminAiInstructions}
                  onChange={e => setAdminAiInstructions(e.target.value)}
                  className="form-input"
                  disabled={adminAiGenerating}
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setShowAdminAiModal(false)}
                  disabled={adminAiGenerating}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ background: 'linear-gradient(135deg, #8b5cf6, #06b6d4)' }}
                  disabled={adminAiGenerating}
                >
                  {adminAiGenerating ? '🤖 Generating & Publishing...' : '✨ Generate & Publish Live'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: PREVIEW CERTIFICATE
          ==================================================== */}
      {previewCertificate && (
        <div className="admin-modal-overlay" onClick={() => setPreviewCertificate(null)}>
          <div className="admin-modal-card modal-large" onClick={e => e.stopPropagation()} style={{ maxWidth: '820px' }}>
            <div className="modal-header">
              <h3 className="modal-title">📜 Academic Certificate Preview</h3>
              <button className="modal-close-btn" onClick={() => setPreviewCertificate(null)}>×</button>
            </div>
            <div style={{ padding: '20px' }}>
              <div className="certificate-frame" id="printable-admin-cert">
                <div className="cert-border-inner">
                  <div className="cert-header">
                    <div className="cert-seal">🎓</div>
                    <div className="cert-org-name">ONLINE QUIZ & EXAM SYSTEM (OQES)</div>
                    <div className="cert-org-sub">ACADEMIC EXCELLENCE & VERIFICATION BOARD</div>
                  </div>
                  <div className="cert-title-block">
                    <h1 className="cert-main-title">Certificate of Achievement</h1>
                    <p className="cert-subtitle">THIS RECOGNIZES THAT</p>
                  </div>
                  <div className="cert-candidate-name">
                    {previewCertificate.userName || 'Candidate'}
                  </div>
                  <p className="cert-body-text">
                    has successfully demonstrated comprehensive subject knowledge and passed the examination
                  </p>
                  <div className="cert-exam-title">
                    "{previewCertificate.quizTitle}"
                  </div>
                  <div className="cert-details-grid">
                    <div className="cert-detail-item">
                      <span className="cert-detail-lbl">SCORE</span>
                      <span className="cert-detail-val" style={{ color: '#10b981' }}>{previewCertificate.score}%</span>
                    </div>
                    <div className="cert-detail-item">
                      <span className="cert-detail-lbl">GRADE</span>
                      <span className="cert-detail-val">{previewCertificate.grade || 'A'}</span>
                    </div>
                    <div className="cert-detail-item">
                      <span className="cert-detail-lbl">SUBJECT</span>
                      <span className="cert-detail-val">{previewCertificate.subject || 'General'}</span>
                    </div>
                    <div className="cert-detail-item">
                      <span className="cert-detail-lbl">STATUS</span>
                      <span className="cert-detail-val" style={{ color: '#10b981' }}>PASSED</span>
                    </div>
                  </div>
                  <div className="cert-footer">
                    <div className="cert-sig-block">
                      <div className="cert-sig-line">Mit Thummar / Kaushal / Jaksh</div>
                      <div className="cert-sig-title">OQES Examination Board</div>
                    </div>
                    <div className="cert-stamp">
                      <div className="cert-stamp-inner">VERIFIED<br />★ PASS ★</div>
                    </div>
                    <div className="cert-sig-block">
                      <div className="cert-sig-line">
                        {previewCertificate.issueDate ? new Date(previewCertificate.issueDate).toLocaleDateString() : new Date().toLocaleDateString()}
                      </div>
                      <div className="cert-sig-title">Date Issued</div>
                    </div>
                  </div>
                  <div className="cert-verification-code">
                    Verification ID: {previewCertificate.certificateId || `OQES-CERT-${(previewCertificate._id || '').slice(-8).toUpperCase()}`}
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-actions" style={{ justifyContent: 'center', gap: '12px' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => downloadCertificatePdf({
                  candidateName: previewCertificate.userName || 'Candidate',
                  quizTitle: previewCertificate.quizTitle || 'Academic Examination',
                  score: previewCertificate.score,
                  grade: previewCertificate.grade,
                  accuracy: previewCertificate.accuracy,
                  subject: previewCertificate.subject,
                  certId: previewCertificate.certificateId || previewCertificate._id,
                  dateStr: previewCertificate.issueDate || previewCertificate.createdAt
                })}
              >
                📥 Download Official PDF
              </button>
              <button
                className="btn btn-outline"
                onClick={() => handleResendCertificateEmail(previewCertificate)}
                disabled={resendingEmailId === (previewCertificate.certificateId || previewCertificate._id)}
              >
                {resendingEmailId === (previewCertificate.certificateId || previewCertificate._id) ? '⏳ Sending...' : '✉️ Resend Certificate Email'}
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => setPreviewCertificate(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: ADD / EDIT QUESTION (QUESTION BANK)
          ==================================================== */}
      {showQuestionModal && editingQuestion && (
        <div className="admin-modal-overlay" onClick={() => setShowQuestionModal(false)}>
          <div className="admin-modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {editingQuestion.questionIndex !== undefined ? '✏️ Edit Question' : '➕ Add Question to Bank'}
              </h3>
              <button className="modal-close-btn" onClick={() => setShowQuestionModal(false)}>×</button>
            </div>
            <form onSubmit={handleSaveQuestion} className="modal-form">
              <div className="form-group">
                <label className="form-label">Assign to Quiz *</label>
                <select
                  required
                  value={editingQuestion.quizId}
                  onChange={e => setEditingQuestion(prev => ({ ...prev, quizId: e.target.value }))}
                  className="form-input"
                >
                  <option value="">-- Choose Quiz --</option>
                  {quizzes.map(q => {
                    const qId = q._id || q.id
                    return (
                      <option key={qId} value={qId}>
                        {q.title} ({q.subject})
                      </option>
                    )
                  })}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Question Statement *</label>
                <textarea
                  required
                  rows="3"
                  placeholder="Enter the question statement..."
                  value={editingQuestion.question}
                  onChange={e => setEditingQuestion(prev => ({ ...prev, question: e.target.value }))}
                  className="form-input"
                />
              </div>

              <label className="form-label">Options (Select radio for correct answer)</label>
              <div className="options-stack">
                {editingQuestion.options.map((opt, oIdx) => (
                  <div key={oIdx} className="opt-input-row">
                    <input
                      type="radio"
                      name="bank_correct"
                      checked={editingQuestion.correct === oIdx}
                      onChange={() => setEditingQuestion(prev => ({ ...prev, correct: oIdx }))}
                    />
                    <input
                      type="text"
                      required
                      placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                      value={opt}
                      onChange={e => {
                        const val = e.target.value
                        setEditingQuestion(prev => {
                          const opts = [...prev.options]
                          opts[oIdx] = val
                          return { ...prev, options: opts }
                        })
                      }}
                      className="form-input form-input-sm"
                    />
                  </div>
                ))}
              </div>

              <div className="form-group mt-3">
                <label className="form-label">Explanation (shown to student after quiz)</label>
                <textarea
                  rows="2"
                  placeholder="Why is this answer correct?"
                  value={editingQuestion.explanation || ''}
                  onChange={e => setEditingQuestion(prev => ({ ...prev, explanation: e.target.value }))}
                  className="form-input"
                />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setShowQuestionModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Question
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: PREVIEW QUIZ
          ==================================================== */}
      {previewQuiz && (
        <div className="admin-modal-overlay" onClick={() => setPreviewQuiz(null)}>
          <div className="admin-modal-card modal-large" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="modal-title">👁️ Quiz Preview: {previewQuiz.title}</h3>
                <span className="meta-text">{previewQuiz.subject} • {previewQuiz.difficulty} • {previewQuiz.timeLimit ? Math.floor(previewQuiz.timeLimit / 60) : 5} Mins</span>
              </div>
              <button className="modal-close-btn" onClick={() => setPreviewQuiz(null)}>×</button>
            </div>
            <div className="preview-scroll-body">
              {previewQuiz.questions?.map((q, idx) => (
                <div key={idx} className="preview-question-card">
                  <div className="preview-q-title">
                    <strong>Q{idx + 1}.</strong> {q.question}
                  </div>
                  <div className="preview-options-list">
                    {q.options?.map((opt, oIdx) => (
                      <div
                        key={oIdx}
                        className={`preview-opt-item ${oIdx === (q.correct !== undefined ? q.correct : q.answer) ? 'preview-correct' : ''}`}
                      >
                        <span className="opt-letter">{String.fromCharCode(65 + oIdx)}.</span>
                        <span>{opt}</span>
                        {oIdx === (q.correct !== undefined ? q.correct : q.answer) && (
                          <span className="preview-badge">✓ Correct Key</span>
                        )}
                      </div>
                    ))}
                  </div>
                  {q.explanation && (
                    <div className="preview-explanation">
                      💡 <strong>Explanation:</strong> {q.explanation}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="modal-actions">
              <button className="btn btn-primary" onClick={() => setPreviewQuiz(null)}>
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: RESULT DETAIL REVIEW
          ==================================================== */}
      {selectedResultDetail && (
        <div className="admin-modal-overlay" onClick={() => setSelectedResultDetail(null)}>
          <div className="admin-modal-card modal-large" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="modal-title">📋 Quiz Performance Details</h3>
                <span className="meta-text">{selectedResultDetail.quizTitle} • Candidate: {selectedResultDetail.userName}</span>
              </div>
              <button className="modal-close-btn" onClick={() => setSelectedResultDetail(null)}>×</button>
            </div>
            <div className="result-detail-body">
              {/* Attempt Metadata Badge Bar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '10px 14px', background: 'rgba(255,255,255,0.04)', borderRadius: '8px', marginBottom: '14px', fontSize: '13px', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div><strong>Attempt ID:</strong> <code style={{ color: '#38bdf8' }}>{selectedResultDetail._id || selectedResultDetail.id || 'N/A'}</code></div>
                <div><strong>Date & Time:</strong> {selectedResultDetail.createdAt ? new Date(selectedResultDetail.createdAt).toLocaleString() : (selectedResultDetail.date || '—')}</div>
                <div><strong>Candidate Email:</strong> {selectedResultDetail.userEmail || '—'}</div>
                <div>
                  <strong>Outcome: </strong>
                  <span className={`status-pill ${(selectedResultDetail.passed || selectedResultDetail.score >= (selectedResultDetail.passingMarks || 50)) ? 'pill-pass' : 'pill-fail'}`}>
                    {(selectedResultDetail.passed || selectedResultDetail.score >= (selectedResultDetail.passingMarks || 50)) ? 'PASS' : 'FAIL'}
                  </span>
                </div>
              </div>

              <div className="result-stats-summary-row">
                <div className="rs-box">
                  <span className="rs-val">{selectedResultDetail.score}%</span>
                  <span className="rs-lbl">Score ({selectedResultDetail.grade})</span>
                </div>
                <div className="rs-box">
                  <span className="rs-val">{selectedResultDetail.correct} / {selectedResultDetail.total}</span>
                  <span className="rs-lbl">Correct Answers</span>
                </div>
                <div className="rs-box">
                  <span className="rs-val">{selectedResultDetail.wrong || (selectedResultDetail.total - selectedResultDetail.correct)}</span>
                  <span className="rs-lbl">Incorrect</span>
                </div>
                <div className="rs-box">
                  <span className="rs-val">{Math.floor((selectedResultDetail.totalTime || 0) / 60)}m {(selectedResultDetail.totalTime || 0) % 60}s</span>
                  <span className="rs-lbl">Time Taken</span>
                </div>
                <div className="rs-box">
                  <span className="rs-val">
                    {selectedResultDetail.emailStatus === 'sent' ? '✅ Sent' : '❌ Not Sent'}
                  </span>
                  <span className="rs-lbl">Email Status</span>
                </div>
              </div>

              <h4 className="mt-4 mb-2">Question-by-Question Candidate Performance:</h4>
              <div className="questions-review-list">
                {selectedResultDetail.questions?.map((q, idx) => {
                  const userAns = selectedResultDetail.selectedAnswers?.[idx]
                  const keyAns = q.correct !== undefined ? q.correct : q.answer
                  const isUserCorrect = userAns === keyAns

                  return (
                    <div key={idx} className={`q-review-item ${isUserCorrect ? 'border-correct' : 'border-incorrect'}`}>
                      <div className="qr-title">
                        <strong>Q{idx + 1}. {q.question}</strong>
                        <span className={`qr-tag ${isUserCorrect ? 'tag-correct' : 'tag-incorrect'}`}>
                          {isUserCorrect ? '✓ Correct' : userAns === undefined ? '○ Skipped' : '✕ Wrong'}
                        </span>
                      </div>
                      <div className="qr-options">
                        {q.options?.map((opt, oIdx) => (
                          <div
                            key={oIdx}
                            className={`qr-opt ${oIdx === keyAns ? 'key-opt' : ''} ${oIdx === userAns && !isUserCorrect ? 'wrong-user-opt' : ''}`}
                          >
                            <span>{String.fromCharCode(65 + oIdx)}. {opt}</span>
                            {oIdx === keyAns && <span className="opt-indicator">✓ Correct Key</span>}
                            {oIdx === userAns && !isUserCorrect && <span className="opt-indicator-wrong">User Selection</span>}
                          </div>
                        ))}
                      </div>
                      {q.explanation && (
                        <div className="qr-explanation">💡 {q.explanation}</div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
            <div className="modal-actions" style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => handleDownloadResultCertificate(selectedResultDetail)}
              >
                🎓 Download Certificate PDF
              </button>
              <button
                type="button"
                className="btn btn-outline"
                disabled={resendingEmailId === (selectedResultDetail._id || selectedResultDetail.id)}
                onClick={() => handleResendResultEmail(selectedResultDetail)}
              >
                {resendingEmailId === (selectedResultDetail._id || selectedResultDetail.id) ? '⏳ Sending...' : '✉️ Resend Result Email'}
              </button>
              <button className="btn btn-primary" onClick={() => setSelectedResultDetail(null)}>
                Close Review
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: TEST EMAIL
          ==================================================== */}
      {showTestEmailModal && (
        <div className="admin-modal-overlay" onClick={() => setShowTestEmailModal(false)}>
          <div className="admin-modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">✉️ Send SMTP Test Email</h3>
              <button className="modal-close-btn" onClick={() => setShowTestEmailModal(false)}>×</button>
            </div>
            <form onSubmit={handleSendTestEmail} className="modal-form">
              <div className={`admin-banner ${emailConfig?.configured ? 'banner-success' : 'banner-warning'} mb-3`} style={{ padding: '10px 14px', borderRadius: '8px', fontSize: '0.85rem' }}>
                {emailConfig?.configured
                  ? `🟢 Live SMTP Active: Using ${emailConfig.host}:${emailConfig.port} (${emailConfig.userMasked})`
                  : '⚠️ SMTP is not configured with live credentials yet. Emails cannot be delivered to external mailboxes until credentials are configured.'}
              </div>
              <p className="meta-text mb-3">
                Verify your email credentials. A real verification message will be delivered through your configured SMTP server.
              </p>
              <div className="form-group">
                <label className="form-label">Recipient Email Address</label>
                <input
                  type="email"
                  required
                  placeholder="your_email@domain.com"
                  value={testEmailAddress}
                  onChange={e => setTestEmailAddress(e.target.value)}
                  className="form-input"
                />
              </div>

              {testEmailFeedback && (
                <div className={`admin-banner ${testEmailFeedback.type === 'success' ? 'banner-success' : 'banner-danger'} mb-3`}>
                  <p style={{ margin: 0 }}>{testEmailFeedback.msg}</p>
                  {testEmailFeedback.previewUrl && (
                    <div style={{ marginTop: '8px' }}>
                      <a
                        href={testEmailFeedback.previewUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-sm btn-outline"
                        style={{ display: 'inline-block', textDecoration: 'none', background: '#059669', color: '#fff' }}
                      >
                        🔗 Open Delivered Email & Certificate in Browser
                      </a>
                    </div>
                  )}
                </div>
              )}

              <div className="modal-actions">
                {!emailConfig?.configured && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => {
                      setShowTestEmailModal(false)
                      setActiveTab('email')
                      setTimeout(() => {
                        const el = document.getElementById('smtp-config-card')
                        if (el) el.scrollIntoView({ behavior: 'smooth' })
                      }, 100)
                    }}
                  >
                    ⚙️ Setup SMTP
                  </button>
                )}
                <button type="button" className="btn btn-ghost" onClick={() => setShowTestEmailModal(false)}>
                  Close
                </button>
                <button type="submit" className="btn btn-primary" disabled={testEmailLoading}>
                  {testEmailLoading ? 'Dispatched...' : 'Send Test Email'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: SETTINGS & ACCOUNT
          ==================================================== */}
      {showSettingsModal && (
        <div className="admin-modal-overlay" onClick={() => setShowSettingsModal(false)}>
          <div className="admin-modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">⚙️ Administrator Account & Settings</h3>
              <button className="modal-close-btn" onClick={() => setShowSettingsModal(false)}>×</button>
            </div>
            <div className="settings-modal-content">
              <div className="profile-detail-card mb-3">
                <div className="profile-avatar-large">
                  {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : 'A'}
                </div>
                <div>
                  <h3>{currentUser?.name || 'Administrator'}</h3>
                  <span className="role-chip role-admin">👑 {currentUser?.role || 'admin'}</span>
                  <p className="meta-text mt-1">{currentUser?.email || 'admin@oqes.com'}</p>
                </div>
              </div>

              <div className="settings-info-list mb-3">
                <div className="info-row">
                  <span className="info-label">Active Database:</span>
                  <span className="info-val">{dashboardData.dbSource}</span>
                </div>
                <div className="info-row">
                  <span className="info-label">SMTP Email Status:</span>
                  <span className="info-val">
                    {emailConfig?.configured ? '✅ Active & Verified' : '⚠️ Missing Credentials'}
                  </span>
                </div>
              </div>

              <div className="modal-actions">
                <button
                  className="btn btn-outline"
                  onClick={() => {
                    setShowSettingsModal(false)
                    setActiveTab('settings')
                  }}
                >
                  Configure SMTP in Settings
                </button>
                <button
                  className="btn btn-danger-text"
                  onClick={() => {
                    setShowSettingsModal(false)
                    handleAdminLogout()
                  }}
                >
                  🚪 Logout
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: USER DETAIL VIEW
          ==================================================== */}
      {selectedUserDetail && (
        <div className="admin-modal-overlay" onClick={() => setSelectedUserDetail(null)}>
          <div className="admin-modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">👤 User Profile Details</h3>
              <button className="modal-close-btn" onClick={() => setSelectedUserDetail(null)}>×</button>
            </div>
            <div className="user-detail-card-body">
              <div className="profile-detail-card mb-3">
                <div className="profile-avatar-large">
                  {((selectedUserDetail.name || selectedUserDetail.email || 'U').charAt(0)).toUpperCase()}
                </div>
                <div>
                  <h3>{selectedUserDetail.name || selectedUserDetail.email || 'User'}</h3>
                  <span className={`role-chip role-${selectedUserDetail.role}`}>
                    {selectedUserDetail.role === 'admin' ? '👑 Admin' : '👤 Student'}
                  </span>
                  <p className="meta-text mt-1">{selectedUserDetail.email}</p>
                </div>
              </div>

              <div className="settings-info-list mb-3">
                <div className="info-row">
                  <span className="info-label">User ID:</span>
                  <span className="info-val">{selectedUserDetail._id || selectedUserDetail.id}</span>
                </div>
                <div className="info-row">
                  <span className="info-label">Account Status:</span>
                  <span className="info-val">● {selectedUserDetail.status || 'Active'}</span>
                </div>
                <div className="info-row">
                  <span className="info-label">Member Since:</span>
                  <span className="info-val">
                    {selectedUserDetail.createdAt ? new Date(selectedUserDetail.createdAt).toLocaleDateString() : 'N/A'}
                  </span>
                </div>
                <div className="info-row">
                  <span className="info-label">Quizzes Attempted:</span>
                  <span className="info-val">
                    {results.filter(r => r.userId === (selectedUserDetail._id || selectedUserDetail.id) || r.userEmail === selectedUserDetail.email).length}
                  </span>
                </div>
              </div>

              <div className="modal-actions">
                <button className="btn btn-primary" onClick={() => setSelectedUserDetail(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: PREVIEW QUESTION
          ==================================================== */}
      {previewQuestion && (
        <div className="admin-modal-overlay" onClick={() => setPreviewQuestion(null)}>
          <div className="admin-modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="modal-title">👁️ Question Statement Preview</h3>
                <span className="meta-text">{previewQuestion.subject} • From: {previewQuestion.quizTitle}</span>
              </div>
              <button className="modal-close-btn" onClick={() => setPreviewQuestion(null)}>×</button>
            </div>
            <div className="preview-question-card mb-3">
              <div className="preview-q-title">
                <strong>Q.</strong> {previewQuestion.question}
              </div>
              <div className="preview-options-list">
                {previewQuestion.options?.map((opt, oIdx) => (
                  <div
                    key={oIdx}
                    className={`preview-opt-item ${oIdx === previewQuestion.correct ? 'preview-correct' : ''}`}
                  >
                    <span className="opt-letter">{String.fromCharCode(65 + oIdx)}.</span>
                    <span>{opt}</span>
                    {oIdx === previewQuestion.correct && (
                      <span className="preview-badge">✓ Official Key Answer</span>
                    )}
                  </div>
                ))}
              </div>
              {previewQuestion.explanation && (
                <div className="preview-explanation mt-3">
                  💡 <strong>Explanation:</strong> {previewQuestion.explanation}
                </div>
              )}
            </div>
            <div className="modal-actions">
              <button className="btn btn-primary" onClick={() => setPreviewQuestion(null)}>
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: EDIT USER DETAILS
          ==================================================== */}
      {showEditUserModal && editingUser && (
        <div className="admin-modal-overlay" onClick={() => setShowEditUserModal(false)}>
          <div className="admin-modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">✏️ Edit User Account</h3>
              <button className="modal-close-btn" onClick={() => setShowEditUserModal(false)}>×</button>
            </div>
            <form onSubmit={handleSaveEditUser} className="modal-form">
              <div className="form-group">
                <label className="form-label">Full Name *</label>
                <input
                  type="text"
                  required
                  className="form-input"
                  value={editingUser.name}
                  onChange={e => setEditingUser(prev => ({ ...prev, name: e.target.value }))}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Email Address *</label>
                <input
                  type="email"
                  required
                  className="form-input"
                  value={editingUser.email}
                  onChange={e => setEditingUser(prev => ({ ...prev, email: e.target.value }))}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Account Role</label>
                <select
                  className="form-input"
                  value={editingUser.role}
                  onChange={e => setEditingUser(prev => ({ ...prev, role: e.target.value }))}
                >
                  <option value="user">👤 Student (User)</option>
                  <option value="admin">👑 Administrator</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Account Status</label>
                <select
                  className="form-input"
                  value={editingUser.status}
                  onChange={e => setEditingUser(prev => ({ ...prev, status: e.target.value }))}
                >
                  <option value="active">Active</option>
                  <option value="pending">Pending</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setShowEditUserModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL: DELETE CONFIRMATION
          ==================================================== */}
      {deleteConfirm && (
        <div className="admin-modal-overlay" onClick={() => setDeleteConfirm(null)}>
          <div className="admin-modal-card modal-confirm" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">⚠️ Confirm Deletion</h3>
              <button className="modal-close-btn" onClick={() => setDeleteConfirm(null)}>×</button>
            </div>
            <div className="confirm-body">
              <p>
                Are you sure you want to permanently delete <strong>{deleteConfirm.name}</strong>?
              </p>
              <p className="meta-text text-danger mt-1">
                This action cannot be undone. Associated records will be affected.
              </p>
            </div>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setDeleteConfirm(null)}>
                Cancel
              </button>
              <button className="btn btn-danger" onClick={deleteConfirm.onConfirm}>
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
