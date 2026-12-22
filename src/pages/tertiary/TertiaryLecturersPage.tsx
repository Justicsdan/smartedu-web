import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { dbProxy } from '../../lib/dbProxy'
import TeacherAssignModal from '../../components/admin/TeacherAssignModal'
import TeacherEditModal from '../../components/admin/TeacherEditModal'
import {
  GraduationCap, BookOpen, Users, Search, Mail, Phone,
  Briefcase, Award, Plus, Pencil, Trash2, CheckCircle2,
  AlertCircle, X, Layers, UserCheck
} from 'lucide-react'

interface Lecturer {
  id: string
  school_id: string
  staff_id?: string | null
  first_name: string
  last_name: string
  middle_name?: string | null
  email?: string | null
  phone?: string | null
  gender?: string | null
  department?: string | null
  qualification?: string | null
  office?: string | null
  is_active?: boolean | null
  passport_url?: string | null
}

interface UniCourse {
  id: string
  course_code: string
  course_title: string
  credit_units?: number | null
  level?: number | string | null
}

interface CourseLecturerLink {
  id: string
  course_id: string
  lecturer_id: string
}

function lecturerFullName(l: Lecturer): string {
  return [l.first_name, l.middle_name, l.last_name].filter(Boolean).join(' ').trim() || 'Unnamed Lecturer'
}

