import React, { useState } from 'react'
import {
  CheckCircle2,
  RotateCw,
  Send,
  Loader2,
  ThumbsUp,
  RotateCcw,
  Sparkles,
  BookOpen,
} from 'lucide-react'
import { getFormatMeta } from '../utils/formatters.js'

export default function QuizCard({ quiz, onSubmitQuiz, submitting }) {
  const [answers, setAnswers] = useState({})
  const [flipped, setFlipped] = useState({})
  const [activeCardIdx, setActiveCardIdx] = useState(0)

  const questions = quiz.questions || []
  const fmtMeta = getFormatMeta(quiz.question_format)
  const answeredCount = questions.filter((q) => {
    const val = answers[String(q.id)]
    return val !== undefined && String(val).trim() !== ''
  }).length
  const progressPct = Math.round((answeredCount / Math.max(1, questions.length)) * 100)

  const setAnswer = (qid, value) => {
    setAnswers((prev) => ({ ...prev, [String(qid)]: value }))
  }

  const handleSubmit = () => {
    onSubmitQuiz(quiz.id, answers)
  }

  // Revision Flashcard Mode
  if (quiz.question_format === 'revision') {
    const card = questions[activeCardIdx]
    if (!card) return null
    const isFlipped = !!flipped[card.id]
    const currentChoice = answers[String(card.id)]

    const markCard = (choice) => {
      setAnswer(card.id, choice)
      if (activeCardIdx < questions.length - 1) {
        setTimeout(() => setActiveCardIdx((i) => i + 1), 220)
      }
    }

    return (
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-soft overflow-hidden animate-slide-up">
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${fmtMeta.badge}`}>
                {fmtMeta.label}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Card {activeCardIdx + 1} of {questions.length}
              </span>
            </div>
            <h4 className="font-bold text-slate-900 dark:text-white mt-1 text-sm sm:text-base">
              {quiz.title}
            </h4>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <Sparkles className="w-4 h-4" />
            <span>{answeredCount}/{questions.length} reviewed</span>
          </div>
        </div>

        {/* Progress dots */}
        <div className="px-6 pt-4 flex items-center gap-2">
          {questions.map((q, idx) => {
            const val = answers[String(q.id)]
            const dotClass =
              val === 'got_it'
                ? 'bg-emerald-500'
                : val === 'revise'
                ? 'bg-rose-500'
                : idx === activeCardIdx
                ? 'bg-brand-500'
                : 'bg-slate-200 dark:bg-slate-700'
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setActiveCardIdx(idx)}
                className={`h-2 flex-1 rounded-full transition-all ${dotClass}`}
                title={`Card ${idx + 1}: ${q.topic}`}
              />
            )
          })}
        </div>

        {/* Flashcard */}
        <div className="p-6">
          <div
            className="flashcard-perspective cursor-pointer"
            onClick={() => setFlipped((prev) => ({ ...prev, [card.id]: !prev[card.id] }))}
          >
            <div className={`flashcard-inner relative min-h-[220px] ${isFlipped ? 'is-flipped' : ''}`}>
              {/* Front */}
              <div className="flashcard-face absolute inset-0 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-gradient-to-br from-slate-50 to-white dark:from-slate-800 dark:to-slate-900 p-6 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                    {card.topic}
                  </span>
                  <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
                    <RotateCw className="w-3.5 h-3.5" /> Tap to reveal answer
                  </span>
                </div>
                <p className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug my-4">
                  {card.question_text}
                </p>
                <div className="text-xs text-slate-400">Think of your answer first, then flip!</div>
              </div>

              {/* Back */}
              <div className="flashcard-face flashcard-back absolute inset-0 rounded-2xl border-2 border-emerald-300 dark:border-emerald-600/60 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/60 dark:to-slate-900 p-6 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    Key Takeaway — {card.topic}
                  </span>
                  <span className="text-[11px] text-emerald-600/80 dark:text-emerald-300/80">
                    Tap to flip back
                  </span>
                </div>
                <p className="text-sm sm:text-base font-medium text-slate-800 dark:text-slate-100 leading-relaxed my-3">
                  {card.correct_answer}
                </p>
                {card.key_points?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {card.key_points.map((kp, i) => (
                      <span
                        key={i}
                        className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/60"
                      >
                        {kp}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => markCard('revise')}
                className={`px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 border transition ${
                  currentChoice === 'revise'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/30'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                Need to Revise
              </button>
              <button
                type="button"
                onClick={() => markCard('got_it')}
                className={`px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 border transition ${
                  currentChoice === 'got_it'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30'
                }`}
              >
                <ThumbsUp className="w-4 h-4" />
                Got It
              </button>
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || answeredCount === 0}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-700 hover:to-indigo-700 text-white text-sm font-semibold shadow-sm flex items-center gap-2 disabled:opacity-50 transition"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Calculating...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Finish & View Chart</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    )
  }

  // MCQ / 2 Markers / 5 Markers Mode
  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-soft overflow-hidden animate-slide-up">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/40">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${fmtMeta.badge}`}>
              {fmtMeta.label}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {questions.length} questions · {fmtMeta.marks}
            </span>
            {quiz.generation_mode === 'cached' && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
                Cached · 0 tokens
              </span>
            )}
          </div>
          <h4 className="font-bold text-slate-900 dark:text-white mt-1 text-sm sm:text-base">
            {quiz.title}
          </h4>
        </div>

        <div className="text-right">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
            {answeredCount} / {questions.length} answered
          </p>
          <div className="w-28 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 mt-1 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-brand-500 to-indigo-500 rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Questions list */}
      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
        {questions.map((q, idx) => {
          const current = answers[String(q.id)] || ''
          return (
            <div key={q.id} className="p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-xl bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center gap-1">
                        <BookOpen className="w-3 h-3" /> {q.topic}
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">
                        {q.max_marks} {q.max_marks === 1 ? 'mark' : 'marks'}
                      </span>
                    </div>
                    <p className="text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-white leading-relaxed">
                      {q.question_text}
                    </p>
                  </div>
                </div>
              </div>

              {quiz.question_format === 'mcq' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:pl-10 mt-3">
                  {(q.options || []).map((opt, optIdx) => {
                    const letter = String(opt).trim().charAt(0).toUpperCase()
                    const isSelected = current === letter
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => setAnswer(q.id, letter)}
                        className={`text-left px-4 py-3 rounded-xl border text-sm font-medium transition flex items-center gap-2.5 ${
                          isSelected
                            ? 'border-brand-500 bg-brand-50 text-brand-900 dark:bg-brand-500/20 dark:text-brand-100 ring-2 ring-brand-500/20'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200 hover:border-brand-300 hover:bg-white dark:hover:bg-slate-800'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-brand-600 text-white'
                              : 'bg-white dark:bg-slate-700 text-slate-500 dark:text-slate-300 border border-slate-200 dark:border-slate-600'
                          }`}
                        >
                          {letter}
                        </span>
                        <span className="leading-snug">
                          {String(opt).replace(/^[A-Da-d][\.\)]\s*/, '')}
                        </span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="sm:pl-10 mt-3">
                  <textarea
                    rows={quiz.question_format === '5_marker' ? 5 : 3}
                    value={current}
                    onChange={(e) => setAnswer(q.id, e.target.value)}
                    placeholder={
                      quiz.question_format === '5_marker'
                        ? 'Write a structured answer: definition, key points, and an example...'
                        : 'Write a crisp 2-3 sentence answer including key terms...'
                    }
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white dark:focus:bg-slate-800 transition resize-y"
                  />
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Footer Submit */}
      <div className="px-6 py-4 bg-slate-50/70 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {quiz.tokens_saved > 0
            ? `Token saver saved ~${quiz.tokens_saved} tokens on this quiz.`
            : 'Ready to check your score and weak topics?'}
        </p>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-700 hover:to-indigo-700 text-white text-sm font-semibold shadow-glow flex items-center gap-2 transition disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Grading & analyzing...</span>
            </>
          ) : (
            <>
              <Send className="w-4 h-4" />
              <span>Submit Quiz & See Results</span>
            </>
          )}
        </button>
      </div>
    </div>
  )
}
