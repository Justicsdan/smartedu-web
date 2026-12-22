import { useState, useEffect } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { dbProxy } from '../lib/dbProxy'
import {
  LayoutDashboard, BookOpen, Users, ClipboardList,
  FileText, FileSpreadsheet, Settings, LogOut, GraduationCap, Menu,
  Video, Megaphone, ClipboardCheck, CreditCard, KeyRound } from 'lucide-react'

interface NavItem { label: string; icon: any; path: string; heading?: string }

const ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', icon: LayoutDashboard, path: '/dashboard/tertiary/admin' },
  { label: 'Institution setup', heading: 'Institution setup', icon: LayoutDashboard, path: '#institution-setup' },
  { label: 'Departments', icon: ClipboardList, path: '/dashboard/tertiary/admin/departments' },
  { label: 'Programmes', icon: ClipboardCheck, path: '/dashboard/tertiary/admin/programmes' },
  { label: 'Courses', icon: BookOpen, path: '/dashboard/tertiary/admin/courses' },
  { label: 'People', heading: 'People', icon: LayoutDashboard, path: '#people' },
  { label: 'Students', icon: Users, path: '/dashboard/tertiary/admin/students' },
  { label: 'Staff and Offices', icon: GraduationCap, path: '/dashboard/tertiary/admin/teachers' },
  { label: 'Credentials', icon: KeyRound, path: '/dashboard/tertiary/credentials' },
  { label: 'Academics', heading: 'Academics', icon: LayoutDashboard, path: '#academics' },
  { label: 'Enrollments', icon: ClipboardList, path: '/dashboard/tertiary/admin/enrollments' },
  { label: 'Enter Results', icon: FileText, path: '/dashboard/tertiary/admin/results' },
  { label: 'Publish Results', icon: ClipboardCheck, path: '/dashboard/tertiary/admin/publish' },
  { label: 'Broadsheet', icon: FileSpreadsheet, path: '/dashboard/tertiary/admin/broadsheet' },
  { label: 'Exams', icon: FileText, path: '/dashboard/tertiary/admin/exams' },
  { label: 'Teaching', heading: 'Teaching', icon: LayoutDashboard, path: '#teaching' },
  { label: 'Live Lectures', icon: Video, path: '/dashboard/tertiary/admin/live-lectures' },
  { label: 'Announcements', icon: Megaphone, path: '/dashboard/tertiary/admin/announcements' },
  { label: 'Lecture Plans', icon: ClipboardCheck, path: '/dashboard/tertiary/admin/lesson-plans' },
  { label: 'Finance', heading: 'Finance', icon: LayoutDashboard, path: '#finance' },
  { label: 'Fees & Payments', icon: CreditCard, path: '/dashboard/tertiary/admin/fees' },
  { label: 'Office Records', icon: ClipboardList, path: '/dashboard/tertiary/office-records' },
  { label: 'Transcript', icon: FileText, path: '/dashboard/tertiary/transcript' },
  { label: 'System', heading: 'System', icon: LayoutDashboard, path: '#system' },
  { label: 'Settings', icon: Settings, path: '/dashboard/tertiary/admin/settings' },
]

const STUDENT_NAV: NavItem[] = [
  { label: 'Dashboard', icon: LayoutDashboard, path: '/dashboard/tertiary/student' },
  { label: 'My Results', icon: FileText, path: '/dashboard/tertiary/student/results' },
  { label: 'Tuition Fees', icon: FileText, path: '/dashboard/tertiary/student/tuition' },
  { label: 'Course Registration', icon: ClipboardList, path: '/dashboard/tertiary/student/registration' },
  { label: 'Live Lectures', icon: Video, path: '/dashboard/tertiary/student/live-lectures' },
  { label: 'CBT Exams', icon: ClipboardList, path: '/dashboard/tertiary/student/cbt' },
  { label: 'Assignments', icon: ClipboardList, path: '/dashboard/tertiary/student/assignments' },
  { label: 'Announcements', icon: Megaphone, path: '/dashboard/tertiary/student/announcements' },
  { label: 'Complaints', icon: Megaphone, path: '/dashboard/tertiary/student/complaints' },
  { label: 'Profile', icon: Users, path: '/dashboard/tertiary/student/profile' },
]

