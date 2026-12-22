import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { dbProxy } from '../lib/dbProxy'
import { detectDeviceTimeZone } from '../lib/schoolTime'

interface AuthUser {
  id: string
  role: string
  [key: string]: any
}

interface AuthCtx {
  user: AuthUser | null
  token: string | null
  login: (token: string, user: AuthUser) => void
  logout: () => void
}

const Ctx = createContext<AuthCtx>({} as AuthCtx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('smartedu_token'))
  const [user, setUser] = useState<AuthUser | null>(() => {
    const u = localStorage.getItem('smartedu_user')
    return u ? JSON.parse(u) : null
  })

  const login = (t: string, u: AuthUser) => {
    setToken(t)
    setUser(u)
    localStorage.setItem('smartedu_token', t)
    localStorage.setItem('smartedu_user', JSON.stringify(u))
  }

  useEffect(() => {
    if (!user || !token) return
    const role = String(user.role || '')
    if (!['school_admin', 'admin', 'teacher', 'staff'].includes(role)) return
    const schoolId = user.school_id || user.schoolId || (role === 'school_admin' ? user.id : '')
    const deviceTz = detectDeviceTimeZone()
    if (!schoolId || !deviceTz || deviceTz === 'UTC') return
    const key = 'smartedu_tz_checked_' + schoolId
    if (sessionStorage.getItem(key)) return
    ;(async () => {
      try {
        const { data } = await dbProxy.from('school_settings').select('id, timezone').eq('school_id', schoolId)
        const row = (data || [])[0]
        if (row?.timezone && row.timezone !== 'UTC') { sessionStorage.setItem(key, '1'); return }
        const res = row?.id
          ? await dbProxy.from('school_settings').update({ timezone: deviceTz }).eq('id', row.id)
          : await dbProxy.from('school_settings').insert({ school_id: schoolId, timezone: deviceTz, locale: navigator.language?.slice(0, 2) || 'en' })
        if (!res.error) sessionStorage.setItem(key, '1')
        else console.warn('Automatic timezone save failed', res.error)
      } catch {}
    })()
  }, [user, token])

  const logout = () => {
    setToken(null)
    setUser(null)
    localStorage.removeItem('smartedu_token')
    localStorage.removeItem('smartedu_user')
  }

  return <Ctx.Provider value={{ user, token, login, logout }}>{children}</Ctx.Provider>
}

export const useAuth = () => useContext(Ctx)
