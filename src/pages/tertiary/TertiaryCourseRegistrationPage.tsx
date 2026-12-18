import { useState, useEffect, useCallback, useMemo } from 'react'
import { getTertiaryFeeStatus, type TertiaryFeeStatus } from '../../utils/tertiaryFeeGate'
import { dbProxy } from '../../lib/dbProxy'
import { useAuth } from '../../contexts/AuthContext'
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'

const primaryBtn = 'inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 text-white text-sm font-bold shadow-md shadow-violet-500/30 hover:shadow-lg transition-all disabled:opacity-50'

export default function TertiaryCourseRegistrationPage() {
  const [feeStatus, setFeeStatus] = useState<TertiaryFeeStatus>({ totalBilled: 0, totalPaid: 0, balance: 0, isCleared: true, rrrs: [] })
  const { user } = useAuth() as { user: any }
  const studentId: string = user?.id || user?.student_id || user?.studentId || ''
  const schoolId: string = user?.school_id || user?.schoolId || (user?.role === 'school_admin' ? user?.id : '') || ''

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [semester, setSemester] = useState<any>(null)
  const [profile, setProfile] = useState<any>(null)
  const [programme, setProgramme] = useState<any>(null)
  const [courses, setCourses] = useState<any[]>([])
  const [registered, setRegistered] = useState<Set<string>>(new Set())
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    if (!studentId || !schoolId) {
      const fs = await getTertiaryFeeStatus(studentId, schoolId)
      setFeeStatus(fs)
      setLoading(false)
      setError('Your session is missing student or school details. Please log out and log in again.')
      return
    }
    setLoading(true); setError('')
    try {
      const responses: any[] = await Promise.all([
        dbProxy.from('uni_semesters').select('*').eq('school_id', schoolId).order('created_at', { ascending: false }),
        dbProxy.from('uni_profiles').select('*').eq('student_id', studentId),
        dbProxy.from('uni_courses').select('*').eq('school_id', schoolId).order('course_code'),
        dbProxy.from('uni_enrollments').select('id, course_id, semester_id, status').eq('student_id', studentId),
        dbProxy.from('uni_programmes').select('*').eq('school_id', schoolId),
      ])
      for (const r of responses) { if (r.error) throw r.error }
      const sems: any[] = responses[0].data || []
      const sem = sems.find((x: any) => x.is_current) || sems[0] || null
      const prof = (responses[1].data && responses[1].data[0]) || null
      const progs: any[] = responses[4].data || []
      setSemester(sem)
      setProfile(prof)
      setProgramme(prof && prof.programme_id ? progs.find((p: any) => p.id === prof.programme_id) || null : null)
      setCourses(responses[2].data || [])
      const mine = new Set<string>()
      for (const e of responses[3].data || []) {
        if (sem && e.semester_id === sem.id && (e.status || 'registered') === 'registered') mine.add(e.course_id)
      }
      setRegistered(mine)
      setPicked(new Set(mine))
    } catch (e: any) {
      setError(e?.message || 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [studentId, schoolId])

  useEffect(() => { load() }, [load])

  const offered = useMemo(() => {
    if (!semester || !profile) return [] as any[]
    return courses.filter((c: any) =>
      registered.has(c.id) || (
        (!c.semester_type || String(c.semester_type).toLowerCase() === String(semester.semester_type || '').toLowerCase()) &&
        (!c.level || c.level === profile.current_level) &&
        (!c.programme_id || c.programme_id === profile.programme_id)
      )
    )
  }, [courses, semester, profile, registered])

  const filteredOffered = useMemo(() => {
    if (!search.trim()) return offered
    const q = search.toLowerCase()
    return offered.filter((c: any) =>
      String(c.course_code || '').toLowerCase().includes(q) ||
      String(c.course_title || '').toLowerCase().includes(q)
    )
  }, [offered, search])

  const units = offered.filter((c: any) => picked.has(c.id)).reduce((n: number, c: any) => n + (Number(c.credit_units) || 0), 0)
  const minUnits: number | null = programme && programme.min_credit_units != null ? Number(programme.min_credit_units) : null
  const maxUnits: number | null = programme && programme.max_credit_units != null ? Number(programme.max_credit_units) : null
  const closed = !!semester && semester.registration_open === false
  const canEdit = !!semester && !!profile && !closed
  const changed = picked.size !== registered.size || Array.from(picked).some((id) => !registered.has(id))
  const overMax = maxUnits !== null && units > maxUnits
  const underMin = minUnits !== null && units < minUnits

  const toggle = (id: string) => {
    if (!feeStatus.isCleared) {
      setError('Please clear your outstanding tuition/fee balance before registering or modifying courses.')
      return
    }
    if (!canEdit) return
    const n = new Set(picked)
    if (n.has(id)) n.delete(id); else n.add(id)
    setPicked(n)
    setSuccess('')
  }

  const save = async () => {
    if (!feeStatus.isCleared) {
      setError('Please clear your outstanding tuition/fee balance before registering or modifying courses.')
      return
    }
    if (!semester) return
    setSaving(true); setError(''); setSuccess('')
    try {
      const res: any = await dbProxy.rpc('register_courses', {
        p_semester_id: semester.id,
        p_course_ids: Array.from(picked),
      })
      if (res.error) throw res.error
      await load()
      setSuccess('Your registration has been saved.')
    } catch (e: any) {
      setError(e?.message || 'Registration failed')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 size={32} className="animate-spin text-violet-500" />
      </div>
    )
  }

  const handleOpenPayTuition = () => {
if (typeof window === 'undefined') return
const path = window.location.pathname || ''
const baseIdx = path.indexOf('/tertiary')
const prefix = baseIdx >= 0 ? path.slice(0, baseIdx + '/tertiary'.length) : '/tertiary'
const target = `${prefix}/student/fees`
try {
  window.history.pushState({}, '', target)
  window.dispatchEvent(new PopStateEvent('popstate'))
} catch {
  window.location.assign(target)
}
}

  return (
    <div className="px-4 sm:px-6 py-6 max-w-4xl mx-auto space-y-5">
      <div>
      {feeStatus.balance > 0 && (
        <div className="mb-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-bold">Tuition / Fee Balance Outstanding: ₦{feeStatus.balance.toLocaleString()}</p>
            <p className="text-xs text-amber-800 mt-0.5">Billed: ₦{feeStatus.totalBilled.toLocaleString()} · Paid: ₦{feeStatus.totalPaid.toLocaleString()}{feeStatus.rrrs.length > 0 ? ` · RRR/Ref: ${feeStatus.rrrs[0]}` : ''}. Complete payment or verify your Remita RRR to unlock course registration.</p>
          </div>
          <button type="button" onClick={handleOpenPayTuition} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-900 text-white text-xs font-bold hover:bg-amber-800 transition-colors shrink-0">Pay Tuition</button>
        </div>
      )}
        <h1 className="text-2xl font-bold bg-gradient-to-r from-violet-700 to-purple-600 bg-clip-text text-transparent">Course Registration</h1>
        <p className="text-sm text-slate-500 mt-1">
          {semester ? semester.name : 'No semester set up yet'}
          {profile && profile.current_level ? ' | ' + profile.current_level + ' Level' : ''}
          {programme ? ' | ' + programme.name : ''}
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-800">
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">{error}</div>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 size={18} className="shrink-0" />{success}
        </div>
      )}
      {!semester && !error && (
        <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">No semester is open yet. Please check back later.</div>
      )}
      {semester && !profile && !error && (
        <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">You do not have an academic profile yet. Please contact the administrator.</div>
      )}
      {closed && (
        <div className="px-4 py-3 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-sm">Registration is closed for this semester. You can view your courses but not change them.</div>
      )}

      {semester && profile && (
        <>
        <div className="mb-3 flex items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search courses by code or title..."
            className="w-full sm:w-80 px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50">
              Clear
            </button>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-lg shadow-slate-200/40 overflow-hidden">
          {filteredOffered.length === 0 ? (
            <div className="py-14 text-center text-slate-400 text-sm">{search.trim() ? `No courses match "${search.trim()}".` : 'No courses are offered to you this semester yet.'}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-4 w-10"></th>
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-4">Title</th>
                    <th className="py-3 px-4 text-center">Units</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOffered.map((c: any) => (
                    <tr key={c.id} className="hover:bg-violet-50/40">
                      <td className="py-3 px-4">
                        <input type="checkbox" checked={picked.has(c.id)} disabled={!canEdit || !feeStatus.isCleared} onChange={() => toggle(c.id)} />
                      </td>
                      <td className="py-3 px-4"><span className="font-mono text-xs font-bold text-violet-700">{c.course_code}</span></td>
                      <td className="py-3 px-4 text-slate-800">{c.course_title}</td>
                      <td className="py-3 px-4 text-center">{c.credit_units != null ? c.credit_units : '-'}</td>
                      <td className="py-3 px-4">
                        {registered.has(c.id)
                          ? <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">Registered</span>
                          : <span className="text-xs text-slate-400">Not registered</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 border-t border-slate-100 bg-slate-50/60">
            <div className="text-sm">
              <span className="font-bold text-slate-900">{units}</span> credit units selected
              {minUnits !== null || maxUnits !== null ? (
                <span className="text-slate-500"> (allowed {minUnits !== null ? minUnits : 0} to {maxUnits !== null ? maxUnits : 'no limit'})</span>
              ) : null}
              {overMax && <span className="ml-2 text-red-600 font-semibold">Over the maximum</span>}
              {underMin && <span className="ml-2 text-amber-600 font-semibold">Below the minimum</span>}
            </div>
            <button onClick={save} disabled={!canEdit || saving || !changed || overMax || underMin || !feeStatus.isCleared} className={primaryBtn}>
              {saving ? <Loader2 size={16} className="animate-spin" /> : null}Save registration
            </button>
          </div>
        </div>
        </>
      )}
    </div>
  )
}
