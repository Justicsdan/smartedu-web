import { type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

interface Props {
  allowedRoles?: string[]
  children: ReactNode
}

export default function ProtectedRoute({ allowedRoles, children }: Props) {
  const { user } = useAuth() as { user: any }
  const location = useLocation()

  if (!user) {
    return <Navigate to="/login" replace />
  }

  const role = (user.role || '').toLowerCase()

  if (role === 'teacher' && user.office && location.pathname.startsWith('/dashboard/teacher')) {
    return <Navigate to="/dashboard/tertiary/lecturer" replace />
  }

  // Super admin bypasses all restrictions
  if (role === 'super_admin' || role === 'superadmin') {
    return <>{children}</>
  }

  if (allowedRoles && allowedRoles.length > 0) {
    const normalizedAllowed = allowedRoles.map(r => r.toLowerCase())
    if (!normalizedAllowed.includes(role)) {
      const target = role === 'student' ? '/dashboard/student'
        : role === 'teacher' ? '/dashboard/teacher'
        : role === 'school_admin' || role === 'schooladmin' ? '/dashboard/schooladmin'
        : '/'
      return <Navigate to={target} replace />
    }
  }

  return <>{children}</>
}