const LECTURER_NAV: NavItem[] = [
  { label: 'Dashboard', icon: LayoutDashboard, path: '/dashboard/tertiary/lecturer' },
  { label: 'Results Entry', icon: FileText, path: '/dashboard/tertiary/lecturer/results' },
  { label: 'Live Lectures', icon: Video, path: '/dashboard/tertiary/lecturer/live-lectures' },
  { label: 'Exams', icon: ClipboardList, path: '/dashboard/tertiary/lecturer/exams' },
  { label: 'Lecture Plans', icon: ClipboardCheck, path: '/dashboard/tertiary/lecturer/lesson-plans' },
]

const L = '/dashboard/tertiary/lecturer'
const A = '/dashboard/tertiary/admin'
const OFFICE_PATHS: Record<string, string[]> = {
  lecturer: [L, L+'/results', L+'/live-lectures', L+'/exams', L+'/lesson-plans'],
  hod: [L, L+'/results', L+'/live-lectures', L+'/exams', L+'/lesson-plans', A+'/students', A+'/courses', A+'/broadsheet', A+'/publish'],
  dean: [L, L+'/results', A+'/departments', A+'/programmes', A+'/courses', A+'/students', A+'/broadsheet', A+'/publish'],
  exam_officer: [L, A+'/results', A+'/publish', A+'/broadsheet', A+'/exams', A+'/enrollments'],
  project_supervisor: [L, '/dashboard/tertiary/office-records', L+'/results', A+'/students', L+'/lesson-plans'],
  admission_officer: [L, '/dashboard/tertiary/office-records', A+'/students', A+'/enrollments', '/dashboard/tertiary/credentials'],
  records_officer: [L, '/dashboard/tertiary/office-records', '/dashboard/tertiary/transcript', A+'/students', A+'/enrollments', '/dashboard/tertiary/credentials'],
  transcript_officer: [L, '/dashboard/tertiary/transcript', '/dashboard/tertiary/office-records', A+'/students', A+'/broadsheet'],
  bursar: [L, A+'/fees', A+'/students'],
  accountant: [L, A+'/fees', A+'/students'],
  payroll_officer: [L, '/dashboard/tertiary/office-records', A+'/fees', A+'/teachers'],
  student_affairs: [L, '/dashboard/tertiary/office-records', A+'/students', A+'/announcements'],
  hostel_officer: [L, '/dashboard/tertiary/office-records', A+'/students', A+'/announcements'],
  librarian: [L, '/dashboard/tertiary/office-records', A+'/students', A+'/announcements'],
  clinic_officer: [L, '/dashboard/tertiary/office-records', A+'/students', A+'/announcements'],
  ict_officer: [L, A+'/teachers', A+'/students', '/dashboard/tertiary/credentials', A+'/courses', A+'/exams', A+'/announcements', A+'/settings'],
  provost: ADMIN_NAV.filter(i=>!i.heading).map(i=>i.path),
  admin: ADMIN_NAV.filter(i=>!i.heading).map(i=>i.path),
}
export const STAFF_OFFICES = ['lecturer','hod','dean','exam_officer','project_supervisor','admission_officer','records_officer','transcript_officer','bursar','accountant','payroll_officer','student_affairs','hostel_officer','librarian','clinic_officer','ict_officer','provost','admin']

const INSTITUTION_LABELS: Record<string, string> = {
  university: 'University',
  polytechnic: 'Polytechnic',
  college_of_education: 'College of Education',
  monotechnic: 'Monotechnic',
  nursing_school: 'College of Nursing',
  college_of_agriculture: 'College of Agriculture',
  ieic: 'Innovation Enterprise Inst.',
}

