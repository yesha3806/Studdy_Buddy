import React from 'react'
import {
  BookOpenCheck,
  Plus,
  MessageSquare,
  Settings,
  PanelLeftClose,
  Trash2,
  History,
  UserCircle2,
  Sparkles,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { formatRelativeTime, getFormatMeta, getInitials } from '../utils/formatters.js'

export default function Sidebar({
  isOpen,
  onClose,
  chats,
  activeChatId,
  onSelectChat,
  onNewChat,
  onDeleteChat,
  onOpenProfile,
  onOpenSettings,
}) {
  const { user } = useAuth()

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[2px] lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 flex flex-col w-72 bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 transition-all duration-300 ease-out shrink-0 ${
          isOpen
            ? 'translate-x-0 lg:w-72 opacity-100'
            : '-translate-x-full lg:translate-x-0 lg:w-0 lg:overflow-hidden lg:border-r-0 opacity-0 lg:opacity-0'
        }`}
      >
        <div className="flex flex-col h-full w-72">
          {/* Header: Brand + Close Sidebar button */}
          <div className="px-4 pt-4 pb-3 flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 flex items-center justify-center text-white shadow-sm">
                <BookOpenCheck className="w-5 h-5" />
              </div>
              <div className="leading-tight">
                <span className="font-extrabold text-sm tracking-tight text-slate-900 dark:text-white block">
                  Study Buddy
                </span>
                <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-400" /> Smart Quiz Studio
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              title="Close sidebar"
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>

          {/* Profile button + Add New Chat button */}
          <div className="p-3 space-y-2.5 border-b border-slate-100 dark:border-slate-800/80">
            <button
              type="button"
              onClick={onOpenProfile}
              className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 transition text-left group"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white font-bold text-xs flex items-center justify-center shrink-0">
                {getInitials(user?.full_name, user?.email)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {user?.full_name || 'Student'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user?.email}
                </p>
              </div>
              <UserCircle2 className="w-4 h-4 text-slate-400 group-hover:text-brand-600 dark:group-hover:text-brand-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={onNewChat}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-700 hover:to-indigo-700 text-white text-sm font-semibold shadow-sm transition active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              <span>New Study Chat</span>
            </button>
          </div>

          {/* Middle: Chat History */}
          <div className="flex-1 overflow-y-auto px-3 py-3">
            <div className="flex items-center gap-1.5 px-2 mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <History className="w-3.5 h-3.5" />
              <span>History</span>
              <span className="ml-auto text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                {chats.length}
              </span>
            </div>

            {chats.length === 0 ? (
              <div className="px-3 py-8 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                <MessageSquare className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  No chats yet
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Start a new study chat to generate quizzes.
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                {chats.map((chat) => {
                  const isActive = chat.id === activeChatId
                  const fmtMeta = chat.last_format ? getFormatMeta(chat.last_format) : null
                  return (
                    <div
                      key={chat.id}
                      onClick={() => onSelectChat(chat.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') onSelectChat(chat.id)
                      }}
                      className={`group flex items-start gap-2.5 p-2.5 rounded-xl cursor-pointer transition ${
                        isActive
                          ? 'bg-brand-50 dark:bg-brand-500/15 border border-brand-200/80 dark:border-brand-500/30'
                          : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60 border border-transparent'
                      }`}
                    >
                      <MessageSquare
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          isActive
                            ? 'text-brand-600 dark:text-brand-400'
                            : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-semibold truncate ${
                            isActive
                              ? 'text-brand-800 dark:text-brand-200'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {chat.title || 'New Study Chat'}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="text-[10px] text-slate-400">
                            {formatRelativeTime(chat.updated_at)}
                          </span>
                          {fmtMeta && (
                            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${fmtMeta.badge}`}>
                              {fmtMeta.label}
                            </span>
                          )}
                          {chat.best_accuracy !== null && chat.best_accuracy !== undefined && (
                            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                              {Math.round(chat.best_accuracy)}%
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onDeleteChat(chat.id)
                        }}
                        title="Delete chat"
                        className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Bottom: Settings Button */}
          <div className="p-3 border-t border-slate-100 dark:border-slate-800/80">
            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition"
            >
              <Settings className="w-4 h-4 text-slate-400" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
