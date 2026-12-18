import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { dbProxy } from '../../lib/dbProxy'
import { useAuth } from '../../contexts/AuthContext'
import { Plus, Trash2, AlertCircle, CheckCircle2, X, Loader2, GraduationCap , Printer } from 'lucide-react'

type TabKey = 'students' | 'lecturers' | 'courses' | 'programmes'
interface Row { id: string; deptId: string | null; cells: string[] }

const TABS: { key: TabKey; label: string }[] = [
  { key: 'students', label: 'Students' },
  { key: 'lecturers', label: 'Lecturers' },
  { key: 'courses', label: 'Courses' },
  { key: 'programmes', label: 'Programmes' },
]
const HEADERS: Record<TabKey, string[]> = {
  students: ['Student', 'Matric no.', 'Level', 'Programme'],
  lecturers: ['Lecturer', 'Staff ID / username', 'Status'],
  courses: ['Code', 'Title', 'Units', 'Level'],
  programmes: ['Programme', 'Award', 'Status'],
}
const TABLE_OF: Record<TabKey, string> = {
  students: 'uni_profiles', lecturers: 'teachers', courses: 'uni_courses', programmes: 'uni_programmes',
}

const inputCls = 'w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 bg-white text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100'
const primaryBtn = 'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 text-white text-sm font-bold shadow-md shadow-violet-500/30 hover:shadow-lg transition-all disabled:opacity-50'
const ghostBtn = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border-2 border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 disabled:opacity-50'