export default function TertiaryLayout() {
  const { user, logout } = useAuth() as { user: any; logout: () => void }
  const location = useLocation()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [schoolInfo, setSchoolInfo] = useState<{ name?: string; school_type?: string }>({})

  const isAdmin = user?.role === 'school_admin'
  const isLecturer = user?.role === 'teacher'
  const office = String(user?.office || 'lecturer')
  const officePaths = OFFICE_PATHS[office] || OFFICE_PATHS.lecturer
  const OFFICE_RECORD_LABEL: Record<string,string> = { librarian:'Library Desk', hostel_officer:'Hostel Records', clinic_officer:'Clinic Records', payroll_officer:'Payroll Records', admission_officer:'Admission Records', records_officer:'Student Records Office', transcript_officer:'Transcript Records', student_affairs:'Student Affairs Records', project_supervisor:'Project Records', provost:'Head Office Approvals', admin:'HR Records' }
  const officeNavBase = [...LECTURER_NAV, ...ADMIN_NAV].filter((item, idx, arr) => !item.heading && officePaths.includes(item.path) && arr.findIndex(x => x.path === item.path) === idx).map(item => item.path === '/dashboard/tertiary/office-records' && OFFICE_RECORD_LABEL[office] ? { ...item, label: OFFICE_RECORD_LABEL[office], path: office === 'librarian' ? item.path + '?view=desk' : item.path } : item)
  const officeNav = office === 'librarian' ? officeNavBase.flatMap(item => item.label === 'Library Desk' ? [item, { label: 'Book Loans', icon: BookOpen, path: '/dashboard/tertiary/office-records?view=loans' }, { label: 'Book Catalogue', icon: BookOpen, path: '/dashboard/tertiary/office-records?view=catalogue' }, { label: 'Overdue and Fines', icon: ClipboardList, path: '/dashboard/tertiary/office-records?view=overdue' }] : [item]) : officeNavBase
  const nav = isAdmin ? ADMIN_NAV : isLecturer ? officeNav : STUDENT_NAV
  const portalLabel = isAdmin ? 'Admin' : isLecturer ? office.replace(/_/g,' ').replace(/\b\w/g, c => c.toUpperCase()) + ' Portal' : 'Student Portal'
  const displayName = [user?.first_name, user?.last_name].filter(Boolean).join(' ').trim()
    || user?.name || (isAdmin ? 'Admin' : isLecturer ? 'Lecturer' : 'Student')

  useEffect(() => {
    if (isLecturer && location.pathname.startsWith('/dashboard/tertiary') && location.pathname !== '/dashboard/tertiary' && !officePaths.includes(location.pathname)) {
      navigate(officePaths[0], { replace: true })
    }
  }, [isLecturer, location.pathname])

  useEffect(() => {
    const schoolId = user?.school_id || user?.schoolId || (isAdmin ? user?.id : '')
    if (!schoolId) return
    dbProxy.from('schools').select('name, school_type').eq('id', schoolId)
      .then(({ data }: any) => {
        if (data && data[0]) setSchoolInfo(data[0])
      })
      .catch(() => {})
  }, [user, isAdmin])

  const institutionLabel = INSTITUTION_LABELS[schoolInfo.school_type || ''] || 'Higher Institution'

  const handleLogout = () => {
    logout()
    navigate('/', { replace: true })
  }

  const SidebarContent = (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-5 py-5 border-b border-violet-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-purple-600 flex items-center justify-center shadow-lg shadow-violet-500/30 shrink-0">
            <GraduationCap size={18} className="text-white" strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 leading-tight truncate">
              {schoolInfo.name || 'SmartEdu'}
            </p>
            <p className="text-[10px] font-semibold text-violet-600 uppercase tracking-wider truncate">
              {institutionLabel}
            </p>
          </div>
        </div>
      </div>
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {nav.map((item, idx) => {
          if (item.heading) {
            return (
              <div key={`${item.path}-${item.label}`} className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">{item.heading}</div>
            )
          }
          const Icon = item.icon
          const active = item.path.includes('?') ? location.pathname + location.search === item.path : location.pathname === item.path && !location.search.includes('view=')
          return (
            <Link key={`${item.path}-${item.label}`} to={item.path}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                active
                  ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-md shadow-violet-500/30'
                  : 'text-slate-600 hover:bg-violet-50 hover:text-violet-700'
              }`}>
              <Icon size={16} strokeWidth={2.2} />
              {item.label}
            </Link>
          )
        })}
      </nav>
      <div className="px-3 py-4 border-t border-violet-100">
        <button onClick={handleLogout}
          className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-red-50 hover:text-red-600 transition-all w-full">
          <LogOut size={16} strokeWidth={2.2} />
          Logout
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <aside className="hidden md:flex w-64 h-screen sticky top-0 bg-white border-r border-slate-200 flex-col min-h-0">
        {SidebarContent}
      </aside>

      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 h-full bg-white flex flex-col min-h-0">
            {SidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 sm:px-6 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileOpen(true)} className="md:hidden p-2 -ml-2 rounded-lg hover:bg-slate-100">
              <Menu size={20} className="text-slate-700" />
            </button>
            <p className="text-sm font-bold text-slate-900">
              {institutionLabel} {portalLabel}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-slate-900">{displayName}</p>
              <p className="text-[10px] text-slate-500 uppercase tracking-wider">{isLecturer ? office.replace(/_/g, ' ') : user?.role?.replace(/_/g, ' ')}</p>
            </div>
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold shadow-md">
              {displayName.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
