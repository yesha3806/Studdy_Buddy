import React from 'react'
import { Pie } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
} from 'chart.js'
import {
  CheckCircle2,
  XCircle,
  TrendingUp,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  ChevronDown,
  Zap,
  RefreshCw,
  BookOpen,
} from 'lucide-react'
import { getFormatMeta } from '../utils/formatters.js'

ChartJS.register(ArcElement, Tooltip, Legend)

export default function ResultView({
  quiz,
  onClickImprovement,
  onRetryNewQuiz,
  darkMode,
}) {
  const summary = quiz.summary || {
    total: quiz.question_count || 0,
    correct: 0,
    wrong: 0,
    total_marks: 0,
    awarded_marks: 0,
    accuracy: 0,
  }
  const review = quiz.review || { strong_topics: [], weak_topics: [], improvements: [] }
  const fmtMeta = getFormatMeta(quiz.question_format)

  const chartData = {
    labels: ['Right', 'Wrong'],
    datasets: [
      {
        data: [summary.correct, summary.wrong],
        backgroundColor: ['#10b981', '#f43f5e'],
        hoverBackgroundColor: ['#059669', '#e11d48'],
        borderColor: darkMode ? '#0f172a' : '#ffffff',
        borderWidth: 3,
      },
    ],
  }

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          color: darkMode ? '#cbd5e1' : '#334155',
          font: { size: 12, weight: '600', family: 'Plus Jakarta Sans, Inter, sans-serif' },
          padding: 14,
          usePointStyle: true,
          pointStyle: 'circle',
        },
      },
      tooltip: {
        callbacks: {
          label: (ctx) => {
            const val = ctx.parsed || 0
            const pct = summary.total > 0 ? Math.round((val / summary.total) * 100) : 0
            return ` ${ctx.label}: ${val} question${val === 1 ? '' : 's'} (${pct}%)`
          },
        },
      },
    },
  }

  const verdict =
    summary.accuracy >= 80
      ? { label: 'Outstanding!', color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-500/15' }
      : summary.accuracy >= 55
      ? { label: 'Solid Progress', color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-500/15' }
      : { label: 'Keep Practicing', color: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-500/15' }

  return (
    <div className="space-y-5 animate-slide-up">
      {/* Top Result Card: Pie Chart + Side-by-side Review */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-soft overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-800/40">
          <div className="flex items-center gap-2.5">
            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${fmtMeta.badge}`}>
              {fmtMeta.label} Results
            </span>
            <h4 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base">
              {quiz.title}
            </h4>
          </div>
          <button
            type="button"
            onClick={() => onRetryNewQuiz(quiz)}
            className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-500/10 px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            New quiz on this topic
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          {/* Chart.js Pie Chart */}
          <div className="md:col-span-5 flex flex-col items-center">
            <div className="w-full max-w-[260px] h-[250px] relative">
              <Pie data={chartData} options={chartOptions} />
            </div>
          </div>

          {/* Review Right Beside Pie Chart */}
          <div className="md:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className={`px-3 py-1 rounded-full text-xs font-bold ${verdict.bg} ${verdict.color}`}>
                {verdict.label}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Marks: <strong className="text-slate-900 dark:text-white">{summary.awarded_marks}/{summary.total_marks}</strong>
              </span>
            </div>

            <div>
              <h5 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {summary.accuracy}% Accuracy
              </h5>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                You got <strong className="text-emerald-600 dark:text-emerald-400">{summary.correct} right</strong> and{' '}
                <strong className="text-rose-600 dark:text-rose-400">{summary.wrong} wrong</strong> out of{' '}
                <strong>{summary.total}</strong> questions.
              </p>
            </div>

            {/* Right / Wrong stat tiles */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/25 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300 leading-none">
                    {summary.correct}
                  </p>
                  <p className="text-xs font-semibold text-emerald-600/90 dark:text-emerald-400 mt-1">
                    Questions Right
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-rose-50/80 dark:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/25 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-2xl font-extrabold text-rose-700 dark:text-rose-300 leading-none">
                    {summary.wrong}
                  </p>
                  <p className="text-xs font-semibold text-rose-600/90 dark:text-rose-400 mt-1">
                    Questions Wrong
                  </p>
                </div>
              </div>
            </div>

            {/* Token efficiency bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 text-xs">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                Tokens used: <strong>{quiz.tokens_used || 0}</strong>
                {quiz.tokens_saved > 0 && (
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    (saved ~{quiz.tokens_saved})
                  </span>
                )}
              </span>
              <span className="flex items-center gap-1 text-slate-400">
                <ChevronDown className="w-3.5 h-3.5" /> Scroll for detailed review
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Scroll-Down Detailed Review: Strong Topics, Weak Topics & Clickable Improvements */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-soft p-6 space-y-6">
        <div>
          <h4 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
            Detailed Review & Topic Breakdown
          </h4>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Click any improvement card below to get a detailed explanation — or upload your own notes/PDF for a custom walkthrough.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Strong Topics */}
          <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-500/5 border border-emerald-200/70 dark:border-emerald-500/20">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h5 className="font-bold text-sm text-emerald-800 dark:text-emerald-300">
                Strong Topics ({review.strong_topics?.length || 0})
              </h5>
            </div>
            {review.strong_topics?.length > 0 ? (
              <div className="space-y-2.5">
                {review.strong_topics.map((t, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl bg-white dark:bg-slate-900/90 border border-emerald-100 dark:border-emerald-500/20"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white">
                        {t.topic}
                      </span>
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        {t.accuracy}%
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.note}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                Review the weak topics on the right and retry to build your strong areas!
              </p>
            )}
          </div>

          {/* Weak Topics */}
          <div className="p-4 rounded-2xl bg-rose-50/50 dark:bg-rose-500/5 border border-rose-200/70 dark:border-rose-500/20">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <h5 className="font-bold text-sm text-rose-800 dark:text-rose-300">
                Weak Topics ({review.weak_topics?.length || 0})
              </h5>
            </div>
            {review.weak_topics?.length > 0 ? (
              <div className="space-y-2.5">
                {review.weak_topics.map((t, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl bg-white dark:bg-slate-900/90 border border-rose-100 dark:border-rose-500/20"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white">
                        {t.topic}
                      </span>
                      <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                        {t.accuracy}%
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.note}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                No weak topics in this quiz — awesome mastery!
              </p>
            )}
          </div>
        </div>

        {/* Clickable Improvements */}
        {review.improvements?.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              <h5 className="font-bold text-sm text-slate-900 dark:text-white">
                Suggested Improvements (Click any to learn in detail)
              </h5>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {review.improvements.map((imp, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => onClickImprovement(imp, quiz)}
                  className="text-left p-4 rounded-2xl border border-brand-200/80 dark:border-brand-500/30 bg-gradient-to-br from-brand-50/70 to-indigo-50/40 dark:from-brand-500/10 dark:to-slate-800/60 hover:border-brand-400 dark:hover:border-brand-400 hover:shadow-md transition group"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
                      {imp.topic}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                        imp.priority === 'high'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                          : imp.priority === 'medium'
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                      }`}
                    >
                      {imp.priority}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {imp.suggestion}
                  </p>
                  <div className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-brand-600 dark:text-brand-400 group-hover:translate-x-0.5 transition">
                    <span>{imp.action_label || `Explain ${imp.topic}`}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Per-Question Answer Review */}
        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <h5 className="font-bold text-sm text-slate-900 dark:text-white">
            Question-by-Question Review
          </h5>
          <div className="space-y-3">
            {(quiz.questions || []).map((q, idx) => {
              const att = q.attempt
              const isRight = !!att?.is_correct
              return (
                <div
                  key={q.id}
                  className={`p-4 rounded-2xl border ${
                    isRight
                      ? 'border-emerald-200/80 dark:border-emerald-500/25 bg-emerald-50/30 dark:bg-emerald-500/5'
                      : 'border-rose-200/80 dark:border-rose-500/25 bg-rose-50/30 dark:bg-rose-500/5'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      {isRight ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 mt-0.5 shrink-0" />
                      )}
                      <div>
                        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">
                          Q{idx + 1} · {q.topic}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                          {q.question_text}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold shrink-0 text-slate-600 dark:text-slate-300">
                      {att?.marks_awarded ?? 0}/{q.max_marks}
                    </span>
                  </div>

                  <div className="mt-3 pl-6 space-y-1.5 text-xs">
                    <p className="text-slate-600 dark:text-slate-300">
                      <strong>Your answer:</strong> {att?.user_answer || 'Not answered'}
                    </p>
                    <p className="text-slate-700 dark:text-slate-200">
                      <strong>Model / Correct answer:</strong> {q.correct_answer}
                    </p>
                    {att?.feedback && (
                      <p className="text-slate-500 dark:text-slate-400 italic">{att.feedback}</p>
                    )}
                    {!isRight && (
                      <button
                        type="button"
                        onClick={() =>
                          onClickImprovement(
                            {
                              topic: q.topic,
                              suggestion: att?.feedback || q.explanation,
                              priority: 'high',
                            },
                            quiz,
                          )
                        }
                        className="mt-1 inline-flex items-center gap-1 font-bold text-brand-600 dark:text-brand-400 hover:underline"
                      >
                        <Sparkles className="w-3 h-3" />
                        Explain "{q.topic}" in detail
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
