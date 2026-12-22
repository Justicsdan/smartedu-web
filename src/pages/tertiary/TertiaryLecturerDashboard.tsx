import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { dbProxy } from '../../lib/dbProxy'
import type { ProgrammeType } from '../../utils/tertiaryGrading'
import {
  BookOpen,
  FileText,
  Video,
  ClipboardList,
  ClipboardCheck,
  Users,
  RefreshCw,
  AlertCircle,
  ArrowRight,
  GraduationCap,
} from 'lucide-react'

interface CourseRow {
  id: string
  course_code?: string
  course_title?: string
  credit_units?: number
  level?: number
  programme_type?: ProgrammeType | string
  lecturer_id?: string | null
  teacher_id?: string | null
}

interface EnrollmentRow {
  id: string
  course_id: string
  student_id: string
  status?: string
}

const QUICK_ACTIONS = [
  {
    title: 'Results Entry',
    description: 'Record scores, grades, GP/QP, or IJMB subject points.',
    path: '/dashboard/tertiary/lecturer/results',
    icon: FileText,
  },
  {
    title: 'Live Lectures',
    description: 'Schedule or join live teaching sessions for your courses.',
    path: '/dashboard/tertiary/lecturer/live-lectures',
    icon: Video,
  },
  {
    title: 'Exams (CBT)',
    description: 'Create and manage computer-based tests and assessments.',
    path: '/dashboard/tertiary/lecturer/exams',
    icon: ClipboardList,
  },
  {
    title: 'Lecture Plans',
    description: 'Submit and track course lecture plans.',
    path: '/dashboard/tertiary/lecturer/lesson-plans',
    icon: ClipboardCheck,
  },
]

