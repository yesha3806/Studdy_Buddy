import React, { useCallback, useEffect, useState } from 'react'
import { PanelLeftOpen, Plus, BookOpenCheck, Loader2, Sparkles } from 'lucide-react'
import api, { getApiError } from './api/client.js'
import { useAuth } from './context/AuthContext.jsx'
import AuthPage from './components/AuthPage.jsx'
import Sidebar from './components/Sidebar.jsx'
import ChatWorkspace from './components/ChatWorkspace.jsx'
import ImprovementModal from './components/ImprovementModal.jsx'
import ProfileModal from './components/ProfileModal.jsx'
import SettingsModal from './components/SettingsModal.jsx'

export default function App() {
  const { user, loading, theme, fetchMe } = useAuth()

  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [chats, setChats] = useState([])
  const [activeChat, setActiveChat] = useState(null)
  const [messages, setMessages] = useState([])
  const [documents, setDocuments] = useState([])
  const [quizzes, setQuizzes] = useState([])
  const [quizCount, setQuizCount] = useState(5)

  const [busyAction, setBusyAction] = useState('') // '', 'thinking', 'uploading', 'generating', 'grading'
  const [errorBanner, setErrorBanner] = useState('')

  const [profileOpen, setProfileOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [improvementTarget, setImprovementTarget] = useState(null)

  useEffect(() => {
    if (user?.default_quiz_count) {
      setQuizCount(Number(user.default_quiz_count))
    }
  }, [user?.default_quiz_count])

  const loadChats = useCallback(async () => {
    const { data } = await api.get('/api/chats')
    setChats(data.chats || [])
    return data.chats || []
  }, [])

  const openChat = useCallback(async (chatId) => {
    setErrorBanner('')
    try {
      const { data } = await api.get(`/api/chats/${chatId}`)
      setActiveChat(data.chat)
      setMessages(data.messages || [])
      setDocuments(data.documents || [])
      setQuizzes(data.quizzes || [])
    } catch (err) {
      setErrorBanner(getApiError(err, 'Could not load study chat.'))
    }
  }, [])

  const handleNewChat = useCallback(async () => {
    setErrorBanner('')
    try {
      const { data } = await api.post('/api/chats', { title: 'New Study Chat' })
      const created = data.chat
      setChats((prev) => [created, ...prev])
      setActiveChat(created)
      setMessages([])
      setDocuments([])
      setQuizzes([])
      return created
    } catch (err) {
      setErrorBanner(getApiError(err, 'Could not start a new chat.'))
      return null
    }
  }, [])

  // Initial load after login
  useEffect(() => {
    if (!user) {
      setChats([])
      setActiveChat(null)
      setMessages([])
      setDocuments([])
      setQuizzes([])
      return
    }
    loadChats()
      .then((list) => {
        if (list.length > 0) {
          openChat(list[0].id)
        }
      })
      .catch((err) => setErrorBanner(getApiError(err, 'Could not fetch chat history.')))
  }, [user, loadChats, openChat])

  const ensureActiveChat = async () => {
    if (activeChat?.id) return activeChat
    return await handleNewChat()
  }

  const handleDeleteChat = async (chatId) => {
    try {
      await api.delete(`/api/chats/${chatId}`)
      const remaining = chats.filter((c) => c.id !== chatId)
      setChats(remaining)
      if (activeChat?.id === chatId) {
        if (remaining.length > 0) {
          await openChat(remaining[0].id)
        } else {
          setActiveChat(null)
          setMessages([])
          setDocuments([])
          setQuizzes([])
        }
      }
    } catch (err) {
      setErrorBanner(getApiError(err, 'Failed to delete chat.'))
    }
  }

  const handleSendTopic = async (topic) => {
    setErrorBanner('')
    setBusyAction('thinking')
    try {
      const chat = await ensureActiveChat()
      if (!chat) return
      const { data } = await api.post(`/api/chats/${chat.id}/prompt-topic`, { topic })
      setActiveChat((prev) => ({
        ...(prev || chat),
        title: data.chat_title,
        active_topic: data.active_topic,
      }))
      if (data.document) {
        setDocuments((prev) => [data.document, ...prev])
      }
      setMessages((prev) => [...prev, ...(data.messages || [])])
      loadChats().catch(() => {})
    } catch (err) {
      setErrorBanner(getApiError(err, 'Could not process topic.'))
    } finally {
      setBusyAction('')
    }
  }

  const handleUploadFile = async (file) => {
    setErrorBanner('')
    setBusyAction('uploading')
    try {
      const chat = await ensureActiveChat()
      if (!chat) return
      const fd = new FormData()
      fd.append('chat_id', String(chat.id))
      fd.append('file', file)
      const { data } = await api.post('/api/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setActiveChat((prev) => ({
        ...(prev || chat),
        title: data.chat_title,
        active_topic: data.active_topic,
      }))
      if (data.document) {
        setDocuments((prev) => [data.document, ...prev])
      }
      setMessages((prev) => [...prev, ...(data.messages || [])])
      loadChats().catch(() => {})
    } catch (err) {
      setErrorBanner(getApiError(err, 'File upload failed.'))
    } finally {
      setBusyAction('')
    }
  }

  const handleGenerateQuiz = async ({ format, topic, document_id, count, regenerate = false }) => {
    setErrorBanner('')
    setBusyAction('generating')
    try {
      const chat = await ensureActiveChat()
      if (!chat) return
      const { data } = await api.post('/api/quiz/generate', {
        chat_id: chat.id,
        format,
        topic,
        document_id,
        count: count || quizCount,
        regenerate,
      })
      setQuizzes((prev) => [...prev, data.quiz])
      setMessages((prev) => [...prev, data.message])
      if (data.chat_title) {
        setActiveChat((prev) => ({ ...(prev || chat), title: data.chat_title }))
      }
      loadChats().catch(() => {})
    } catch (err) {
      setErrorBanner(getApiError(err, 'Could not generate quiz.'))
    } finally {
      setBusyAction('')
    }
  }

  const handleSubmitQuiz = async (quizId, answers) => {
    setErrorBanner('')
    setBusyAction('grading')
    try {
      const { data } = await api.post(`/api/quiz/${quizId}/submit`, { answers })
      setQuizzes((prev) => prev.map((q) => (q.id === quizId ? data.quiz : q)))
      setMessages((prev) => [...prev, data.message])
      loadChats().catch(() => {})
      fetchMe().catch(() => {})
    } catch (err) {
      setErrorBanner(getApiError(err, 'Could not submit quiz.'))
    } finally {
      setBusyAction('')
    }
  }

  const handleRetryQuiz = (quiz) => {
    handleGenerateQuiz({
      format: quiz.question_format,
      topic: quiz.source_topic,
      document_id: quiz.document_id,
      count: quizCount,
      regenerate: true,
    })
  }

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 gap-3">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-600 to-violet-600 text-white flex items-center justify-center shadow-glow">
          <BookOpenCheck className="w-6 h-6" />
        </div>
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin text-brand-600" />
          Loading Study Buddy...
        </div>
      </div>
    )
  }

  if (!user) {
    return <AuthPage />
  }

  return (
    <div className="h-screen flex overflow-hidden bg-slate-50 dark:bg-slate-950">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        chats={chats}
        activeChatId={activeChat?.id}
        onSelectChat={(id) => {
          openChat(id)
          if (window.innerWidth < 1024) setSidebarOpen(false)
        }}
        onNewChat={() => {
          handleNewChat()
          if (window.innerWidth < 1024) setSidebarOpen(false)
        }}
        onDeleteChat={handleDeleteChat}
        onOpenProfile={() => setProfileOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Right Main Area */}
      <main className="flex-1 flex flex-col min-w-0 h-full">
        {/* Top Bar */}
        <header className="h-14 px-4 sm:px-6 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="Open sidebar"
                className="p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition shrink-0"
              >
                <PanelLeftOpen className="w-5 h-5" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                {activeChat?.title || 'Study Buddy Workspace'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300">
              <Sparkles className="w-3 h-3" />
              {quizCount} Qs / quiz
            </span>
            <button
              type="button"
              onClick={handleNewChat}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Chat</span>
            </button>
          </div>
        </header>

        <ChatWorkspace
          chat={activeChat}
          messages={messages}
          documents={documents}
          quizzes={quizzes}
          quizCount={quizCount}
          onChangeQuizCount={setQuizCount}
          onSendTopic={handleSendTopic}
          onUploadFile={handleUploadFile}
          onGenerateQuiz={handleGenerateQuiz}
          onSubmitQuiz={handleSubmitQuiz}
          onOpenImprovement={(target) => setImprovementTarget(target)}
          onRetryQuiz={handleRetryQuiz}
          busyAction={busyAction}
          errorBanner={errorBanner}
          onClearError={() => setErrorBanner('')}
          darkMode={theme === 'dark'}
        />
      </main>

      {/* Modals */}
      <ImprovementModal
        isOpen={!!improvementTarget}
        onClose={() => setImprovementTarget(null)}
        target={improvementTarget}
        chatId={activeChat?.id}
      />
      <ProfileModal isOpen={profileOpen} onClose={() => setProfileOpen(false)} />
      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  )
}