export default function TertiaryLecturersPage() {
  const { user } = useAuth() as { user: any }
  const schoolId = user?.school_id || user?.schoolId || user?.id || ''

  const [lecturers, setLecturers] = useState<Lecturer[]>([])
  const [courses, setCourses] = useState<UniCourse[]>([])
  const [assignments, setAssignments] = useState<CourseLecturerLink[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('ALL')

  const [assignTarget, setAssignTarget] = useState<Lecturer | null>(null)
  const [editTarget, setEditTarget] = useState<Lecturer | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Lecturer | null>(null)
  const [showAddForm, setShowAddForm] = useState(false)
  const [savingNew, setSavingNew] = useState(false)

  const [form, setForm] = useState({
    staff_id: '',
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    gender: '',
    department: '',
    qualification: '',
    office: 'lecturer',
    department_id: '',
    faculty_id: '',
  })
  const [deptOptions, setDeptOptions] = useState<any[]>([])
  const [facultyOptions, setFacultyOptions] = useState<any[]>([])

  const loadData = async () => {
    if (!schoolId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const [lecRes, crsRes, linkRes] = await Promise.all([
        dbProxy.from('teachers').select('*').eq('school_id', schoolId).order('first_name'),
        dbProxy.from('uni_courses').select('id, course_code, course_title, credit_units, level').eq('school_id', schoolId).order('course_code'),
        dbProxy.from('uni_course_lecturers').select('id, course_id, lecturer_id').eq('school_id', schoolId),
      ])
      if (lecRes.error) throw lecRes.error
      if (crsRes.error) throw crsRes.error
      if (linkRes.error) throw linkRes.error

      const [deptRes, facRes]: any[] = await Promise.all([
        dbProxy.from('uni_departments').select('*').eq('school_id', schoolId),
        dbProxy.from('uni_faculties').select('*').eq('school_id', schoolId),
      ])
      setDeptOptions(deptRes.data || []); setFacultyOptions(facRes.data || [])
      setLecturers((lecRes.data || []) as Lecturer[])
      setCourses((crsRes.data || []) as UniCourse[])
      setAssignments((linkRes.data || []) as CourseLecturerLink[])
    } catch (e: any) {
      setError(e?.message || 'Failed to load lecturers')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [schoolId])

  const courseMap = useMemo(() => {
    const map: Record<string, UniCourse> = {}
    for (const c of courses) map[c.id] = c
    return map
  }, [courses])

  const coursesByLecturer = useMemo(() => {
    const map: Record<string, UniCourse[]> = {}
    for (const link of assignments) {
      if (!link.lecturer_id || !link.course_id) continue
      const c = courseMap[link.course_id]
      if (!c) continue
      if (!map[link.lecturer_id]) map[link.lecturer_id] = []
      if (!map[link.lecturer_id].some((x) => x.id === c.id)) {
        map[link.lecturer_id].push(c)
      }
    }
    return map
  }, [assignments, courseMap])

  const departments = useMemo(() => {
    const set = new Set<string>()
    for (const l of lecturers) {
      const d = (l.department || '').trim()
      if (d) set.add(d)
    }
    return Array.from(set).sort()
  }, [lecturers])

  const stats = useMemo(() => {
    const assignedLecturerIds = new Set(assignments.map((a) => a.lecturer_id).filter(Boolean))
    const activeCount = lecturers.filter((l) => l.is_active !== false).length
    const unassignedCount = lecturers.filter((l) => !assignedLecturerIds.has(l.id)).length
    return {
      total: lecturers.length,
      active: activeCount,
      assigned: assignedLecturerIds.size,
      unassigned: unassignedCount,
    }
  }, [lecturers, assignments])

  const filteredLecturers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return lecturers.filter((l) => {
      if (departmentFilter !== 'ALL' && (l.department || '').trim() !== departmentFilter) {
        return false
      }
      if (!q) return true
      const hay = [
        lecturerFullName(l),
        l.staff_id || '',
        l.email || '',
        l.department || '',
        l.qualification || '',
      ].join(' ').toLowerCase()
      return hay.includes(q)
    })
  }, [lecturers, search, departmentFilter])

  const handleCreateLecturer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.first_name.trim() || !form.last_name.trim()) {
      setError('First name and last name are required.')
      return
    }
    if (form.office === 'hod' && !form.department_id) { setError('Select department for HOD.'); return }
    if (form.office === 'dean' && !form.faculty_id) { setError('Select faculty for Dean.'); return }
    setSavingNew(true)
    setError('')
    try {
      const generatedCode = 'LEC-' + Math.floor(100 + Math.random() * 900)
      const payload: Record<string, any> = {
        school_id: schoolId,
        staff_id: form.staff_id.trim() || generatedCode,
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        gender: form.gender || null,
        department: form.department.trim() || null,
        qualification: form.qualification.trim() || null,
        office: form.office || 'lecturer',
        department_id: form.department_id || null,
        faculty_id: form.faculty_id || null,
        is_active: true,
      }
      const { error: insErr } = await dbProxy.from('teachers').insert(payload)
      if (insErr) throw insErr
      setForm({
        staff_id: '',
        first_name: '',
        last_name: '',
        email: '',
        phone: '',
        gender: '',
        department: '',
        qualification: '',
        office: 'lecturer',
        department_id: '',
        faculty_id: '',
      })
      setShowAddForm(false)
      setSuccessMsg('Lecturer profile created.')
      await loadData()
    } catch (e: any) {
      setError(e?.message || 'Could not create lecturer.')
    } finally {
      setSavingNew(false)
    }
  }

  const handleDeleteLecturer = async () => {
    if (!deleteTarget) return
    setError('')
    try {
      await dbProxy.from('uni_course_lecturers').delete().eq('lecturer_id', deleteTarget.id)
      const { error: delErr } = await dbProxy.from('teachers').delete().eq('id', deleteTarget.id)
      if (delErr) throw delErr
      setSuccessMsg('Lecturer removed.')
      setDeleteTarget(null)
      await loadData()
    } catch (e: any) {
      setError(e?.message || 'Failed to remove lecturer.')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[55vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-medium text-slate-600">Loading faculty directory…</span>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Tertiary Faculty Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold">
            <GraduationCap size={14} />
            Faculty &amp; Course Allocation
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Staff and Offices</h1>
          <p className="text-sm text-slate-500">
            Manage every staff member and assign each person to an office. Use Edit on any staff row to change office, department or faculty.
          </p>
        </div>

        <button
          onClick={() => setShowAddForm(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition shrink-0"
        >
          <Plus size={16} />
          Add Staff
        </button>
      </div>

      {/* Tertiary Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200/80 p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Total Lecturers</span>
            <Users size={15} className="text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{stats.total}</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Teaching Courses</span>
            <BookOpen size={15} className="text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{stats.assigned}</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Unassigned</span>
            <Layers size={15} className="text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{stats.unassigned}</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Active Faculty</span>
            <UserCheck size={15} className="text-violet-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{stats.active}</div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"><h2 className="text-base font-bold text-slate-900">Office Management</h2><p className="text-sm text-slate-500">Who holds each office. Vacant offices need assignment through Edit or Add Staff.</p><div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">{'lecturer hod dean exam_officer project_supervisor admission_officer records_officer transcript_officer bursar accountant payroll_officer student_affairs hostel_officer librarian clinic_officer ict_officer provost admin'.split(' ').map((office)=>{const holders=lecturers.filter((l)=>(l.office||'lecturer')===office);return <div key={office} className={"rounded-xl border p-3 "+(holders.length?"border-indigo-200 bg-indigo-50":"border-amber-200 bg-amber-50")}><p className="text-xs font-bold uppercase text-slate-700">{office.replace(/_/g,' ')}</p><p className="text-lg font-bold">{holders.length}</p><p className="text-xs text-slate-600">{holders.length?holders.map((h)=>lecturerFullName(h)).join(', '):'Vacant'}</p></div>})}</div></div>
{/* Filter & Search Bar */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, staff ID, department, or email…"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 outline-none text-sm text-slate-900"
          />
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-500">Department:</label>
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 outline-none focus:border-indigo-500"
          >
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          <AlertCircle size={17} className="shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError('')} className="text-red-500 hover:text-red-700"><X size={15} /></button>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 size={17} className="shrink-0" />
          <span className="flex-1">{successMsg}</span>
          <button onClick={() => setSuccessMsg('')} className="text-emerald-600 hover:text-emerald-800"><X size={15} /></button>
        </div>
      )}

      {/* Lecturers Table / Directory */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        {filteredLecturers.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <p className="text-base font-semibold text-slate-800">No lecturers match your current filter</p>
            <p className="text-sm text-slate-500">Add a lecturer or clear the search/department filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4">Lecturer</th>
                  <th className="py-3.5 px-4">Department &amp; Qualification</th>
                  <th className="py-3.5 px-4">Assigned Courses</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredLecturers.map((lec) => {
                  const assignedCourses = coursesByLecturer[lec.id] || []
                  return (
                    <tr key={lec.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-4 px-4">
                        <div className="font-semibold text-slate-900">{lecturerFullName(lec)}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Staff ID: <span className="font-medium text-slate-700">{lec.staff_id || '—'}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-slate-500">
                          {lec.email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail size={12} className="text-slate-400" />
                              {lec.email}
                            </span>
                          )}
                          {lec.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone size={12} className="text-slate-400" />
                              {lec.phone}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-4">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                          <Briefcase size={13} className="text-indigo-600" />
                          {(lec.office || 'lecturer').replace(/_/g,' ')} · {lec.department || 'General Faculty'}
                        </div>
                        {lec.qualification && (
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1">
                            <Award size={13} className="text-slate-400" />
                            <span>{lec.qualification}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-4 px-4">
                        {assignedCourses.length === 0 ? (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-500">
                            No courses assigned
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {assignedCourses.map((c) => (
                              <span
                                key={c.id}
                                className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/70"
                              >
                                {c.course_code}{c.course_title ? ` · ${c.course_title}` : ''}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="py-4 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => setAssignTarget(lec)}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold border border-indigo-200 transition"
                          >
                            Assign Courses
                          </button>
                          <button
                            onClick={() => setEditTarget(lec)}
                            className="p-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 transition"
                            title="Edit Lecturer"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(lec)}
                            className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 transition"
                            title="Remove Lecturer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Lecturer Modal */}
      {showAddForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setShowAddForm(false)}>
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Add Lecturer</h2>
                <p className="text-xs text-slate-500">Create a higher-institution lecturer record</p>
              </div>
              <button onClick={() => setShowAddForm(false)} className="text-slate-400 hover:text-slate-600"><X size={20} /></button>
            </div>

            <form onSubmit={handleCreateLecturer} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={form.first_name}
                    onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    value={form.last_name}
                    onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Staff ID</label>
                  <input
                    type="text"
                    value={form.staff_id}
                    onChange={(e) => setForm({ ...form, staff_id: e.target.value })}
                    placeholder="e.g. LEC-002"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                  <input
                    type="text"
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    placeholder="e.g. Computer Science"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Academic Qualification</label>
                  <input
                    type="text"
                    value={form.qualification}
                    onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                    placeholder="e.g. Ph.D., M.Sc."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    <option value="">Select…</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </div>
              </div>


              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Office</label>
                <select value={form.office} onChange={(e) => setForm({ ...form, office: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white">
                  <option value="lecturer">Lecturer</option><option value="hod">Hod</option><option value="dean">Dean</option><option value="exam_officer">Exam Officer</option><option value="project_supervisor">Project Supervisor</option><option value="admission_officer">Admission Officer</option><option value="records_officer">Records Officer</option><option value="transcript_officer">Transcript Officer</option><option value="bursar">Bursar</option><option value="accountant">Accountant</option><option value="payroll_officer">Payroll Officer</option><option value="student_affairs">Student Affairs</option><option value="hostel_officer">Hostel Officer</option><option value="librarian">Librarian</option><option value="clinic_officer">Clinic Officer</option><option value="ict_officer">Ict Officer</option><option value="provost">Provost / VC / Rector</option><option value="admin">Admin</option>
                </select>
                <p className="text-xs text-slate-500 mt-1">Staff will only see pages for this office.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><label className="block text-xs font-semibold text-slate-700 mb-1">Department Assignment</label>
                <select value={form.department_id} onChange={(e) => { const d = deptOptions.find((x: any) => x.id === e.target.value); setForm({ ...form, department_id: e.target.value, department: d?.name || form.department, faculty_id: d?.faculty_id || form.faculty_id }) }} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"><option value="">Select department</option>{deptOptions.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
                <div><label className="block text-xs font-semibold text-slate-700 mb-1">Faculty Assignment</label>
                <select value={form.faculty_id} onChange={(e) => setForm({ ...form, faculty_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"><option value="">Select faculty</option>{facultyOptions.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>
              </div>
              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingNew}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {savingNew ? 'Saving…' : 'Save Lecturer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Course Assignments Modal */}
      {assignTarget && (
        <TeacherAssignModal
          teacher={{
            id: assignTarget.id,
            first_name: assignTarget.first_name,
            last_name: assignTarget.last_name,
            staff_id: assignTarget.staff_id || '',
          }}
          classes={[]}
          schoolId={schoolId}
          onClose={() => {
            setAssignTarget(null)
            loadData()
          }}
          onChanged={loadData}
        />
      )}

      {/* Edit Lecturer Modal */}
      {editTarget && (
        <TeacherEditModal
          showOffice
          teacher={editTarget as any}
          onClose={() => setEditTarget(null)}
          onSaved={() => {
            setEditTarget(null)
            loadData()
          }}
        />
      )}

      {/* Confirm Remove Lecturer */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setDeleteTarget(null)}>
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-slate-900">Remove Lecturer?</h3>
            <p className="text-sm text-slate-600">
              This will remove <strong>{lecturerFullName(deleteTarget)}</strong> ({deleteTarget.staff_id || 'no ID'}) and clear their course assignments in <code className="text-xs">uni_course_lecturers</code>.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteLecturer}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
