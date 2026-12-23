export const FORMAT_OPTIONS = [
  {
    id: 'mcq',
    label: 'MCQ',
    subtitle: 'Multiple choice',
    marks: '1 mark each',
    color: 'from-indigo-500 to-violet-500',
    badge: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
  },
  {
    id: '2_marker',
    label: '2 Markers',
    subtitle: 'Short answers',
    marks: '2 marks each',
    color: 'from-sky-500 to-cyan-500',
    badge: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  },
  {
    id: '5_marker',
    label: '5 Markers',
    subtitle: 'Long answers',
    marks: '5 marks each',
    color: 'from-amber-500 to-orange-500',
    badge: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  },
  {
    id: 'revision',
    label: 'Revision',
    subtitle: 'Flashcards',
    marks: 'Rapid recall',
    color: 'from-emerald-500 to-teal-500',
    badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
]

export function getFormatMeta(formatId) {
  return FORMAT_OPTIONS.find((f) => f.id === formatId) || FORMAT_OPTIONS[0]
}

export function formatRelativeTime(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr.replace(' ', 'T') + (dateStr.includes('Z') ? '' : 'Z'))
  if (Number.isNaN(d.getTime())) return ''
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000)
  if (diffSec < 60) return 'Just now'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function getInitials(name = '', email = '') {
  const src = (name || email || 'SB').trim()
  const parts = src.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return src.slice(0, 2).toUpperCase()
}

export function renderSimpleMarkdown(text = '') {
  // Renders safe inline **bold** segments without dangerouslySetInnerHTML
  const segments = String(text).split(/(\*\*[^*]+\*\*)/g)
  return segments.map((seg, idx) => {
    if (seg.startsWith('**') && seg.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
          {seg.slice(2, -2)}
        </strong>
      )
    }
    return <span key={idx}>{seg}</span>
  })
}
