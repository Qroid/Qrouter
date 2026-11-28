import { useState, useEffect, useCallback, useRef } from 'react'
import { adminAPI } from '../services/api'
import type { User } from '../types'

const AUTH_STATE_CHANGE_EVENT = 'qrouter:auth-state-change'

export const useAuth = () => {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const initialized = useRef(false)

  useEffect(() => {
    const syncAuthState = () => {
      const token = localStorage.getItem('auth_token')
      const savedUser = localStorage.getItem('user')

      if (!token || !savedUser) {
        setUser(null)
        return
      }

      try {
        setUser(JSON.parse(savedUser))
      } catch {
        setUser(null)
      }
    }

    window.addEventListener(AUTH_STATE_CHANGE_EVENT, syncAuthState)
    window.addEventListener('storage', syncAuthState)

    if (!initialized.current) {
      initialized.current = true

      const initAuth = async () => {
        try {
          const token = localStorage.getItem('auth_token')
          const savedUser = localStorage.getItem('user')
          const lastVerified = localStorage.getItem('last_token_verified')
          const now = Date.now()

          if (token && savedUser) {
            const parsedUser = JSON.parse(savedUser)
            setUser(parsedUser)

            // Only verify token if it hasn't been verified in the last 5 minutes
            if (!lastVerified || now - parseInt(lastVerified) > 5 * 60 * 1000) {
              try {
                const response = await adminAPI.getProfile()
                if (response.success && response.data) {
                  setUser(response.data)
                  localStorage.setItem('user', JSON.stringify(response.data))
                  localStorage.setItem('last_token_verified', now.toString())
                }
              } catch (error: any) {
                // Only clear storage if it's an auth error, not rate limiting
                if (error.response?.status === 401 || error.response?.status === 403) {
                  localStorage.removeItem('auth_token')
                  localStorage.removeItem('user')
                  localStorage.removeItem('last_token_verified')
                  setUser(null)
                }
                // For rate limiting (429) or other errors, keep the user logged in
              }
            }
          }
        } catch (error) {
          console.error('Auth initialization error:', error)
        } finally {
          setLoading(false)
        }
      }

      initAuth()
    }

    return () => {
      window.removeEventListener(AUTH_STATE_CHANGE_EVENT, syncAuthState)
      window.removeEventListener('storage', syncAuthState)
    }
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    try {
      const response = await adminAPI.login({ username, password })
      if (response.success && response.data) {
        const { user, token } = response.data
        localStorage.setItem('auth_token', token)
        localStorage.setItem('user', JSON.stringify(user))
        localStorage.setItem('last_token_verified', Date.now().toString())
        setUser(user)
        window.dispatchEvent(new Event(AUTH_STATE_CHANGE_EVENT))
        return { success: true }
      }
      return { success: false, error: 'Login failed' }
    } catch (error: any) {
      return { 
        success: false, 
        error: error.response?.data?.error || 'Login failed' 
      }
    }
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem('auth_token')
    localStorage.removeItem('user')
    localStorage.removeItem('last_token_verified')
    setUser(null)
    initialized.current = false
    window.dispatchEvent(new Event(AUTH_STATE_CHANGE_EVENT))
  }, [])

  return {
    user,
    loading,
    login,
    logout,
    isAuthenticated: !!user,
    isAdmin: user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN'
  }
}

export default useAuth