const OFFICE_ACTIONS: Record<string, any[]> = {
  bursar: [{ title: 'Fees and Payments', description: 'Monitor tuition and payments.', path: '/dashboard/tertiary/admin/fees', icon: FileText }, { title: 'Students', description: 'Check student records.', path: '/dashboard/tertiary/admin/students', icon: Users }],
  accountant: [{ title: 'Fees and Payments', description: 'Record and monitor payments.', path: '/dashboard/tertiary/admin/fees', icon: FileText }, { title: 'Students', description: 'Check student records.', path: '/dashboard/tertiary/admin/students', icon: Users }],
  exam_officer: [{ title: 'Enter Results', description: 'Oversee result entry.', path: '/dashboard/tertiary/admin/results', icon: FileText }, { title: 'Publish Results', description: 'Publish approved results.', path: '/dashboard/tertiary/admin/publish', icon: ClipboardCheck }, { title: 'Broadsheet', description: 'View broadsheet.', path: '/dashboard/tertiary/admin/broadsheet', icon: ClipboardList }],
  admission_officer: [{ title: 'Students', description: 'Admitted student records.', path: '/dashboard/tertiary/admin/students', icon: Users }, { title: 'Enrollments', description: 'Course enrollments.', path: '/dashboard/tertiary/admin/enrollments', icon: ClipboardList }],
  records_officer: [{ title: 'Students', description: 'Student records.', path: '/dashboard/tertiary/admin/students', icon: Users }, { title: 'Enrollments', description: 'Course enrollments.', path: '/dashboard/tertiary/admin/enrollments', icon: ClipboardList }],
  ict_officer: [{ title: 'Staff and Offices', description: 'Staff accounts and office assignment.', path: '/dashboard/tertiary/admin/teachers', icon: Users }, { title: 'Credentials', description: 'Staff and student login credentials.', path: '/dashboard/tertiary/credentials', icon: ClipboardCheck }, { title: 'Students', description: 'Student account status.', path: '/dashboard/tertiary/admin/students', icon: Users }, { title: 'Announcements', description: 'Publish system notices.', path: '/dashboard/tertiary/admin/announcements', icon: FileText }, { title: 'Courses', description: 'Course setup support.', path: '/dashboard/tertiary/admin/courses', icon: BookOpen }, { title: 'Settings', description: 'Institution and system settings.', path: '/dashboard/tertiary/admin/settings', icon: ClipboardList }],
  hod: [{ title: 'Department Results', description: 'Review department result entry.', path: '/dashboard/tertiary/admin/results', icon: FileText }, { title: 'Broadsheet', description: 'Department broadsheet.', path: '/dashboard/tertiary/admin/broadsheet', icon: ClipboardList }, { title: 'Department Courses', description: 'Courses in your department.', path: '/dashboard/tertiary/admin/courses', icon: BookOpen }, { title: 'Students', description: 'Department students.', path: '/dashboard/tertiary/admin/students', icon: Users }],
  dean: [{ title: 'Faculty Results', description: 'Review faculty results.', path: '/dashboard/tertiary/admin/results', icon: FileText }, { title: 'Publish Results', description: 'Publish faculty results.', path: '/dashboard/tertiary/admin/publish', icon: ClipboardCheck }, { title: 'Broadsheet', description: 'Faculty broadsheet.', path: '/dashboard/tertiary/admin/broadsheet', icon: ClipboardList }, { title: 'Students', description: 'Faculty students.', path: '/dashboard/tertiary/admin/students', icon: Users }],
  provost: [{ title: 'Approvals', description: 'Institution approvals and oversight.', path: '/dashboard/tertiary/office-records', icon: ClipboardCheck }, { title: 'Students', description: 'Institution students.', path: '/dashboard/tertiary/admin/students', icon: Users }, { title: 'Staff and Offices', description: 'Staff offices overview.', path: '/dashboard/tertiary/admin/teachers', icon: Users }, { title: 'Fees', description: 'Institution fees overview.', path: '/dashboard/tertiary/admin/fees', icon: FileText }],
  project_supervisor: [{ title: 'Project Records', description: 'Supervision and project milestones.', path: '/dashboard/tertiary/office-records', icon: ClipboardList }, { title: 'Results Entry', description: 'Record project scores.', path: '/dashboard/tertiary/lecturer/results', icon: FileText }, { title: 'Students', description: 'Supervised students.', path: '/dashboard/tertiary/admin/students', icon: Users }],
  hostel_officer: [{ title: 'Hostel Records', description: 'Allocations and hostel issues.', path: '/dashboard/tertiary/office-records', icon: ClipboardList }, { title: 'Students', description: 'Resident student records.', path: '/dashboard/tertiary/admin/students', icon: Users }, { title: 'Announcements', description: 'Hostel notices.', path: '/dashboard/tertiary/admin/announcements', icon: FileText }],
  librarian: [{ title: 'Library Desk', description: 'Tick students in and out of the library.', path: '/dashboard/tertiary/office-records?view=desk', icon: BookOpen }, { title: 'Book Loans', description: 'Borrowers, due dates, returns and overdue books.', path: '/dashboard/tertiary/office-records?view=loans', icon: BookOpen }, { title: 'Book Catalogue', description: 'Books, copies, shelf location and availability.', path: '/dashboard/tertiary/office-records?view=catalogue', icon: BookOpen }, { title: 'Overdue and Fines', description: 'Overdue books, fines, lost and damaged charges.', path: '/dashboard/tertiary/office-records?view=overdue', icon: ClipboardList }, { title: 'Students', description: 'Borrower records.', path: '/dashboard/tertiary/admin/students', icon: Users }, { title: 'Announcements', description: 'Library notices.', path: '/dashboard/tertiary/admin/announcements', icon: FileText }],
  clinic_officer: [{ title: 'Clinic Records', description: 'Visits and referrals.', path: '/dashboard/tertiary/office-records', icon: ClipboardList }, { title: 'Students', description: 'Patient student records.', path: '/dashboard/tertiary/admin/students', icon: Users }, { title: 'Announcements', description: 'Health notices.', path: '/dashboard/tertiary/admin/announcements', icon: FileText }],
  payroll_officer: [{ title: 'Payroll Records', description: 'Salary and allowance records.', path: '/dashboard/tertiary/office-records', icon: FileText }, { title: 'Fees', description: 'Finance overview.', path: '/dashboard/tertiary/admin/fees', icon: ClipboardList }, { title: 'Staff', description: 'Staff payroll list.', path: '/dashboard/tertiary/admin/teachers', icon: Users }],
  transcript_officer: [{ title: 'Transcripts', description: 'Generate student transcripts.', path: '/dashboard/tertiary/transcript', icon: FileText }, { title: 'Transcript Records', description: 'Requests and collection.', path: '/dashboard/tertiary/office-records', icon: ClipboardList }, { title: 'Students', description: 'Student records.', path: '/dashboard/tertiary/admin/students', icon: Users }],
  student_affairs: [{ title: 'Student Affairs Records', description: 'Welfare, discipline and clearance.', path: '/dashboard/tertiary/office-records', icon: ClipboardList }, { title: 'Students', description: 'Student records.', path: '/dashboard/tertiary/admin/students', icon: Users }, { title: 'Announcements', description: 'Student notices.', path: '/dashboard/tertiary/admin/announcements', icon: FileText }],
}
const TEACHING_OFFICES = ['lecturer','hod','dean','project_supervisor']
const OFFICE_SUBTITLE: Record<string,string> = { lecturer:'Your assigned courses, results and live lectures.', hod:'Department oversight: results, broadsheet and courses.', dean:'Faculty oversight: results, publishing and broadsheet.', provost:'Institution oversight and approvals.', exam_officer:'Result entry, publishing and broadsheet control.', project_supervisor:'Project supervision and milestones.', admission_officer:'Admissions and new student records.', records_officer:'Student records and enrolments.', transcript_officer:'Transcripts and academic records.', bursar:'Fees, payments and finance oversight.', accountant:'Payments and student fee records.', payroll_officer:'Staff payroll records.', student_affairs:'Student welfare and affairs.', hostel_officer:'Hostel allocation and residents.', librarian:'Student attendance, loans and returns.', clinic_officer:'Clinic visits and referrals.', ict_officer:'Accounts, access, credentials and system operation.' }


