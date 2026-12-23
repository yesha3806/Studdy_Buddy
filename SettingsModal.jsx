import React, { useEffect, useState } from 'react'
import {
  X,
  Sun,
  Moon,
  Zap,
  Database,
  Cpu,
  ScanText,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Settings,
} from 'lucide-react'
import api, { getApiError } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function SettingsModal({ isOpen, onClose }) {
  const { user, theme, setTheme, updateSettings, logout } = useAuth()
  const [quizCount, setQuizCount] = useState(5)
  const [tokenSaver, setTokenSaver] = useState(true)
  const [selectedTheme, setSelectedTheme] = useState(theme)
  const [health, setHealth] = useState(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    if (isOpen) {
      setQuizCount(Number(user?.default_quiz_count || 5))
      setTokenSaver(user?.token_saver !== false)
      setSelectedTheme(theme)
      setMsg('')
      setErr('')
      api
        .get('/api/health')
        .then((r) => setHealth(r.data))
        .catch(() => setHealth(null))
    }
  }, [isOpen, user, theme])

  if (!isOpen) return null

  const handleSave = async () => {
    setSaving(true)
    setMsg('')
    setErr('')
    try {
      await updateSettings({
        theme: selectedTheme,
        default_quiz_count: quizCount,
        token_saver: tokenSaver,
      })
      setMsg('Settings saved!')
    } catch (error) {
      setTheme(selectedTheme)
      setErr(getApiError(error, 'Could not persist settings to server.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-900 dark:text-white text-base">Settings</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Customize Study Buddy preferences
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {/* Appearance */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
              Appearance
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedTheme('light')
                  setTheme('light')
                }}
                className={`p-3 rounded-2xl border flex items-center justify-center gap-2 text-sm font-semibold transition ${
                  selectedTheme === 'light'
                    ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Sun className="w-4 h-4" /> Light Mode
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedTheme('dark')
                  setTheme('dark')
                }}
                className={`p-3 rounded-2xl border flex items-center justify-center gap-2 text-sm font-semibold transition ${
                  selectedTheme === 'dark'
                    ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Moon className="w-4 h-4" /> Dark Mode
              </button>
            </div>
          </div>

          {/* Default Quiz Count */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
              Default Questions per Quiz
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {[5, 6].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setQuizCount(cnt)}
                  className={`p-3 rounded-2xl border text-sm font-semibold transition ${
                    quizCount === cnt
                      ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cnt} Questions
                </button>
              ))}
            </div>
          </div>

          {/* Token Saver */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-500" /> Token-Saver Mode
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Compresses PDFs/notes & caches quizzes in MySQL to minimize LLM token usage.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTokenSaver((v) => !v)}
              className={`w-12 h-7 rounded-full p-1 transition shrink-0 ${
                tokenSaver ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
              }`}
              aria-label="Toggle token saver"
            >
              <div
                className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  tokenSaver ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* System Status */}
          {health && (
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Engine Status
              </p>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-medium">
                    <Database className="w-3.5 h-3.5" /> MySQL Database
                  </span>
                  <span
                    className={`font-bold flex items-center gap-1 ${
                      health.database?.connected ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                    }`}
                  >
                    {health.database?.connected ? (
                      <><CheckCircle2 className="w-3.5 h-3.5" /> Connected</>
                    ) : (
                      <><AlertCircle className="w-3.5 h-3.5" /> Offline</>
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-medium">
                    <Cpu className="w-3.5 h-3.5" /> LLM Engine
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[200px]">
                    {health.llm?.model}
                  </span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-medium">
                    <ScanText className="w-3.5 h-3.5" /> Tesseract OCR
                  </span>
                  <span
                    className={`font-bold ${
                      health.ocr?.available
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {health.ocr?.available ? 'Ready' : 'Install Needed'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {msg && <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{msg}</p>}
          {err && <p className="text-xs font-medium text-rose-500">{err}</p>}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex-1 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Save Preferences</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose()
                logout()
              }}
              className="px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 text-rose-600 dark:text-rose-300 text-sm font-semibold flex items-center gap-1.5 transition"
            >
              <LogOut className="w-4 h-4" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
