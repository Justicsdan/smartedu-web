import { useState, useEffect, useMemo } from "react"
import { dbProxy } from '../../lib/dbProxy'
import { useAuth } from '../../contexts/AuthContext'
import {
  KeyRound, RefreshCw, Copy, Eye, Printer, Loader2, AlertCircle,
  CheckCircle, Users, GraduationCap, Search, X, ClipboardCheck,
} from 'lucide-react'

interface Teacher {
  id: string
  first_name: string
  last_name: string
  staff_id: string
  username: string | null
  password: string | null
  email: string | null
  is_active: boolean
  last_login: string | null
}

interface Student {
  id: string
  first_name: string
  last_name: string
  middle_name: string | null
  admission_no: string
  matric_number: string | null
  pin: string | null
  password: string | null
  class_id: string | null
  is_active: boolean
  last_login: string | null
}

type Tab = 'teachers' | 'students'

function teacherName(t: Teacher): string {
  return `${t.first_name ?? ''} ${t.last_name ?? ''}`.trim()
}

function studentName(s: Student): string {
  return [s.first_name, s.middle_name, s.last_name].filter(Boolean).join(' ').trim()
}

// Mirrors Flutter _generateStrongPassword: Tchr@<6 digits>!
function generateStrongPassword(): string {
  let digits = ''
  for (let i = 0; i < 6; i++) digits += Math.floor(Math.random() * 10)
  return `Tchr@${digits}!`
}

// Mirrors Flutter _generatePin: 4-digit random
function generatePin(): string {
  return String(Math.floor(Math.random() * 9000) + 1000)
}

// Mirrors Flutter _needsRegen: bcrypt hash OR teacher password matching ^\d{4}$
function needsRegen(secret: string, isTeacher: boolean): boolean {
  if (!secret) return true
  if (secret.startsWith('$2')) return true
  if (isTeacher && /^\d{4}$/.test(secret)) return true
  return false
}

// Mirrors Flutter username generator
function makeUniqueUsername(item: any, isTeacher: boolean, existingUsernames: Set<string>): string {
  const fn = (item.first_name || '').toString().toLowerCase().replace(/[^a-z]/g, '')
  const ln = (item.last_name || '').toString().toLowerCase().replace(/[^a-z]/g, '')
  const idPart = (item.staff_id || item.admission_no || '').toString().toLowerCase().replace(/[^a-z0-9]/g, '').slice(-4)
  const base = [fn, ln].filter(Boolean).join('.') || (isTeacher ? 'lec' : 'stu')
  let candidate = existingUsernames.has(base) && idPart ? `${base}.${idPart}` : base
  let n = 2
  while (existingUsernames.has(candidate)) {
    candidate = `${base}${n}`
    n += 1
  }
  existingUsernames.add(candidate)
  return candidate
}

function makeUsername(item: any, isTeacher: boolean): string {
  const fn = (item.first_name || '').toString().toLowerCase().replace(/[^a-z]/g, '')
  const ln = (item.last_name || '').toString().toLowerCase().replace(/[^a-z]/g, '')
  const adm = (item.admission_no || '').toString().toLowerCase().replace(/[^a-z0-9]/g, '')
  if (isTeacher) {
    return `${fn}${ln ? `_${ln}` : ''}`
  }
  return (item.admission_no || '').toString()
}

async function copyToClipboard(text: string, label: string, onDone: (msg: string) => void, onError?: (msg: string) => void) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
    } else {
      const area = document.createElement('textarea')
      area.value = text
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.focus()
      area.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(area)
      if (!ok) throw new Error('Copy command failed')
    }
    onDone(`${label} copied to clipboard`)
  } catch {
    if (onError) onError(`Failed to copy ${label}. Select the text and copy manually.`)
    else onDone(`Failed to copy ${label}`)
  }
}

