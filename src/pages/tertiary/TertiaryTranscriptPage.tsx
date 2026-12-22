import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { dbProxy } from '../../lib/dbProxy'
import { printTertiaryResultSlip } from '../../lib/printTertiaryResultSlip'
import { getClassOfDegree } from '../../utils/tertiaryGrading'

export default function TertiaryTranscriptPage() {
  const { user } = useAuth() as { user: any }
  const schoolId = user?.school_id || user?.schoolId || (user?.role === 'school_admin' ? user?.id : '') || ''
  const [students, setStudents] = useState<any[]>([])
  const [profiles, setProfiles] = useState<any[]>([])
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<any>(null)
  const [results, setResults] = useState<any[]>([])
  const [courses, setCourses] = useState<any[]>([])
  const [semesters, setSemesters] = useState<any[]>([])
  const [school, setSchool] = useState<any>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!schoolId) return
    Promise.all([
      dbProxy.from('students').select('id, first_name, last_name, admission_no, passport_url').eq('school_id', schoolId),
      dbProxy.from('uni_profiles').select('*').eq('school_id', schoolId),
      dbProxy.from('uni_courses').select('*').eq('school_id', schoolId),
      dbProxy.from('uni_semesters').select('*').eq('school_id', schoolId),
      dbProxy.from('schools').select('name, school_type, logo_url').eq('id', schoolId),
    ]).then(([s, p, c, sem, sc]: any[]) => {
      setStudents(s.data || []); setProfiles(p.data || []); setCourses(c.data || []); setSemesters(sem.data || [])
      setSchool(sc.data?.[0] || null)
    }).catch((e: any) => setError(e?.message || 'Failed to load'))
  }, [schoolId])

  const profileOf = (id: string) => profiles.find(p => p.student_id === id)
  const filtered = useMemo(() => students.filter(s => {
    const q = search.toLowerCase()
    return !q || `${s.first_name} ${s.last_name} ${s.admission_no || ''} ${profileOf(s.id)?.matric_number || ''}`.toLowerCase().includes(q)
  }).slice(0, 30), [students, profiles, search])

  const pick = async (s: any) => {
    setSelected(s); setError('')
    const { data, error: err } = await dbProxy.from('uni_results').select('*').eq('student_id', s.id)
    if (err) setError(err.message || 'Failed to load results')
    else setResults(data || [])
  }

  const published = results.filter(r => r.is_published)
  const unpublished = results.length - published.length
  const courseById: Record<string, any> = {}; courses.forEach(c => courseById[c.id] = c)
  const semById: Record<string, any> = {}; semesters.forEach(s => semById[s.id] = s)
  const groups: Record<string, any[]> = {}
  published.forEach(r => { const k = r.semester_id || 'none'; (groups[k] = groups[k] || []).push(r) })
  let totalUnits = 0, totalQP = 0
  const blocks = Object.entries(groups).map(([key, rows]) => {
    let units = 0, qp = 0
    const out = rows.map(r => {
      const c = courseById[r.course_id]; const u = Number(c?.credit_units || 0); const q = Number(r.quality_points || 0)
      units += u; qp += q
      return { id: r.id, code: c?.course_code || '(removed)', title: c?.course_title || '', units: u, score: r.total_score, grade: r.grade || '', gp: Number(r.grade_point || 0), qp: q, ijmbPoints: 0, remark: '', isIjmb: false }
    }).sort((a, b) => a.code.localeCompare(b.code))
    totalUnits += units; totalQP += qp
    return { key, name: semById[key]?.name || semById[key]?.semester_name || 'Semester', isIjmb: false, gpa: units > 0 ? qp / units : null, units, ijmbPoints: 0, rows: out, created: String(semById[key]?.created_at || '') }
  }).sort((a, b) => a.created.localeCompare(b.created))
  const cgpa = totalUnits > 0 ? totalQP / totalUnits : 0
  const profile = selected ? profileOf(selected.id) : null
  const name = selected ? `${selected.first_name || ''} ${selected.last_name || ''}`.trim() : ''

  return (
    <div className="px-4 py-6 max-w-5xl mx-auto space-y-5">
      <div><h1 className="text-2xl font-bold text-slate-900">Transcript</h1>
      <p className="text-sm text-slate-500 mt-1">Search a student, review all published semesters, then print the official transcript.</p></div>
      {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}
      <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, admission number or matric number" className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white" />
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 max-h-72 overflow-y-auto">
        {filtered.map(s => (
          <button key={s.id} onClick={() => pick(s)} className={`w-full text-left px-4 py-3 text-sm hover:bg-violet-50 ${selected?.id === s.id ? 'bg-violet-50 font-semibold' : ''}`}>
            {s.first_name} {s.last_name} <span className="text-slate-500">· {profileOf(s.id)?.matric_number || s.admission_no || ''}</span>
          </button>
        ))}
        {filtered.length === 0 && <p className="p-4 text-sm text-slate-500">No student found.</p>}
      </div>
      {selected && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-4">
            <div className="flex items-center gap-3">
              {selected.passport_url && <img src={selected.passport_url} alt="Passport" className="w-14 h-16 object-cover rounded-lg border" />}
              <div><p className="font-bold text-slate-900">{name}</p>
              <p className="text-sm text-slate-500">{profile?.matric_number || selected.admission_no || ''} · CGPA {cgpa.toFixed(2)} · {getClassOfDegree(school?.school_type || 'university', cgpa, 'degree')} · {totalUnits} units</p>
              {unpublished > 0 && <p className="text-xs text-amber-700 mt-1">{unpublished} unpublished result(s) excluded from transcript.</p>}</div>
            </div>
            <button disabled={published.length === 0} onClick={() => printTertiaryResultSlip({
              institutionName: school?.name || 'Tertiary Institution', institutionType: school?.school_type || 'university',
              logoUrl: school?.logo_url || null, passportUrl: selected.passport_url || null, watermarkText: 'OFFICIAL TRANSCRIPT',
              programmeType: 'degree', studentName: name, matricNumber: profile?.matric_number || selected.admission_no,
              department: profile?.department || profile?.department_name || null, level: profile?.current_level || null,
              totalUnits, totalQP, totalIjmbPoints: 0, blocks,
            })} className="px-4 py-2 rounded-xl bg-violet-700 text-white text-sm font-semibold disabled:opacity-50">Print Transcript</button>
          </div>
          {blocks.map(b => (
            <div key={b.key} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 font-semibold text-sm">{b.name} · GPA {b.gpa != null ? b.gpa.toFixed(2) : '—'} · {b.units} units</div>
              <table className="w-full text-sm"><tbody className="divide-y divide-slate-100">
                {b.rows.map(r => <tr key={r.id}><td className="px-4 py-2 font-medium">{r.code}</td><td className="px-4 py-2 text-slate-600">{r.title}</td><td className="px-4 py-2 text-center">{r.units}</td><td className="px-4 py-2 text-center">{r.score}</td><td className="px-4 py-2 text-center font-bold">{r.grade}</td></tr>)}
              </tbody></table>
            </div>
          ))}
          {published.length === 0 && <p className="text-sm text-slate-500">No published results for this student yet.</p>}
        </div>
      )}
    </div>
  )
}
