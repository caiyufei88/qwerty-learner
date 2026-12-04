import { reviewModeInfoAtom } from '@/store'
import type { AuthUser } from '@/utils/auth'
import { AUTH_SESSION_KEY, clearStoredSession, loginAccount, readStoredSession, registerAccount } from '@/utils/auth'
import { useSetAtom } from 'jotai'
import type { PropsWithChildren } from 'react'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

type AuthContextValue = {
  user: AuthUser | null
  login: (name: string, password: string) => Promise<void>
  register: (name: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<AuthUser | null>(readStoredSession)
  const setReviewModeInfo = useSetAtom(reviewModeInfoAtom)

  const clearCollectionReview = useCallback(() => {
    setReviewModeInfo((review) => (review.collection ? { ...review, isReviewMode: false } : review))
  }, [setReviewModeInfo])

  useEffect(() => {
    const syncSession = (event: StorageEvent) => {
      if (event.key !== AUTH_SESSION_KEY) return
      const nextUser = readStoredSession()
      if (nextUser?.id !== user?.id) clearCollectionReview()
      setUser(nextUser)
    }
    window.addEventListener('storage', syncSession)
    return () => window.removeEventListener('storage', syncSession)
  }, [clearCollectionReview, user?.id])

  const login = useCallback(async (name: string, password: string) => {
    setUser(await loginAccount(name, password))
  }, [])

  const register = useCallback(async (name: string, password: string) => {
    setUser(await registerAccount(name, password))
  }, [])

  const logout = useCallback(() => {
    clearCollectionReview()
    clearStoredSession()
    setUser(null)
  }, [clearCollectionReview])

  const value = useMemo(() => ({ user, login, register, logout }), [login, logout, register, user])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