export default function CredentialsPage() {
  const { user } = useAuth()
  const schoolId = user?.school_id || user?.schoolId || (user?.role === 'school_admin' ? user?.id : '') || ''
  const office = String(user?.office || '')
  const canStaffCredentials = !window.location.pathname.startsWith('/dashboard/tertiary') || user?.role === 'school_admin' || office === 'ict_officer'
  const canStudentCredentials = !window.location.pathname.startsWith('/dashboard/tertiary') || user?.role === 'school_admin' || ['ict_officer','admission_officer','records_officer'].includes(office)
  const [schoolProfile, setSchoolProfile] = useState<any>(null)

  const isTertiary = typeof window !== 'undefined' && window.location.pathname.startsWith('/dashboard/tertiary')
  const [tab, setTab] = useState<Tab>(canStaffCredentials ? 'teachers' : 'students')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [classes, setClasses] = useState<any[]>([])

  const [search, setSearch] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const [loadingIds, setLoadingIds] = useState<Set<string>>(new Set())
  const [bulkGenerating, setBulkGenerating] = useState(false)
  const [viewing, setViewing] = useState<{ item: any; isTeacher: boolean } | null>(null)

  useEffect(() => {
    if (!schoolId) return
    ;(async () => {
      setLoading(true)
      try {
        const [tRes, sRes, cRes, schRes] = await Promise.all([
          canStaffCredentials ? dbProxy.rpc('get_teacher_credentials', { p_school_id: schoolId }) : Promise.resolve({ data: [], error: null }),
          canStudentCredentials ? dbProxy.rpc('get_student_credentials', { p_school_id: schoolId }) : Promise.resolve({ data: [], error: null }),
          dbProxy.from('classes').select('id, name, section').eq('school_id', schoolId).order('name'),
        dbProxy.from('schools').select('id, name, logo_url, address, motto').eq('id', schoolId).maybeSingle(),
        ])
        if (tRes.error) throw tRes.error
        if (sRes.error) throw sRes.error
        if (cRes.error) throw cRes.error
        // Handle both shapes: array directly OR { data: [...] }
        const tData = Array.isArray(tRes.data) ? tRes.data : (tRes.data && Array.isArray(tRes.data.data) ? tRes.data.data : [])
        const sData = Array.isArray(sRes.data) ? sRes.data : (sRes.data && Array.isArray(sRes.data.data) ? sRes.data.data : [])
        setTeachers(tData as Teacher[])
        setStudents(sData as Student[])
        setClasses(cRes.data || [])
      if (schRes?.data) setSchoolProfile(schRes.data)
      } catch (e: any) {
        setError(e.message || 'Failed to load')
      } finally {
        setLoading(false)
      }
    })()
  }, [schoolId])

  const classMap = useMemo(() => {
    const m: Record<string, any> = {}
    for (const c of classes) m[c.id] = c
    return m
  }, [classes])

  const filteredTeachers = useMemo(() => {
    if (!search.trim()) return teachers
    const q = search.toLowerCase()
    return teachers.filter(t => {
      const name = teacherName(t).toLowerCase()
      const uname = (t.username || '').toLowerCase()
      const staff = (t.staff_id || '').toLowerCase()
      return name.includes(q) || uname.includes(q) || staff.includes(q)
    })
  }, [teachers, search])

  const filteredStudents = useMemo(() => {
    let list = students
    if (classFilter) list = list.filter(s => s.class_id === classFilter)
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(s => {
        const name = studentName(s).toLowerCase()
        const adm = (s.admission_no || '').toLowerCase()
        const matric = (s.matric_number || '').toLowerCase()
        return name.includes(q) || adm.includes(q) || matric.includes(q)
      })
    }
    return list
  }, [students, search, classFilter])

  const teachersMissing = teachers.filter(t => !t.username || !t.password).length
  const studentsMissing = students.filter(s => isTertiary ? !s.password : !s.pin).length

  const regenerateOne = async (item: any, isTeacher: boolean) => {
    setLoadingIds(prev => new Set(prev).add(item.id))
    setError('')
    try {
      const secret = isTeacher || isTertiary ? generateStrongPassword().replace('Tchr@','Stud@') : generatePin()
      const updates: Record<string, string> = {}
      if (isTeacher) {
        updates.password = secret
      } else {
        if (isTertiary) updates.password = secret
        else updates.pin = secret
      }
      if (isTeacher && !item.username) {
        updates.username = makeUniqueUsername(item, isTeacher, new Set([...teachers.map((t: any) => (t.username || '').toLowerCase()), ]))
      }
      const { error } = await dbProxy
        .from(isTeacher ? 'teachers' : 'students')
        .update(updates)
        .eq('id', item.id)
      if (error) throw error

      if (isTeacher) {
        const { data: all } = await dbProxy.rpc('get_teacher_credentials', { p_school_id: schoolId })
        const data = (all || []).find((r: any) => r.id === item.id)
        if (data) setTeachers(prev => prev.map(t => t.id === item.id ? data as Teacher : t))
      } else {
        const { data: allS } = await dbProxy.rpc('get_student_credentials', { p_school_id: schoolId })
        const data = (allS || []).find((r: any) => r.id === item.id)
        if (data) setStudents(prev => prev.map(s => s.id === item.id ? data as Student : s))
      }
      setSuccessMsg(`New ${isTeacher || isTertiary ? 'password' : 'PIN'} generated`)
      setViewing(null)
    } catch (e: any) {
      setError(e.message || 'Regenerate failed')
    } finally {
      setLoadingIds(prev => {
        const next = new Set(prev)
        next.delete(item.id)
        return next
      })
    }
  }

  const generateMissing = async (isTeacher: boolean) => {
    const items = isTeacher ? teachers : students
    const missing = items.filter((it: any) => isTeacher ? (!it.username || !it.password) : (isTertiary ? !it.password : !it.pin))
    if (missing.length === 0) {
      setSuccessMsg('All already have credentials')
      return
    }
    setBulkGenerating(true); setError('')
    try {
      for (const it of missing) {
        const updates: Record<string, string> = {}
        if (isTeacher && !it.username) {
          updates.username = makeUniqueUsername(it, isTeacher, new Set([...teachers.map((t: any) => (t.username || '').toLowerCase()), ]))
        }
        if (isTeacher) {
          updates.password = generateStrongPassword()
        } else {
          if (isTertiary) updates.password = generateStrongPassword().replace('Tchr@','Stud@')
          else updates.pin = generatePin()
        }
        const { error } = await dbProxy
          .from(isTeacher ? 'teachers' : 'students')
          .update(updates)
          .eq('id', it.id)
        if (error) throw error
      }
      const rpcName = isTeacher ? 'get_teacher_credentials' : 'get_student_credentials'
      const { data: fresh, error: reloadError } = await dbProxy.rpc(rpcName, { p_school_id: schoolId })
      if (reloadError) throw reloadError
      const freshRows = Array.isArray(fresh) ? fresh : (fresh && Array.isArray(fresh.data) ? fresh.data : [])
      if (isTeacher) setTeachers(freshRows as Teacher[])
      else setStudents(freshRows as Student[])
      setSuccessMsg(`Generated credentials for ${missing.length} ${isTeacher ? (isTertiary ? 'staff' : 'teacher(s)') : 'student(s)'}`)
    } catch (e: any) {
      setError(e.message || 'Bulk generate failed')
    } finally {
      setBulkGenerating(false)
    }
  }

  const printSlips = (isTeacher: boolean) => {
    const items = isTeacher ? filteredTeachers : filteredStudents
    if (items.length === 0) return
    const win = window.open('', '_blank', 'width=800,height=900')
    if (!win) return
    const secretLabel = isTeacher || isTertiary ? 'Password' : 'PIN'
    const slips = items.map((it: any, i: number) => {
      const name = isTeacher ? teacherName(it as Teacher) : studentName(it as Student)
      const username = isTeacher ? (it.username || '(not set)') : (isTertiary ? (it.matric_number || '(not set)') : (it.admission_no || '(not set)'))
      const secret = isTeacher || isTertiary ? (it.password || '(not set)') : (it.pin || '(not set)')
      const cls = !isTeacher && it.class_id ? classMap[it.class_id]?.name || '' : ''
      return `
        <div style="page-break-inside: avoid; break-inside: avoid; padding: 12px 14px; border: 1px dashed #9ca3af; border-radius: 8px; font-family: Arial, sans-serif;">
          <div style="text-align: center; border-bottom: 2px solid #0D9488; padding-bottom: 6px; margin-bottom: 8px;">
            <h2 style="color: #0D9488; margin: 0; font-size: 15px;">${schoolProfile?.name || user?.name || user?.school_name || 'School'} — ${isTeacher ? 'Teacher' : 'Student'} Credentials</h2>
            <p style="color: #6b7280; margin: 4px 0 0; font-size: 12px;">Keep this safe — do not share</p>
          </div>
          <table style="width: 100%; font-size: 12.5px; border-collapse: collapse;">
            <tr><td style="padding: 3px 0; color: #6b7280; width: 120px;">Name:</td><td style="font-weight: 600;">${name}</td></tr>
            ${cls ? `<tr><td style="padding: 3px 0; color: #6b7280;">Class:</td><td>${cls}</td></tr>` : ''}
            ${!isTeacher ? `<tr><td style="padding: 3px 0; color: #6b7280;">${isTertiary ? 'Matric No' : 'Admission No'}:</td><td style="font-family: monospace; font-weight: 700; color: #0D9488;">${username}</td></tr>` : ''}
            ${isTeacher && it.staff_id ? `<tr><td style="padding: 3px 0; color: #6b7280;">Staff ID:</td><td>${it.staff_id}</td></tr>` : ''}
            ${isTeacher ? `<tr><td style="padding: 3px 0; color: #6b7280;">Username:</td><td style="font-family: monospace; font-weight: 600; color: #0D9488;">${username}</td></tr>` : ''}
            <tr><td style="padding: 3px 0; color: #6b7280;">${secretLabel}:</td><td style="font-family: monospace; font-weight: 700; color: #dc2626; font-size: 16px;">${secret}</td></tr>
          </table>
          <p style="margin: 6px 0 0; font-size: 10px; color: #9ca3af; text-align: center;">Use ${isTeacher ? 'Username and Password' : isTertiary ? 'Matric No and Password' : 'Admission No and PIN'} to login. Slip ${i + 1} of ${items.length}</p>
        </div>
      `
    }).join('')
    win.document.write(`
      <html>
        <head>
          <title>${isTeacher ? 'Teacher' : 'Student'} Credentials</title>
          <style>@page { margin: 10mm; } @media print { body { margin: 0; } } body { margin: 0; } .slips { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }</style>
        </head>
        <body><div class="slips">${slips}</div></body>
      </html>
    `)
    win.document.close()
    setTimeout(() => win.print(), 500)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] bg-gradient-to-br from-slate-50 via-white to-indigo-50/30">
        <div className="flex flex-col items-center gap-4">
          <div className="w-14 h-14 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin shadow-lg shadow-indigo-500/20" />
          <span className="text-sm font-semibold text-slate-700">Loading credentials...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="px-3 sm:px-4 lg:px-6 py-4 sm:py-6 max-w-6xl mx-auto space-y-5 bg-gradient-to-br from-slate-50 via-white to-indigo-50/30 min-h-screen">
      <div>
        <div className="flex items-center gap-2 mb-1.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold uppercase tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></span>
            Credentials
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight bg-gradient-to-r from-slate-900 via-slate-800 to-slate-700 bg-clip-text text-transparent">Credentials</h1>
        <p className="text-sm text-slate-500 mt-1.5">{isTertiary ? 'Generate and manage login credentials for staff and students' : 'Generate and manage login credentials for teachers and students'}</p>
      </div>

      {error && (
        <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-800">
          <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
          <p className="text-sm flex-1">{error}</p>
        </div>
      )}
      {successMsg && (
        <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800">
          <CheckCircle size={18} className="flex-shrink-0 mt-0.5" />
          <p className="text-sm flex-1">{successMsg}</p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 bg-white/90 backdrop-blur-sm rounded-xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-1">
        {canStaffCredentials && <button onClick={() => setTab('teachers')} className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${tab === 'teachers' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}>
          {isTertiary ? `Staff (${teachers.length})` : `Teachers (${teachers.length})`}
        </button>}
        {canStudentCredentials && <button onClick={() => setTab('students')} className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${tab === 'students' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}>
          Students ({students.length})
        </button>}
      </div>

      {/* Stats + actions */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white/90 backdrop-blur-sm rounded-xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-3 sm:p-4">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center mb-2.5" style={{ backgroundColor: '#EEF2FF', color: '#6366F1' }}>
            {tab === 'teachers' ? <GraduationCap size={16} strokeWidth={2.2} /> : <Users size={16} strokeWidth={2.2} />}
          </div>
          <div className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{tab === 'teachers' ? teachers.length : students.length}</div>
          <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">Total</div>
        </div>
        <div className="bg-white/90 backdrop-blur-sm rounded-xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-3 sm:p-4">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center mb-2.5" style={{ backgroundColor: '#FFFBEB', color: '#F59E0B' }}><KeyRound size={16} strokeWidth={2.2} /></div>
          <div className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{tab === 'teachers' ? teachersMissing : studentsMissing}</div>
          <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">Missing</div>
        </div>
        <div className="bg-white/90 backdrop-blur-sm rounded-xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-3 sm:p-4">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center mb-2.5" style={{ backgroundColor: '#ECFDF5', color: '#10B981' }}><ClipboardCheck size={16} strokeWidth={2.2} /></div>
          <div className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{(tab === 'teachers' ? teachers.length : students.length) - (tab === 'teachers' ? teachersMissing : studentsMissing)}</div>
          <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">Have Creds</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={`Search ${tab === 'teachers' ? (isTertiary ? 'staff' : 'teachers') : 'students'}...`}
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100 outline-none transition"
          />
        </div>
        {tab === 'students' && (
          <select value={classFilter} onChange={e => setClassFilter(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100 outline-none transition">
            <option value="">{isTertiary ? 'All Cohorts' : 'All Classes'}</option>
            {classes.map(c => <option key={c.id} value={c.id}>{c.name}{c.section ? ` (${c.section})` : ''}</option>)}
          </select>
        )}
        <button
          onClick={() => generateMissing(tab === 'teachers')}
          disabled={bulkGenerating || (tab === 'teachers' ? teachersMissing : studentsMissing) === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-sm font-bold shadow-lg shadow-indigo-500/30 hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:hover:translate-y-0"
        >
          {bulkGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" strokeWidth={2.4} />}
          {bulkGenerating ? 'Generating...' : `Generate Missing (${tab === 'teachers' ? teachersMissing : studentsMissing})`}
        </button>
        <button
          onClick={() => printSlips(tab === 'teachers')}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-slate-700 to-slate-900 hover:from-slate-800 hover:to-slate-900 text-white text-sm font-bold shadow-md shadow-slate-500/30 hover:-translate-y-0.5 transition-all"
        >
          <Printer className="w-4 h-4" strokeWidth={2.4} /> Print Slips
        </button>
      </div>

      {/* Table */}
      <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg shadow-slate-200/40 border border-slate-200/60 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                <th className="text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3">#</th>
                <th className="text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3">Name</th>
                {tab === 'teachers' ? (
                  <th className="text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3">{isTertiary ? 'Staff ID' : 'Staff ID'}</th>
                ) : (
                  <th className="text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3">{isTertiary ? 'Matric No' : 'Admission No'}</th>
                )}
                <th className="text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3">Username</th>
                <th className="text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3">{tab === 'teachers' || isTertiary ? 'Password' : 'PIN'}</th>
                <th className="text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3">Status</th>
                <th className="text-right text-[11px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(tab === 'teachers' ? filteredTeachers : filteredStudents).length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center">
                    <div className="w-16 h-16 mx-auto bg-slate-50 rounded-full flex items-center justify-center mb-3">
                      {tab === 'teachers' ? <GraduationCap className="w-8 h-8 text-gray-300" /> : <Users className="w-8 h-8 text-gray-300" />}
                    </div>
                    <p className="text-slate-400 text-sm">{search ? 'No matches found.' : `No ${tab === 'teachers' ? (isTertiary ? 'staff' : 'teachers') : 'students'} registered.`}</p>
                  </td>
                </tr>
              ) : (
                (tab === 'teachers' ? filteredTeachers : filteredStudents).map((item: any, i: number) => {
                  const isTeacher = tab === 'teachers'
                  const name = isTeacher ? teacherName(item as Teacher) : studentName(item as Student)
                  const username = isTeacher ? (item.username || '') : (isTertiary ? (item.matric_number || '') : (item.admission_no || ''))
                  const secret = isTeacher || isTertiary ? (item.password || '') : (item.pin || '')
                  const needsRegenFlag = needsRegen(secret, isTeacher)
                  const isLoading = loadingIds.has(item.id)
                  return (
                    <tr key={item.id} className="border-b border-slate-50 hover:bg-slate-50/50">
                      <td className="px-4 py-3 text-sm text-slate-400">{i + 1}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-400 to-indigo-600 flex items-center justify-center text-white text-xs font-semibold flex-shrink-0">
                            {name.charAt(0) || '?'}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-slate-800">{name}</p>
                            {!isTeacher && item.class_id && (
                              <p className="text-xs text-slate-400">{classMap[item.class_id]?.name || '-'}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {isTeacher ? (item.staff_id || '-') : (isTertiary ? (item.matric_number || '-') : (item.admission_no || '-'))}
                      </td>
                      {isTeacher && <td className="px-4 py-3">
                        {username ? (
                          <span className="text-sm font-mono text-slate-800">{username}</span>
                        ) : (
                          <span className="text-xs text-orange-600 italic">not set</span>
                        )}
                      </td>}
                      <td className="px-4 py-3">
                        {secret ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span className="text-sm font-mono text-slate-700">{secret}</span>
                            {needsRegenFlag && (
                              <span className="px-1.5 py-0.5 bg-orange-100 text-orange-700 rounded text-[10px] font-medium">Needs Regen</span>
                            )}
                          </span>
                        ) : (
                          <span className="text-xs text-orange-600 italic">not set</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${item.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-slate-500'}`}>
                          {item.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setViewing({ item, isTeacher })}
                            className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition"
                            title="View"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => copyToClipboard(`${isTeacher ? 'Username' : isTertiary ? 'Matric No' : 'Admission No'}: ${username}\n${isTeacher || isTertiary ? 'Password' : 'PIN'}: ${secret}`, 'Credentials', setSuccessMsg, setError)}
                            disabled={!secret}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition disabled:opacity-30"
                            title="Copy"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => regenerateOne(item, isTeacher)}
                            disabled={isLoading}
                            className="p-1.5 text-slate-400 hover:text-orange-600 hover:bg-orange-50 rounded transition disabled:opacity-50"
                            title="Regenerate"
                          >
                            {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Modal */}
      {viewing && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setViewing(null)}>
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-800">Credentials</h2>
              <button onClick={() => setViewing(null)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-4">
              <div className="text-center py-2">
                <div className="w-16 h-16 mx-auto rounded-full bg-gradient-to-br from-indigo-400 to-indigo-600 flex items-center justify-center text-white text-2xl font-semibold mb-3">
                  {(viewing.isTeacher ? teacherName(viewing.item as Teacher) : studentName(viewing.item as Student)).charAt(0) || '?'}
                </div>
                <p className="text-base font-semibold text-slate-800">
                  {viewing.isTeacher ? teacherName(viewing.item as Teacher) : studentName(viewing.item as Student)}
                </p>
                <p className="text-xs text-slate-400">
                  {viewing.isTeacher ? (viewing.item.staff_id || '-') : (isTertiary ? (viewing.item.matric_number || '-') : (viewing.item.admission_no || '-'))}
                </p>
              </div>

              <div className="space-y-2">
                <div className="p-3 bg-slate-50 rounded-lg">
                  <p className="text-xs text-slate-500 mb-1">{viewing.isTeacher ? 'Username' : isTertiary ? 'Matric No' : 'Admission No'}</p>
                  <p className="text-sm font-mono text-slate-800">{viewing.isTeacher ? (viewing.item.username || '(not set)') : (isTertiary ? (viewing.item.matric_number || '(not set)') : (viewing.item.admission_no || '(not set)'))}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg">
                  <p className="text-xs text-slate-500 mb-1">{viewing.isTeacher || isTertiary ? 'Password' : 'PIN'}</p>
                  <p className="text-sm font-mono text-slate-800">
                    {viewing.isTeacher || isTertiary ? (viewing.item.password || '(not set)') : (viewing.item.pin || '(not set)')}
                  </p>
                </div>
                {needsRegen(viewing.isTeacher || isTertiary ? (viewing.item.password || '') : (viewing.item.pin || ''), viewing.isTeacher || isTertiary) && (
                  <div className="p-3 bg-orange-50 border border-orange-200 rounded-lg">
                    <p className="text-xs text-orange-700">
                      This {viewing.isTeacher || isTertiary ? 'password' : 'PIN'} is hashed or weak. Click "Regenerate" to create a new plain-text one.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  onClick={() => copyToClipboard(`${viewing.isTeacher ? 'Username' : isTertiary ? 'Matric No' : 'Admission No'}: ${viewing.isTeacher ? viewing.item.username : isTertiary ? viewing.item.matric_number : viewing.item.admission_no}\n${viewing.isTeacher || isTertiary ? 'Password' : 'PIN'}: ${viewing.isTeacher || isTertiary ? viewing.item.password : viewing.item.pin}`, 'Credentials', setSuccessMsg, setError)}
                  disabled={viewing.isTeacher || isTertiary ? !viewing.item.password : !viewing.item.pin}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-sm font-medium hover:bg-blue-100 transition disabled:opacity-50"
                >
                  <Copy className="w-4 h-4" /> Copy
                </button>
                <button
                  onClick={() => regenerateOne(viewing.item, viewing.isTeacher)}
                  disabled={loadingIds.has(viewing.item.id)}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-cyan-600 text-white rounded-lg text-sm font-semibold hover:bg-cyan-700 shadow-sm transition disabled:opacity-50"
                >
                  {loadingIds.has(viewing.item.id) ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                  Regenerate
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
