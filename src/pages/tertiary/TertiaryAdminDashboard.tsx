import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { dbProxy } from '../../lib/dbProxy'
import { useAuth } from '../../contexts/AuthContext'
import {
  BookOpen, Users, GraduationCap, KeyRound,
  AlertCircle, CheckCircle2, ArrowRight, Layers
} from 'lucide-react'

export default function UniAdminDashboard() {
  const { user } = useAuth() as { user: any }
  const schoolId: string = user?.school_id || user?.schoolId || user?.id || ''

  const [courses, setCourses] = useState<any[]>([])
  const [students, setStudents] = useState<any[]>([])
  const [lecturersCount, setLecturersCount] = useState<number>(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const loadData = async () => {
    if (!schoolId) {
      setLoading(false)
      setError('School ID was not found on your session. Please sign out and sign in again.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const [coursesRes, studentsRes, lecturersRes] = await Promise.all([
        dbProxy.from('uni_courses').select('*').eq('school_id', schoolId).order('course_code'),
        dbProxy.from('students').select('id, first_name, last_name, admission_no').eq('school_id', schoolId).order('first_name'),
        dbProxy.from('teachers').select('id').eq('school_id', schoolId),
      ])
      if (coursesRes.error) throw coursesRes.error
      if (studentsRes.error) throw studentsRes.error
      setCourses(coursesRes.data || [])
      setStudents(studentsRes.data || [])
      setLecturersCount(lecturersRes.count ?? lecturersRes.data?.length ?? 0)
    } catch (e: any) {
      setError(e.message || 'Failed to load university overview')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [schoolId])

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] bg-gradient-to-br from-slate-50 via-white to-violet-50/40">
        <div className="flex flex-col items-center gap-4">
          <div className="w-14 h-14 border-4 border-violet-600 border-t-transparent rounded-full animate-spin shadow-lg shadow-violet-500/20" />
          <span className="text-sm font-semibold text-slate-700">Loading university dashboard...</span>
        </div>
      </div>
    )
  }

  const totalCredits = courses.reduce((sum, c) => sum + (Number(c.credit_units) || 0), 0)

  const kpiCards = [
    {
      label: 'Courses',
      value: courses.length,
      hint: 'Active curriculum units',
      icon: BookOpen,
      iconWrap: 'bg-violet-50 text-violet-600 ring-1 ring-violet-200/80',
      accentTop: 'from-violet-500 to-purple-500',
    },
    {
      label: 'Total Credit Units',
      value: totalCredits,
      hint: 'Combined course weight',
      icon: Layers,
      iconWrap: 'bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/80',
      accentTop: 'from-indigo-500 to-blue-500',
    },
    {
      label: 'Lecturers',
      value: lecturersCount,
      hint: 'Assigned academic staff',
      icon: GraduationCap,
      iconWrap: 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80',
      accentTop: 'from-emerald-500 to-teal-500',
    },
    {
      label: 'Students',
      value: students.length,
      hint: 'Enrolled undergraduates',
      icon: Users,
      iconWrap: 'bg-amber-50 text-amber-600 ring-1 ring-amber-200/80',
      accentTop: 'from-amber-500 to-orange-500',
    },
  ]

  const workspaces = [
    {
      title: 'Courses',
      description: 'Manage course codes, credit units, levels (100-500), and semesters.',
      to: '/dashboard/tertiary/admin/courses',
      icon: BookOpen,
      badge: `${courses.length} active`,
      iconWrap: 'bg-violet-50 text-violet-600 ring-1 ring-violet-200/70 group-hover:bg-violet-600 group-hover:text-white',
      cardHover: 'hover:border-violet-300 hover:shadow-violet-500/5',
    },
    {
      title: 'Lecturers',
      description: 'Manage university lecturers and course teaching assignments.',
      to: '/dashboard/tertiary/admin/teachers',
      icon: GraduationCap,
      badge: `${lecturersCount} staff`,
      iconWrap: 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70 group-hover:bg-emerald-600 group-hover:text-white',
      cardHover: 'hover:border-emerald-300 hover:shadow-emerald-500/5',
    },
    {
      title: 'Students',
      description: 'View enrolled students and matriculation records.',
      to: '/dashboard/tertiary/admin/students',
      icon: Users,
      badge: `${students.length} enrolled`,
      iconWrap: 'bg-amber-50 text-amber-600 ring-1 ring-amber-200/70 group-hover:bg-amber-600 group-hover:text-white',
      cardHover: 'hover:border-amber-300 hover:shadow-amber-500/5',
    },
    {
      title: 'Credentials',
      description: 'Generate and manage usernames, lecturer passwords, and student PINs.',
      to: '/dashboard/tertiary/credentials',
      icon: KeyRound,
      badge: 'Access control',
      iconWrap: 'bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/70 group-hover:bg-indigo-600 group-hover:text-white',
      cardHover: 'hover:border-indigo-300 hover:shadow-indigo-500/5',
    },
  ]

  return (
    <div className="px-3 sm:px-5 lg:px-6 pt-7 sm:pt-8 pb-6 max-w-6xl mx-auto space-y-6 bg-gradient-to-br from-slate-50 via-white to-violet-50/35 min-h-screen">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-normal text-slate-900">
            University Admin
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {user?.school_name || user?.institution_name || 'Tertiary Institution'} — Executive overview and quick module access
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-red-50/90 border border-red-200/80 text-red-700 text-xs sm:text-sm shadow-sm">
          <AlertCircle size={16} className="flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-emerald-50/90 border border-emerald-200/80 text-emerald-700 text-xs sm:text-sm shadow-sm">
          <CheckCircle2 size={16} className="flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon
          return (
            <div
              key={card.label}
              className="group relative overflow-hidden bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-sm hover:shadow-md hover:border-slate-300 transition-all duration-200"
            >
              <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${card.accentTop} opacity-85 group-hover:opacity-100 transition-opacity`} />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {card.label}
                  </p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1.5 tabular-nums tracking-tight leading-none">
                    {card.value}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-2 truncate">
                    {card.hint}
                  </p>
                </div>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-transform duration-200 group-hover:scale-105 ${card.iconWrap}`}>
                  <Icon size={18} strokeWidth={2.2} />
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            Institutional Workspaces
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Open a workspace to manage full records, course assignments, or login credentials.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {workspaces.map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`group flex items-start justify-between gap-3.5 p-4 sm:p-5 rounded-xl border border-slate-200/80 bg-white ${item.cardHover} hover:shadow-md hover:-translate-y-0.5 transition-all duration-200`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors duration-200 ${item.iconWrap}`}>
                    <Icon size={19} strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900 group-hover:text-violet-700 transition-colors">
                        {item.title}
                      </span>
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100/90 text-slate-700 border border-slate-200/70 tabular-nums">
                        {item.badge}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>
                <ArrowRight
                  size={17}
                  className="text-slate-400 group-hover:text-violet-600 group-hover:translate-x-0.5 flex-shrink-0 mt-1 transition-all"
                />
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}