export default function TertiaryLecturerDashboard() {
  const { user } = useAuth() as { user: any }
  const schoolId: string = user?.school_id || user?.schoolId || (user?.role === 'school_admin' ? user?.id : '') || ''
  const lecturerId: string = user?.id || user?.teacher_id || user?.teacherId || ''

  const [courses, setCourses] = useState<CourseRow[]>([])
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([])
  const [filteredByLecturer, setFilteredByLecturer] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadDashboard = useCallback(async () => {
    if (!schoolId) {
      setError('No institution ID found on your account.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const [coursesRes, enrollRes] = await Promise.all([
        dbProxy.from('uni_courses').select('*').eq('school_id', schoolId).order('course_code'),
        dbProxy.from('uni_enrollments').select('id, course_id, student_id, semester_id, status').eq('school_id', schoolId),
        dbProxy.from('uni_course_lecturers').select('course_id, semester_id').eq('school_id', schoolId),
      ])
      if (coursesRes?.error) throw coursesRes.error
      if (enrollRes?.error) throw enrollRes.error

      const allCourses: CourseRow[] = coursesRes?.data || []
      const activeEnrollments: EnrollmentRow[] = (enrollRes?.data || []).filter(
        (e: EnrollmentRow) => !e.status || e.status === 'registered'
      )

      const hasAssignmentField = allCourses.some(
        (c) => Boolean(c.lecturer_id) || Boolean(c.teacher_id)
      )
      const assigned =
        lecturerId && hasAssignmentField && ['lecturer','project_supervisor'].includes(user?.office || 'lecturer')
          ? allCourses.filter(
              (c) => c.lecturer_id === lecturerId || c.teacher_id === lecturerId
            )
          : allCourses

      setCourses(assigned)
      setFilteredByLecturer(Boolean(lecturerId && hasAssignmentField && ['lecturer','project_supervisor'].includes(user?.office || 'lecturer')))
      setEnrollments(activeEnrollments)
    } catch (err: any) {
      setError(err?.message || 'Failed to load your office dashboard.')
    } finally {
      setLoading(false)
    }
  }, [schoolId, lecturerId])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const courseIds = new Set(courses.map((c) => c.id))
  const enrolledStudentIds = new Set(
    enrollments.filter((e) => courseIds.has(e.course_id)).map((e) => e.student_id)
  )
  const ijmbCount = courses.filter((c) => c.programme_type === 'ijmb').length

  const displayName =
    [user?.first_name, user?.last_name].filter(Boolean).join(' ').trim() ||
    user?.name ||
    'Staff'

  const office = String(user?.office || 'lecturer')
  const isTeaching = TEACHING_OFFICES.includes(office)

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] bg-gradient-to-br from-slate-50 via-white to-violet-50/30">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 border-4 border-violet-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-semibold text-slate-600">Loading your office workspace...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="px-3 sm:px-4 lg:px-6 py-4 sm:py-6 max-w-6xl mx-auto space-y-6 bg-gradient-to-br from-slate-50 via-white to-violet-50/30 min-h-screen">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-violet-100 text-violet-700 mb-2">
            <GraduationCap size={14} />
            {String(user?.office || 'lecturer').replace(/_/g,' ').replace(/\b\w/g, (c: string) => c.toUpperCase())} Portal
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Welcome, {displayName}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {OFFICE_SUBTITLE[office] || 'Your office workspace.'}
          </p>
        </div>

        <button
          onClick={loadDashboard}
          className="inline-flex items-center gap-2 self-start sm:self-auto px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-sm transition"
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          <AlertCircle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isTeaching && (<div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/70 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Courses</span>
            <BookOpen size={18} className="text-violet-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900">{courses.length}</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/70 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Enrolled Students</span>
            <Users size={18} className="text-violet-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900">{enrolledStudentIds.size}</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/70 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">IJMB Courses</span>
            <ClipboardList size={18} className="text-violet-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900">{ijmbCount}</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/70 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Units</span>
            <FileText size={18} className="text-violet-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900">
            {courses.reduce(
              (sum, c) => sum + (c.programme_type === 'ijmb' ? 0 : Number(c.credit_units || 0)),
              0
            )}
          </div>
        </div>
      </div>)}

      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">Quick Actions</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {(OFFICE_ACTIONS[office] || QUICK_ACTIONS).map((action: any) => {
            const Icon = action.icon
            return (
              <Link
                key={action.path}
                to={action.path}
                className="group bg-white rounded-2xl border border-slate-200/70 p-4 shadow-sm hover:border-violet-300 hover:shadow-md transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center group-hover:bg-violet-600 group-hover:text-white transition">
                    <Icon size={18} />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{action.title}</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">{action.description}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-violet-600 group-hover:translate-x-0.5 transition-transform">
                  Open <ArrowRight size={14} />
                </span>
              </Link>
            )
          })}
        </div>
      </section>

      {isTeaching && (<section className="bg-white rounded-2xl border border-slate-200/70 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Assigned Courses</h2>
            <p className="text-xs text-slate-500">Course roster counts from active registrations</p>
          </div>
          <Link
            to="/dashboard/tertiary/lecturer/results"
            className="text-xs font-semibold text-violet-600 hover:text-violet-700"
          >
            Enter Results →
          </Link>
        </div>

        {courses.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No courses found for this institution yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-5">Code</th>
                  <th className="py-3 px-4">Course Title</th>
                  <th className="py-3 px-4">Programme</th>
                  <th className="py-3 px-4">Level</th>
                  <th className="py-3 px-4">Units</th>
                  <th className="py-3 px-5 text-right">Students</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {courses.map((course) => {
                  const isIjmb = course.programme_type === 'ijmb'
                  const count = enrollments.filter((e) => e.course_id === course.id).length
                  return (
                    <tr key={course.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-5 font-semibold text-slate-900">{course.course_code || '—'}</td>
                      <td className="py-3 px-4 text-slate-700">{course.course_title || 'Untitled Course'}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                            isIjmb
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-violet-100 text-violet-700'
                          }`}
                        >
                          {isIjmb ? 'IJMB' : 'Degree'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{course.level ? `${course.level}L` : '—'}</td>
                      <td className="py-3 px-4 text-slate-600">{isIjmb ? 'Points' : (course.credit_units ?? 0)}</td>
                      <td className="py-3 px-5 text-right font-semibold text-slate-800">{count}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>)}
    </div>
  )
}
