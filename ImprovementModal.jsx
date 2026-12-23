import React, { useEffect, useRef, useState } from 'react'
import {
  X,
  Upload,
  FileText,
  Sparkles,
  Loader2,
  Lightbulb,
  AlertCircle,
  CheckCircle2,
  BookOpen,
  Zap,
} from 'lucide-react'
import api, { getApiError } from '../api/client.js'

export default function ImprovementModal({ isOpen, onClose, target, chatId }) {
  const [explanation, setExplanation] = useState(null)
  const [meta, setMeta] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notesText, setNotesText] = useState('')
  const [file, setFile] = useState(null)
  const fileInputRef = useRef(null)

  const fetchExplanation = async (withNotes = false) => {
    if (!target?.topic) return
    setLoading(true)
    setError('')
    try {
      let resp
      if (withNotes && file) {
        const fd = new FormData()
        fd.append('topic', target.topic)
        if (chatId) fd.append('chat_id', String(chatId))
        if (target.quizId) fd.append('quiz_id', String(target.quizId))
        if (target.suggestion) fd.append('weak_context', target.suggestion)
        if (notesText.trim()) fd.append('notes_text', notesText.trim())
        fd.append('file', file)
        resp = await api.post('/api/topics/explain', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      } else {
        resp = await api.post('/api/topics/explain', {
          topic: target.topic,
          chat_id: chatId || null,
          quiz_id: target.quizId || null,
          weak_context: target.suggestion || '',
          notes_text: withNotes ? notesText.trim() : '',
        })
      }
      setExplanation(resp.data.explanation)
      setMeta({
        tokens_used: resp.data.tokens_used,
        tokens_saved: resp.data.tokens_saved,
        generation_mode: resp.data.generation_mode,
        extraction_method: resp.data.extraction_method,
      })
    } catch (err) {
      setError(getApiError(err, 'Could not load topic explanation.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isOpen && target?.topic) {
      setExplanation(null)
      setMeta(null)
      setFile(null)
      setNotesText('')
      setError('')
      fetchExplanation(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, target?.topic, target?.quizId])

  if (!isOpen || !target) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-brand-600 to-indigo-600 text-white flex items-center justify-between gap-3 shrink-0">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-100 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Topic Improvement Guide
            </span>
            <h3 className="text-lg sm:text-xl font-extrabold tracking-tight mt-0.5">
              {target.topic}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/15 transition"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Upload Notes / PDF / Image Section */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-dashed border-brand-300 dark:border-brand-500/40 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Upload className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                  Upload your notes or PDF for a tailored explanation
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Attach a PDF, image (OCR), or text file — or paste short notes below. We compress text first to use fewer tokens.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-brand-400 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 transition"
              >
                <FileText className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                {file ? file.name : 'Choose PDF / Image / TXT'}
              </button>
              {file && (
                <button
                  type="button"
                  onClick={() => {
                    setFile(null)
                    if (fileInputRef.current) fileInputRef.current.value = ''
                  }}
                  className="text-xs text-rose-500 hover:underline font-medium"
                >
                  Remove
                </button>
              )}
            </div>

            <textarea
              rows={2}
              value={notesText}
              onChange={(e) => setNotesText(e.target.value)}
              placeholder="Optional: paste a paragraph from your textbook or class notes..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y"
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => fetchExplanation(true)}
                disabled={loading || (!file && !notesText.trim())}
                className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>Explain Using My Notes</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading && !explanation && (
            <div className="py-10 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 gap-2.5">
              <Loader2 className="w-7 h-7 animate-spin text-brand-600" />
              <p className="text-sm font-medium">Preparing clear explanation for {target.topic}...</p>
            </div>
          )}

          {explanation && (
            <div className="space-y-4 animate-fade-in">
              {meta && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center gap-1">
                    <Zap className="w-3 h-3 text-amber-500" />
                    Used {meta.tokens_used} tokens · Saved ~{meta.tokens_saved}
                  </span>
                  {explanation.notes_used && (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Grounded in {explanation.notes_filename || 'your notes'}
                    </span>
                  )}
                  {meta.generation_mode === 'cached' && (
                    <span className="px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300">
                      Instant Cache
                    </span>
                  )}
                </div>
              )}

              {/* Overview */}
              <div className="p-4 rounded-2xl bg-brand-50/60 dark:bg-brand-500/10 border border-brand-200/70 dark:border-brand-500/20">
                <h5 className="text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-300 mb-1.5 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" /> Clear Explanation
                </h5>
                <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                  {explanation.overview}
                </p>
              </div>

              {/* Key Points */}
              {explanation.key_points?.length > 0 && (
                <div>
                  <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    Key Points to Remember
                  </h5>
                  <ul className="space-y-2">
                    {explanation.key_points.map((pt, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-sm text-slate-700 dark:text-slate-200"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                        <span className="leading-relaxed">{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Common Mistakes */}
              {explanation.common_mistakes?.length > 0 && (
                <div>
                  <h5 className="text-xs font-bold uppercase tracking-wider text-rose-500 mb-2">
                    Common Mistakes to Avoid
                  </h5>
                  <ul className="space-y-1.5">
                    {explanation.common_mistakes.map((m, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-500/10 border border-rose-100 dark:border-rose-500/20"
                      >
                        <AlertCircle className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
                        <span>{m}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Memory Tip & Mini Practice */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {explanation.memory_tip && (
                  <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/25">
                    <h5 className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5 mb-1">
                      <Lightbulb className="w-3.5 h-3.5" /> Memory Trick
                    </h5>
                    <p className="text-xs text-amber-900/90 dark:text-amber-100/90 leading-relaxed">
                      {explanation.memory_tip}
                    </p>
                  </div>
                )}
                {explanation.practice_example && (
                  <div className="p-3.5 rounded-2xl bg-sky-50/80 dark:bg-sky-500/10 border border-sky-200/70 dark:border-sky-500/25">
                    <h5 className="text-xs font-bold text-sky-800 dark:text-sky-300 flex items-center gap-1.5 mb-1">
                      <Sparkles className="w-3.5 h-3.5" /> Quick Self-Check
                    </h5>
                    <p className="text-xs text-sky-900/90 dark:text-sky-100/90 leading-relaxed">
                      {explanation.practice_example}
                    </p>
                  </div>
                )}
              </div>

              {explanation.from_notes_summary && (
                <p className="text-xs text-slate-500 dark:text-slate-400 italic border-t border-slate-100 dark:border-slate-800 pt-3">
                  {explanation.from_notes_summary}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
