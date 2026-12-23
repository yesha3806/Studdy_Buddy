import React, { useEffect, useRef, useState } from 'react'
import {
  FileText,
  Image as ImageIcon,
  Send,
  Paperclip,
  Loader2,
  Sparkles,
  BookOpen,
  Layers,
  ListChecks,
  FileEdit,
  Zap,
  AlertCircle,
} from 'lucide-react'
import QuizCard from './QuizCard.jsx'
import ResultView from './ResultView.jsx'
import { FORMAT_OPTIONS, renderSimpleMarkdown } from '../utils/formatters.js'

const FORMAT_ICONS = {
  mcq: ListChecks,
  '2_marker': FileEdit,
  '5_marker': BookOpen,
  revision: Layers,
}

const SAMPLE_TOPICS = [
  'Photosynthesis & Light Reactions',
  'Operating System Scheduling Algorithms',
  'Normalization in DBMS (1NF to BCNF)',
  'Newton’s Laws of Motion',
]

export default function ChatWorkspace({
  chat,
  messages,
  documents,
  quizzes,
  quizCount,
  onChangeQuizCount,
  onSendTopic,
  onUploadFile,
  onGenerateQuiz,
  onSubmitQuiz,
  onOpenImprovement,
  onRetryQuiz,
  busyAction,
  errorBanner,
  onClearError,
  darkMode,
}) {
  const [input, setInput] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef(null)
  const bottomRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, quizzes.length, busyAction])

  const quizzesById = {}
  for (const q of quizzes) {
    quizzesById[q.id] = q
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || busyAction) return
    setInput('')
    await onSendTopic(trimmed)
  }

  const handleFilePick = async (file) => {
    if (!file || busyAction) return
    await onUploadFile(file)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDragging(false)
    const dropped = e.dataTransfer?.files?.[0]
    if (dropped) handleFilePick(dropped)
  }

  const isEmpty = messages.length === 0 && quizzes.length === 0

  return (
    <div
      className="flex-1 flex flex-col min-h-0 relative"
      onDragOver={(e) => {
        e.preventDefault()
        setIsDragging(true)
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      {/* Drag overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-30 bg-brand-600/10 dark:bg-brand-500/15 border-2 border-dashed border-brand-500 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
          <div className="bg-white dark:bg-slate-900 px-8 py-6 rounded-3xl shadow-xl text-center">
            <Paperclip className="w-8 h-8 text-brand-600 mx-auto mb-2" />
            <p className="font-bold text-slate-900 dark:text-white">Drop your PDF or image here</p>
            <p className="text-xs text-slate-500 mt-0.5">
              We'll extract text with PyMuPDF / Tesseract OCR
            </p>
          </div>
        </div>
      )}

      {/* Main scrollable conversation area */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-6">
        <div className="max-w-4xl mx-auto space-y-6">
          {errorBanner && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs sm:text-sm flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {errorBanner}
              </span>
              <button
                type="button"
                onClick={onClearError}
                className="text-xs font-bold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Welcome Empty State */}
          {isEmpty && (
            <div className="py-10 sm:py-16 text-center space-y-8 animate-fade-in">
              <div className="space-y-3">
                <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-brand-600 to-violet-600 text-white mx-auto flex items-center justify-center shadow-glow">
                  <Sparkles className="w-8 h-8" />
                </div>
                <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  What are we studying today?
                </h2>
                <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
                  Upload a <strong>PDF</strong>, snap/upload an <strong>image of notes</strong>, or type any <strong>topic</strong>.
                  Study Buddy will ask your preferred format and build a 5–6 question practice quiz.
                </p>
              </div>

              {/* Action cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-brand-400 shadow-sm hover:shadow-md transition text-left group"
                >
                  <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-2.5 group-hover:scale-105 transition">
                    <FileText className="w-5 h-5" />
                  </div>
                  <p className="font-bold text-sm text-slate-900 dark:text-white">Upload PDF</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Extracted via PyMuPDF + OCR fallback
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-brand-400 shadow-sm hover:shadow-md transition text-left group"
                >
                  <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center mb-2.5 group-hover:scale-105 transition">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                  <p className="font-bold text-sm text-slate-900 dark:text-white">Upload Image</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Scanned notes via Tesseract OCR
                  </p>
                </button>

                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm text-left">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-2.5">
                    <Zap className="w-5 h-5" />
                  </div>
                  <p className="font-bold text-sm text-slate-900 dark:text-white">Low-Token Mode</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Compresses notes & caches quizzes
                  </p>
                </div>
              </div>

              {/* Sample topics */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Or try a topic right away
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {SAMPLE_TOPICS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onSendTopic(t)}
                      className="px-3.5 py-2 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-brand-400 hover:text-brand-600 dark:hover:text-brand-400 text-xs font-semibold text-slate-600 dark:text-slate-300 shadow-sm transition"
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Active Conversation Thread */}
          {messages.map((msg) => {
            if (msg.role === 'user') {
              const isDoc = msg.message_type === 'document'
              return (
                <div key={msg.id} className="flex justify-end animate-fade-in">
                  <div className="max-w-xl px-4 py-3 rounded-2xl rounded-br-md bg-gradient-to-r from-brand-600 to-indigo-600 text-white shadow-sm">
                    <div className="flex items-center gap-2 text-sm font-medium leading-relaxed">
                      {isDoc && <FileText className="w-4 h-4 shrink-0" />}
                      <span className="whitespace-pre-wrap">{msg.content}</span>
                    </div>
                    {isDoc && msg.metadata?.topics?.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {msg.metadata.topics.slice(0, 4).map((tp, i) => (
                          <span
                            key={i}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/20 text-white"
                          >
                            {tp}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            }

            // Format selection prompt card
            if (msg.message_type === 'format_prompt') {
              return (
                <div key={msg.id} className="space-y-3 animate-slide-up">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div className="flex-1 bg-white dark:bg-slate-900 rounded-2xl rounded-tl-md border border-slate-200/80 dark:border-slate-800 p-5 shadow-soft space-y-4">
                      <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                        {renderSimpleMarkdown(msg.content)}
                      </p>

                      {/* 5 or 6 questions selector */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Number of questions:
                        </span>
                        {[5, 6].map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => onChangeQuizCount(cnt)}
                            className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                              quizCount === cnt
                                ? 'bg-brand-600 text-white border-brand-600'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-brand-400'
                            }`}
                          >
                            {cnt} questions
                          </button>
                        ))}
                      </div>

                      {/* 4 Format buttons: MCQ, 2 Markers, 5 Markers, Revision */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {FORMAT_OPTIONS.map((fmt) => {
                          const Icon = FORMAT_ICONS[fmt.id] || ListChecks
                          return (
                            <button
                              key={fmt.id}
                              type="button"
                              disabled={!!busyAction}
                              onClick={() =>
                                onGenerateQuiz({
                                  format: fmt.id,
                                  topic: msg.metadata?.topic || chat?.active_topic,
                                  document_id: msg.metadata?.document_id || null,
                                  count: quizCount,
                                })
                              }
                              className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 hover:border-brand-400 hover:bg-brand-50/40 dark:hover:bg-brand-500/10 text-left transition group disabled:opacity-50"
                            >
                              <div
                                className={`w-8 h-8 rounded-xl bg-gradient-to-br ${fmt.color} text-white flex items-center justify-center mb-2 group-hover:scale-105 transition`}
                              >
                                <Icon className="w-4 h-4" />
                              </div>
                              <p className="font-bold text-sm text-slate-900 dark:text-white">
                                {fmt.label}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {fmt.subtitle}
                              </p>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )
            }

            // Quiz message -> render interactive QuizCard (if in progress) or completed ResultView
            if (msg.message_type === 'quiz') {
              const quizObj = quizzesById[msg.metadata?.quiz_id]
              if (!quizObj) return null
              return (
                <div key={msg.id} className="space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 pt-1.5">
                      {renderSimpleMarkdown(msg.content)}
                    </p>
                  </div>
                  {quizObj.status === 'completed' ? (
                    <ResultView
                      quiz={quizObj}
                      onClickImprovement={(imp, q) =>
                        onOpenImprovement({
                          topic: imp.topic,
                          suggestion: imp.suggestion,
                          quizId: q.id,
                        })
                      }
                      onRetryNewQuiz={onRetryQuiz}
                      darkMode={darkMode}
                    />
                  ) : (
                    <QuizCard
                      quiz={quizObj}
                      onSubmitQuiz={onSubmitQuiz}
                      submitting={busyAction === 'grading'}
                    />
                  )}
                </div>
              )
            }

            // Result message bubble (summary note — full chart already rendered right above)
            if (msg.message_type === 'result') {
              return (
                <div key={msg.id} className="flex items-start gap-3 animate-fade-in">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="px-4 py-2.5 rounded-2xl rounded-tl-md bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 text-xs sm:text-sm text-emerald-800 dark:text-emerald-200">
                    {renderSimpleMarkdown(msg.content)}
                  </div>
                </div>
              )
            }

            // Generic assistant text
            return (
              <div key={msg.id} className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="px-4 py-3 rounded-2xl rounded-tl-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-200 shadow-sm">
                  {renderSimpleMarkdown(msg.content)}
                </div>
              </div>
            )
          })}

          {/* Loading indicator */}
          {busyAction && (
            <div className="flex items-center gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-brand-200 dark:border-brand-500/30 shadow-sm animate-fade-in">
              <Loader2 className="w-5 h-5 text-brand-600 animate-spin shrink-0" />
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {busyAction === 'uploading' && 'Extracting & compressing text from your file...'}
                {busyAction === 'generating' && `Generating ${quizCount} focused practice questions...`}
                {busyAction === 'grading' && 'Grading your answers and building Chart.js review...'}
                {busyAction === 'thinking' && 'Preparing your study session...'}
              </span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Bottom Input Composer */}
      <div className="px-4 sm:px-6 lg:px-10 py-3.5 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 shrink-0">
        <div className="max-w-4xl mx-auto">
          {documents.length > 0 && (
            <div className="flex items-center gap-2 mb-2 overflow-x-auto pb-0.5">
              <span className="text-[11px] font-semibold text-slate-400 shrink-0">Loaded:</span>
              {documents.slice(0, 3).map((d) => (
                <span
                  key={d.id}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 shrink-0"
                >
                  <FileText className="w-3 h-3" />
                  {d.filename}
                </span>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.bmp,.tiff,.txt,.md"
              onChange={(e) => handleFilePick(e.target.files?.[0])}
              className="hidden"
            />
            <button
              type="button"
              disabled={!!busyAction}
              onClick={() => fileInputRef.current?.click()}
              title="Upload PDF or image of notes"
              className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-brand-50 hover:border-brand-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition shrink-0 disabled:opacity-50"
            >
              <Paperclip className="w-5 h-5" />
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={!!busyAction}
              placeholder="Enter a topic, paste notes, or attach a PDF/image..."
              className="flex-1 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white dark:focus:bg-slate-800 transition disabled:opacity-60"
            />

            <button
              type="submit"
              disabled={!input.trim() || !!busyAction}
              className="px-4 py-3 rounded-2xl bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-700 hover:to-indigo-700 text-white shadow-sm flex items-center gap-1.5 font-semibold text-sm transition shrink-0 disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