export default function TertiaryDepartmentsPage() {
  const { user } = useAuth() as { user: any }
  const schoolId: string = user?.school_id || user?.schoolId || (user?.role === 'school_admin' ? user?.id : '') || ''

  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [faculties, setFaculties] = useState<any[]>([])
  const [departments, setDepartments] = useState<any[]>([])
  const [profiles, setProfiles] = useState<any[]>([])
  const [students, setStudents] = useState<any[]>([])
  const [teachers, setTeachers] = useState<any[]>([])
  const [courses, setCourses] = useState<any[]>([])
  const [programmes, setProgrammes] = useState<any[]>([])

  const [selected, setSelected] = useState('')
  const [tab, setTab] = useState<TabKey>('students')
  const [search, setSearch] = useState('')
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [moveTarget, setMoveTarget] = useState('')
  const [expandedProg, setExpandedProg] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState<'' | 'faculty' | 'department'>('')
  const [newFaculty, setNewFaculty] = useState('')
  const [newDept, setNewDept] = useState({ name: '', faculty_id: '' })

  const flash = (msg: string) => {
    setSuccess(msg)
    setTimeout(() => setSuccess(''), 3500)
  }

  const load = useCallback(async () => {
    if (!schoolId) {
      setLoading(false)
      setError('Your session has no school ID. Please log out and log in again.')
      return
    }
    setLoading(true); setError('')
    try {
      const responses: any[] = await Promise.all([
        dbProxy.from('uni_faculties').select('*').eq('school_id', schoolId).order('name'),
        dbProxy.from('uni_departments').select('*').eq('school_id', schoolId).order('name'),
        dbProxy.from('uni_profiles').select('id, student_id, matric_number, current_level, programme_id, department_id').eq('school_id', schoolId),
        dbProxy.from('students').select('id, first_name, last_name, admission_no').eq('school_id', schoolId),
        dbProxy.from('teachers').select('id, first_name, last_name, staff_id, username, department_id, is_active').eq('school_id', schoolId),
        dbProxy.from('uni_courses').select('id, course_code, course_title, credit_units, level, department_id').eq('school_id', schoolId),
        dbProxy.from('uni_programmes').select('id, name, award_type, is_active, department_id').eq('school_id', schoolId),
      ])
      for (const r of responses) { if (r.error) throw r.error }
      const deps: any[] = responses[1].data || []
      setFaculties(responses[0].data || [])
      setDepartments(deps)
      setProfiles(responses[2].data || [])
      setStudents(responses[3].data || [])
      setTeachers(responses[4].data || [])
      setCourses(responses[5].data || [])
      setProgrammes(responses[6].data || [])
      setSelected((prev) => {
        if (prev === 'none') return prev
        if (prev && deps.some((d: any) => d.id === prev)) return prev
        return deps[0] ? deps[0].id : 'none'
      })
    } catch (e: any) {
      setError(e?.message || 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [schoolId])

  useEffect(() => { load() }, [load])

  const rowsByTab = useMemo(() => {
    const studentById: Record<string, any> = {}
    for (const s of students) studentById[s.id] = s
    const programmeById: Record<string, any> = {}
    for (const p of programmes) programmeById[p.id] = p
    const out: Record<TabKey, Row[]> = { students: [], lecturers: [], courses: [], programmes: [] }
    for (const p of profiles) {
      const s = studentById[p.student_id]
      if (!s) continue
      out.students.push({
        id: p.id, deptId: p.department_id || null,
        cells: [
          [s.first_name, s.last_name].filter(Boolean).join(' '),
          p.matric_number || s.admission_no || '-',
          p.current_level ? String(p.current_level) : '-',
          p.programme_id && programmeById[p.programme_id] ? programmeById[p.programme_id].name : '-',
        ],
      })
    }
    for (const t of teachers) {
      out.lecturers.push({
        id: t.id, deptId: t.department_id || null,
        cells: [[t.first_name, t.last_name].filter(Boolean).join(' '), t.staff_id || t.username || '-', t.is_active === false ? 'Inactive' : 'Active'],
      })
    }
    for (const c of courses) {
      out.courses.push({
        id: c.id, deptId: c.department_id || null,
        cells: [c.course_code || '-', c.course_title || '', c.credit_units != null ? String(c.credit_units) : '-', c.level ? String(c.level) : '-'],
      })
    }
    for (const p of programmes) {
      out.programmes.push({
        id: p.id, deptId: p.department_id || null,
        cells: [p.name, p.award_type || '-', p.is_active === false ? 'Inactive' : 'Active'],
      })
    }
    return out
  }, [profiles, students, teachers, courses, programmes])

  const counts = useMemo(() => {
    const c: Record<string, Record<TabKey, number>> = {}
    for (const t of TABS) {
      for (const r of rowsByTab[t.key]) {
        const key = r.deptId || 'none'
        if (!c[key]) c[key] = { students: 0, lecturers: 0, courses: 0, programmes: 0 }
        c[key][t.key]++
      }
    }
    return c
  }, [rowsByTab])

  // Programme-level lookups (for drill-down in Programmes tab)
  const programmeCourses = useMemo(() => {
    const m: Record<string, any[]> = {}
    for (const c of courses) {
      const pid = c.programme_id
      if (pid) {
        if (!m[pid]) m[pid] = []
        m[pid].push(c)
      }
    }
    return m
  }, [courses])

  const programmeStudents = useMemo(() => {
    const m: Record<string, any[]> = {}
    for (const p of profiles) {
      const pid = p.programme_id
      if (pid) {
        if (!m[pid]) m[pid] = []
        const st = studentById[p.student_id]
        if (st) m[pid].push({ ...st, current_level: p.current_level })
      }
    }
    return m
  }, [profiles, students])

  const countOf = (key: string, t: TabKey) => (counts[key] ? counts[key][t] : 0)
  const totalOf = (key: string) => TABS.reduce((sum, t) => sum + countOf(key, t.key), 0)

  // Faculty-level aggregate counts (sum across all departments under a faculty)
  const facultyTotals = useMemo(() => {
    const m: Record<string, { programmes: number; lecturers: number; students: number; courses: number }> = {}
    for (const f of faculties) {
      const facDepts = departments.filter((d: any) => d.faculty_id === f.id).map((d: any) => d.id)
      const facProgs = programmes.filter((p: any) => p.department_id && facDepts.includes(p.department_id))
      const facStudents = profiles.filter((p: any) => p.department_id && facDepts.includes(p.department_id)).length
      const facLecturers = teachers.filter((t: any) => t.department_id && facDepts.includes(t.department_id)).length
      const facCourses = courses.filter((c: any) => c.programme_id && facProgs.some((p: any) => p.id === c.programme_id)).length
      m[f.id] = { programmes: facProgs.length, lecturers: facLecturers, students: facStudents, courses: facCourses }
    }
    return m
  }, [faculties, departments, programmes, profiles, teachers, courses])

  const facultyTotalOf = (facId: string) => {
    const s = facultyTotals[facId]
    return s ? s.programmes + s.lecturers + s.students + s.courses : 0
  }

  const profiledStudentIds = new Set(profiles.map((p: any) => p.student_id))
  const withoutProfile = students.filter((s: any) => !profiledStudentIds.has(s.id)).length

  const q = search.trim().toLowerCase()
  const visibleRows = rowsByTab[tab].filter((r) =>
    (r.deptId || 'none') === selected && (!q || r.cells.join(' ').toLowerCase().includes(q))
  )

  const selectedDept = departments.find((d: any) => d.id === selected)
  const selectedFaculty = selectedDept ? faculties.find((f: any) => f.id === selectedDept.faculty_id) : null
  const headerName = selected === 'none' ? 'Unassigned' : selectedDept ? selectedDept.name : ''

  const changeSelected = (key: string) => { setSelected(key); setChecked(new Set()); setSearch('') }
  const changeTab = (t: TabKey) => { setTab(t); setChecked(new Set()); setSearch('') }
  const toggleRow = (id: string) => {
    const n = new Set(checked)
    if (n.has(id)) n.delete(id); else n.add(id)
    setChecked(n)
  }
  const allVisibleChecked = visibleRows.length > 0 && visibleRows.every((r) => checked.has(r.id))
  const toggleAll = () => setChecked(allVisibleChecked ? new Set() : new Set(visibleRows.map((r) => r.id)))

  const addFaculty = async () => {
    const name = newFaculty.trim()
    if (!name) { setError('Faculty name is required'); return }
    if (faculties.some((f: any) => String(f.name).trim().toLowerCase() === name.toLowerCase())) { setError('That faculty already exists'); return }
    setBusy(true); setError('')
    try {
      const res: any = await dbProxy.from('uni_faculties').insert({ school_id: schoolId, name })
      if (res.error) throw res.error
      setNewFaculty(''); setShowAdd('')
      flash('Faculty added')
      await load()
    } catch (e: any) { setError(e?.message || 'Save failed') } finally { setBusy(false) }
  }

  const addDepartment = async () => {
    const name = newDept.name.trim()
    if (!name) { setError('Department name is required'); return }
    if (departments.some((d: any) => String(d.name).trim().toLowerCase() === name.toLowerCase())) { setError('That department already exists'); return }
    setBusy(true); setError('')
    try {
      const res: any = await dbProxy.from('uni_departments').insert({
        school_id: schoolId, name, faculty_id: newDept.faculty_id || null,
      }).select()
      if (res.error) throw res.error
      const created = Array.isArray(res.data) ? res.data[0] : res.data
      setNewDept({ name: '', faculty_id: '' }); setShowAdd('')
      flash('Department added')
      await load()
      if (created && created.id) setSelected(created.id)
    } catch (e: any) { setError(e?.message || 'Save failed') } finally { setBusy(false) }
  }

  const renameDepartment = async () => {
    if (!selectedDept) return
    const input = window.prompt('New name for ' + selectedDept.name, selectedDept.name)
    if (input === null) return
    const name = input.trim()
    if (!name || name === selectedDept.name) return
    if (departments.some((d: any) => d.id !== selectedDept.id && String(d.name).trim().toLowerCase() === name.toLowerCase())) {
      setError('Another department already uses that name'); return
    }
    setBusy(true); setError('')
    try {
      const r1: any = await dbProxy.from('uni_departments').update({ name }).eq('id', selectedDept.id)
      if (r1.error) throw r1.error
      const r2: any = await dbProxy.from('uni_profiles').update({ department: name }).eq('department_id', selectedDept.id)
      if (r2.error) throw r2.error
      const r3: any = await dbProxy.from('teachers').update({ department: name }).eq('department_id', selectedDept.id)
      if (r3.error) throw r3.error
      flash('Department renamed')
      await load()
    } catch (e: any) { setError(e?.message || 'Rename failed') } finally { setBusy(false) }
  }

  const deleteDepartment = async () => {
    if (!selectedDept) return
    if (totalOf(selectedDept.id) > 0) {
      setError(selectedDept.name + ' still has ' + totalOf(selectedDept.id) + ' linked record(s). Move them to another department first.')
      return
    }
    if (!window.confirm('Delete ' + selectedDept.name + '?')) return
    setBusy(true); setError('')
    try {
      const res: any = await dbProxy.from('uni_departments').delete().eq('id', selectedDept.id)
      if (res.error) throw res.error
      flash('Department deleted')
      await load()
    } catch (e: any) { setError(e?.message || 'Delete failed') } finally { setBusy(false) }
  }

  const deleteFaculty = async (f: any) => {
    if (departments.some((d: any) => d.faculty_id === f.id)) {
      setError(f.name + ' still has departments. Delete or move them first.')
      return
    }
    if (!window.confirm('Delete faculty ' + f.name + '?')) return
    setBusy(true); setError('')
    try {
      const res: any = await dbProxy.from('uni_faculties').delete().eq('id', f.id)
      if (res.error) throw res.error
      flash('Faculty deleted')
      await load()
    } catch (e: any) { setError(e?.message || 'Delete failed') } finally { setBusy(false) }
  }

  const moveChecked = async () => {
    const dept = departments.find((d: any) => d.id === moveTarget)
    const ids = Array.from(checked)
    if (!dept) { setError('Choose a department to move to'); return }
    if (ids.length === 0) return
    const fac = faculties.find((f: any) => f.id === dept.faculty_id)
    if (!window.confirm('Move ' + ids.length + ' ' + tab + ' to ' + dept.name + '?')) return
    setBusy(true); setError('')
    try {
      const payload: Record<string, unknown> = { department_id: dept.id }
      if (tab === 'students') { payload.department = dept.name; if (fac) payload.faculty = fac.name }
      if (tab === 'lecturers') payload.department = dept.name
      for (let i = 0; i < ids.length; i += 100) {
        const res: any = await dbProxy.from(TABLE_OF[tab]).update(payload).in('id', ids.slice(i, i + 100))
        if (res.error) throw res.error
      }
      flash('Moved ' + ids.length + ' to ' + dept.name)
      setChecked(new Set()); setMoveTarget('')
      await load()
    } catch (e: any) { setError(e?.message || 'Move failed') } finally { setBusy(false) }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 border-4 border-violet-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-semibold text-slate-700">Loading departments...</span>
        </div>
      </div>
    )
  }

  const groups: { id: string; name: string; faculty: any | null; depts: any[] }[] = []
  for (const f of faculties) groups.push({ id: f.id, name: f.name, faculty: f, depts: departments.filter((d: any) => d.faculty_id === f.id) })
  const orphans = departments.filter((d: any) => !d.faculty_id || !faculties.some((f: any) => f.id === d.faculty_id))
  if (orphans.length > 0) groups.push({ id: 'nofaculty', name: 'No faculty', faculty: null, depts: orphans })

  const moveOptions = departments.filter((d: any) => d.id !== selected)

  const printCurrentList = () => {
    if (typeof window !== 'undefined') window.print()
  }

  return (
    <div className="px-4 sm:px-6 py-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-violet-700 to-purple-600 bg-clip-text text-transparent">Departments</h1>
          <p className="text-sm text-slate-500 mt-1">See students, lecturers, courses and programmes by department.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => { setShowAdd(showAdd === 'faculty' ? '' : 'faculty') }} className={ghostBtn}><Plus size={14} /> Faculty</button>
          <button onClick={() => { setShowAdd(showAdd === 'department' ? '' : 'department') }} className={primaryBtn}><Plus size={16} /> Department</button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-800">
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">{error}</div>
          <button onClick={() => setError('')}><X size={16} /></button>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 size={18} className="shrink-0" />{success}
        </div>
      )}

      {showAdd === 'faculty' && (
        <div className="bg-white rounded-2xl border border-violet-100 shadow-lg shadow-violet-100/50 p-4 flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wider">Faculty name</label>
            <input value={newFaculty} onChange={(e) => setNewFaculty(e.target.value)} placeholder="e.g. Faculty of Science" className={inputCls} />
          </div>
          <button onClick={addFaculty} disabled={busy} className={primaryBtn}>{busy ? <Loader2 size={16} className="animate-spin" /> : null}Add faculty</button>
        </div>
      )}
      {showAdd === 'department' && (
        <div className="bg-white rounded-2xl border border-violet-100 shadow-lg shadow-violet-100/50 p-4 flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wider">Department name</label>
            <input value={newDept.name} onChange={(e) => setNewDept({ ...newDept, name: e.target.value })} placeholder="e.g. Computer Science" className={inputCls} />
          </div>
          <div className="min-w-[220px]">
            <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wider">Faculty (optional)</label>
            <select value={newDept.faculty_id} onChange={(e) => setNewDept({ ...newDept, faculty_id: e.target.value })} className={inputCls}>
              <option value="">No faculty</option>
              {faculties.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
          <button onClick={addDepartment} disabled={busy} className={primaryBtn}>{busy ? <Loader2 size={16} className="animate-spin" /> : null}Add department</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        <div className="lg:col-span-1 bg-white rounded-2xl border border-slate-200 shadow-lg shadow-slate-200/40 p-3 space-y-3 self-start">
          {groups.map((g) => (
            <div key={g.id}>
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">{g.name}</span>
                <div className="flex items-center gap-1.5">
                  {g.faculty && facultyTotals[g.faculty.id] && (
                    <span className="text-[9px] text-slate-400 hidden sm:inline">
                      {facultyTotals[g.faculty.id].programmes}p · {facultyTotals[g.faculty.id].lecturers}l · {facultyTotals[g.faculty.id].students}s
                    </span>
                  )}
                  {g.faculty && (
                    <button onClick={() => deleteFaculty(g.faculty)} disabled={busy} title="Delete faculty" className="p-1 rounded text-slate-300 hover:text-red-600"><Trash2 size={12} /></button>
                  )}
                </div>
              </div>
              {g.depts.length === 0 && <p className="px-2 pb-1 text-xs text-slate-400">No departments</p>}
              {g.depts.map((d: any) => (
                <button key={d.id} onClick={() => changeSelected(d.id)}
                  className={'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-left transition-all ' + (selected === d.id ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-md shadow-violet-500/30' : 'text-slate-700 hover:bg-violet-50')}>
                  <span className="truncate">{d.name}</span>
                  <span className={'text-xs px-2 py-0.5 rounded-full ' + (selected === d.id ? 'bg-white/20' : 'bg-slate-100 text-slate-500')}>{totalOf(d.id)}</span>
                </button>
              ))}
            </div>
          ))}
          <div className="border-t border-slate-100 pt-2">
            <button onClick={() => changeSelected('none')}
              className={'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-left transition-all ' + (selected === 'none' ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-50')}>
              <span>Unassigned</span>
              <span className={'text-xs px-2 py-0.5 rounded-full ' + (selected === 'none' ? 'bg-white/20' : 'bg-amber-50 text-amber-700')}>{totalOf('none')}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-3 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-lg shadow-slate-200/40 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-md"><GraduationCap size={18} className="text-white" /></div>
              <div>
                <div className="font-bold text-slate-900">{headerName || 'No departments yet'}</div>
                <div className="text-xs text-slate-500">{selectedFaculty ? selectedFaculty.name : selected === 'none' ? 'Records with no department' : 'No faculty'}</div>
              </div>
            </div>
            {selectedDept && (
              <div className="flex gap-2">
                <button onClick={renameDepartment} disabled={busy} className={ghostBtn}>Rename</button>
                <button onClick={deleteDepartment} disabled={busy} className={ghostBtn}>Delete</button>
              </div>
            )}
          </div>

          {withoutProfile > 0 && (
            <p className="text-xs text-amber-700">{withoutProfile} student(s) have no academic profile yet, so they are not listed. Create their profiles on the Students page.</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-slate-100">
              {TABS.map((t) => (
                <button key={t.key} onClick={() => changeTab(t.key)}
                  className={'px-3 py-2 rounded-lg text-sm font-semibold transition-all ' + (tab === t.key ? 'bg-white text-violet-700 shadow' : 'text-slate-500 hover:text-slate-700')}>
                  {t.label} ({countOf(selected, t.key)})
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className={inputCls + ' max-w-xs'} />
              <button onClick={printCurrentList} disabled={visibleRows.length === 0} title="Print this list" className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-100 text-sm font-semibold transition-all disabled:opacity-50">
                <Printer size={14} strokeWidth={2.2} /> Print
              </button>
            </div>
          </div>

          {checked.size > 0 && (
            <div className="flex flex-wrap items-center gap-3 px-4 py-3 rounded-xl bg-violet-50 border border-violet-100">
              <span className="text-sm font-semibold text-violet-800">{checked.size} selected</span>
              <select value={moveTarget} onChange={(e) => setMoveTarget(e.target.value)} className={inputCls + ' w-auto'}>
                <option value="">Move to department...</option>
                {moveOptions.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <button onClick={moveChecked} disabled={busy || !moveTarget} className={primaryBtn}>{busy ? <Loader2 size={16} className="animate-spin" /> : null}Move</button>
              <button onClick={() => setChecked(new Set())} className={ghostBtn}>Clear</button>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 shadow-lg shadow-slate-200/40 overflow-hidden">
            {visibleRows.length === 0 ? (
              <div className="py-14 text-center text-slate-400 text-sm space-y-2">
                <div>
                  {departments.length === 0 && selected === 'none'
                    ? 'No departments yet. Add a faculty and a department to begin.'
                    : q && countOf(selected, tab) > 0
                      ? `No matching ${tab} for "${search.trim()}".`
                      : 'Nothing here.'}
                </div>
                {q && (
                  <button type="button" onClick={() => setSearch('')} className={ghostBtn}>
                    Clear search
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="py-3 px-4 w-10"><input type="checkbox" checked={allVisibleChecked} onChange={toggleAll} /></th>
                      {HEADERS[tab].map((h) => <th key={h} className="py-3 px-4">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleRows.map((r) => (
                      <React.Fragment key={r.id}>
                        <tr className="hover:bg-violet-50/40">
                          <td className="py-2.5 px-4"><input type="checkbox" checked={checked.has(r.id)} onChange={() => toggleRow(r.id)} /></td>
                          {r.cells.map((c, i) => <td key={i} className={'py-2.5 px-4 ' + (i === 0 ? 'font-semibold text-slate-900' : 'text-slate-600')}>{c}</td>)}
                          {tab === 'programmes' && (
                            <td className="py-2.5 px-4 text-right">
                              <button onClick={() => setExpandedProg(expandedProg === r.id ? null : r.id)} className="text-violet-600 hover:text-violet-700 text-xs font-semibold">
                                {expandedProg === r.id ? 'Hide' : 'View'}
                              </button>
                            </td>
                          )}
                        </tr>
                        {tab === 'programmes' && expandedProg === r.id && (
                          <tr>
                            <td colSpan={HEADERS[tab].length + 2} className="p-4 bg-slate-50/60">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Courses ({(programmeCourses[r.id] || []).length})</p>
                                  {(programmeCourses[r.id] || []).length === 0 ? (
                                    <p className="text-xs text-slate-400 italic">No courses linked to this programme yet.</p>
                                  ) : (
                                    <div className="space-y-1">
                                      {(programmeCourses[r.id] || []).map((c: any) => (
                                        <div key={c.id} className="flex items-center gap-2 text-xs text-slate-700 px-2 py-1 bg-white rounded border border-slate-100">
                                          <span className="font-mono font-bold text-violet-700">{c.course_code}</span>
                                          <span className="flex-1 truncate">{c.course_title}</span>
                                          <span className="text-slate-400">{c.credit_units || 0}u</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                                <div>
                                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Students ({(programmeStudents[r.id] || []).length})</p>
                                  {(programmeStudents[r.id] || []).length === 0 ? (
                                    <p className="text-xs text-slate-400 italic">No students enrolled in this programme yet.</p>
                                  ) : (
                                    <div className="space-y-1 max-h-48 overflow-y-auto">
                                      {(programmeStudents[r.id] || []).map((s: any) => (
                                        <div key={s.id} className="flex items-center gap-2 text-xs text-slate-700 px-2 py-1 bg-white rounded border border-slate-100">
                                          <span className="flex-1 truncate">{s.first_name} {s.last_name}</span>
                                          <span className="text-slate-400 font-mono">{s.admission_no || '-'}</span>
                                          <span className="text-slate-400">L{s.current_level || '-'}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
