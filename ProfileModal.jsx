import React, { useEffect, useState } from 'react'
import {
  X,
  User,
  Target,
  Award,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Loader2,
  Save,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { getApiError } from '../api/client.js'
import { getInitials } from '../utils/formatters.js'

export default function ProfileModal({ isOpen, onClose }) {
  const { user, stats, updateProfile, fetchMe } = useAuth()
  const [fullName, setFullName] = useState('')
  const [studyGoal, setStudyGoal] = useState('')
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (isOpen) {
      setFullName(user?.full_name || '')
      setStudyGoal(user?.study_goal || '')
      setFeedback('')
      setError('')
      fetchMe()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  if (!isOpen) return null

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setFeedback('')
    setError('')
    try {
      await updateProfile({ full_name: fullName, study_goal: studyGoal })
      setFeedback('Profile updated!')
    } catch (err) {
      setError(getApiError(err, 'Failed to update profile.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-brand-600 to-violet-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm font-extrabold text-base flex items-center justify-center border border-white/25">
              {getInitials(user?.full_name, user?.email)}
            </div>
            <div>
              <h3 className="text-lg font-extrabold leading-tight">
                {user?.full_name || 'Student Profile'}
              </h3>
              <p className="text-xs text-indigo-100">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/15 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {/* Stats strip */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 text-center">
              <p className="text-xl font-extrabold text-slate-900 dark:text-white">
                {stats?.total_quizzes ?? 0}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Quizzes</p>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-center">
              <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300">
                {stats?.overall_accuracy ?? 0}%
              </p>
              <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">Accuracy</p>
            </div>
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-500/10 text-center">
              <p className="text-xl font-extrabold text-amber-700 dark:text-amber-300 flex items-center justify-center gap-1">
                <Zap className="w-4 h-4" />
                {stats?.total_tokens_saved ?? 0}
              </p>
              <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">Tokens Saved</p>
            </div>
          </div>

          {/* Strong & Weak overview */}
          {(stats?.strong_topics?.length > 0 || stats?.weak_topics?.length > 0) && (
            <div className="space-y-3">
              {stats?.strong_topics?.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 mb-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Strong Areas
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {stats.strong_topics.map((t, i) => (
                      <span
                        key={i}
                        className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      >
                        {t.topic} · {t.accuracy}%
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {stats?.weak_topics?.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5 mb-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> Focus Areas
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {stats.weak_topics.map((t, i) => (
                      <span
                        key={i}
                        className="text-xs font-semibold px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      >
                        {t.topic} · {t.accuracy}%
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Edit form */}
          <form onSubmit={handleSave} className="space-y-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" /> Display Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5" /> Study Goal
              </label>
              <input
                type="text"
                value={studyGoal}
                onChange={(e) => setStudyGoal(e.target.value)}
                placeholder="e.g. Score 90%+ in Semester Finals"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            {feedback && (
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <Award className="w-3.5 h-3.5" /> {feedback}
              </p>
            )}
            {error && <p className="text-xs font-medium text-rose-500">{error}</p>}

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Profile</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
