import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import api, { getApiError } from '../api/client.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [theme, setTheme] = useState(() => localStorage.getItem('sb_theme') || 'light')

  // Sync Tailwind dark mode class
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    localStorage.setItem('sb_theme', theme)
  }, [theme])

  const fetchMe = useCallback(async () => {
    const token = localStorage.getItem('sb_token')
    if (!token) {
      setUser(null)
      setStats(null)
      setLoading(false)
      return
    }
    try {
      const { data } = await api.get('/api/auth/me')
      setUser(data.user)
      setStats(data.stats)
      if (data.user?.theme) {
        setTheme(data.user.theme)
      }
    } catch {
      localStorage.removeItem('sb_token')
      setUser(null)
      setStats(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchMe()
  }, [fetchMe])

  const login = async (email, password) => {
    try {
      const { data } = await api.post('/api/auth/login', { email, password })
      localStorage.setItem('sb_token', data.token)
      setUser(data.user)
      if (data.user?.theme) setTheme(data.user.theme)
      await fetchMe()
      return { ok: true }
    } catch (err) {
      return { ok: false, error: getApiError(err, 'Login failed.') }
    }
  }

  const register = async (email, password, fullName) => {
    try {
      const { data } = await api.post('/api/auth/register', {
        email,
        password,
        full_name: fullName,
      })
      localStorage.setItem('sb_token', data.token)
      setUser(data.user)
      await fetchMe()
      return { ok: true }
    } catch (err) {
      return { ok: false, error: getApiError(err, 'Could not create account.') }
    }
  }

  const logout = () => {
    localStorage.removeItem('sb_token')
    setUser(null)
    setStats(null)
  }

  const updateProfile = async (payload) => {
    const { data } = await api.put('/api/auth/profile', payload)
    setUser(data.user)
    return data
  }

  const updateSettings = async (payload) => {
    const { data } = await api.put('/api/auth/settings', payload)
    setUser(data.user)
    if (data.user?.theme) setTheme(data.user.theme)
    return data
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        stats,
        loading,
        theme,
        setTheme,
        login,
        register,
        logout,
        fetchMe,
        updateProfile,
        updateSettings,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
