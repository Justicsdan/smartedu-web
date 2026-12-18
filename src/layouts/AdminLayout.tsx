import { useState, useEffect, lazy, Suspense } from 'react'
import { Link, useLocation, useNavigate, Outlet } from 'react-router-dom'
import { dbProxy } from '../lib/dbProxy'
import { useAuth } from '../contexts/AuthContext'
const ChatBotWidget = lazy(() => import('../components/ChatBotWidget'))
import {
  LayoutDashboard, Users, GraduationCap, BookOpen, Calendar, ClipboardList,
  Award, Send, Settings, FileText, Wallet, Megaphone, Video, BarChart3,
  LogOut, Menu, X, ChevronLeft, School, User, Bot,
  ClipboardCheck,
} from 'lucide-react'

function pickString(record: any, ...keys: string[]): string {
  for (const k of keys) {
    const v = record?.[k]
    if (v !== null && v !== undefined && String(v).trim() !== '') return String(v).trim()
  }
  return ''
}

const NAV_SECTIONS = [
  {
    title: 'Overview',
    items: [
      { to: '/dashboard/schooladmin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
    ],
  },
  {
    title: 'People',
    items: [
      { to: '/dashboard/schooladmin/students', label: 'Students', icon: Users },
      { to: '/dashboard/schooladmin/teachers', label: 'Teachers', icon: GraduationCap },
      { to: '/dashboard/schooladmin/classes', label: 'Classes', icon: BookOpen },
    ],
  },
  {
    title: 'Academic',
    items: [
      { to: '/dashboard/schooladmin/academic', label: 'Academic Setup', icon: Calendar },
      { to: '/dashboard/schooladmin/scores', label: 'Enter Scores', icon: ClipboardList },
      { to: '/dashboard/schooladmin/publish', label: 'Publish Results', icon: Send },
      { to: '/dashboard/schooladmin/cbt', label: 'CBT Exams', icon: Award },
      { to: '/dashboard/schooladmin/assignments', label: 'Assignments', icon: ClipboardList },
    ],
  },
  {
    title: 'Operations',
    items: [
      { to: '/dashboard/schooladmin/fees', label: 'Fees', icon: Wallet },
      { to: '/dashboard/schooladmin/announcements', label: 'Announcements', icon: Megaphone },
      { to: '/dashboard/schooladmin/live-class', label: 'Live Class', icon: Video },
      { to: '/dashboard/schooladmin/lesson-plans', label: 'Lesson Plans', icon: ClipboardCheck },
      { to: '/dashboard/schooladmin/credentials', label: 'Credentials', icon: FileText },
    ],
  },
  {
    title: 'Reports',
    items: [
      { to: '/dashboard/schooladmin/reports', label: 'Reports', icon: BarChart3 },
      { to: '/dashboard/schooladmin/pace-scores', label: 'PACE Scores', icon: ClipboardList },
      { to: '/dashboard/schooladmin/ace-reports', label: 'ACE Reports', icon: FileText },
    ],
  },
  {
    title: 'System',
    items: [
      { to: '/dashboard/schooladmin/settings', label: 'Settings', icon: Settings },
    ],
  },
]

export default function AdminLayout() {
  const { user, logout } = useAuth() as { user: any; logout: () => void | Promise<void> }
  const location = useLocation()
  const navigate = useNavigate()

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [settings, setSettings] = useState<any>(null)
  const [scrolled, setScrolled] = useState(false)
  const [showUserMenu, setShowUserMenu] = useState(false)
  const [activeSessionName, setActiveSessionName] = useState('')
  const [activeTermName, setActiveTermName] = useState('')
  const [chatOpen, setChatOpen] = useState(false)
  const [schoolId, setSchoolId] = useState('')
  const [sessionsList, setSessionsList] = useState<any[]>([])
  const [termsList, setTermsList] = useState<any[]>([])
  const [activeSessionId, setActiveSessionId] = useState('')
  const [activeTermId, setActiveTermId] = useState('')
  const [switchingPeriod, setSwitchingPeriod] = useState(false)

  const schoolName = pickString(user, 'name') || 'School Admin'
  const logoUrl = pickString(user, 'logo_url')
  const schoolPrimary = settings?.primary_color || '#1e7a3c'
  const currentSession = activeSessionName || settings?.current_session || ''
  const currentTerm = activeTermName || settings?.current_term || ''

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const { data } = await dbProxy.from('school_settings').select('*').maybeSingle()
        if (data) setSettings(data)
        const sid = user?.school_id || user?.schoolId || user?.id || data?.school_id
        if (sid) { setSchoolId(sid); const [allSess, allTerms] = await Promise.all([dbProxy.from('academic_sessions').select('id, name, is_current').eq('school_id', sid), dbProxy.from('terms').select('id, name, session_id, is_current').eq('school_id', sid)]); const sRows = Array.isArray(allSess?.data) ? allSess.data : []; const tRows = Array.isArray(allTerms?.data) ? allTerms.data : []; const yearOf = (n: any) => parseInt(String(n || '').slice(0, 4)) || 0; const termRank = (n: any) => { const t = String(n || '').toLowerCase(); return t.includes('1') || t.includes('first') ? 1 : t.includes('2') || t.includes('second') ? 2 : t.includes('3') || t.includes('third') ? 3 : 9; }; sRows.sort((a: any, b: any) => yearOf(a.name) - yearOf(b.name) || String(a.name || '').localeCompare(String(b.name || ''))); tRows.sort((a: any, b: any) => termRank(a.name) - termRank(b.name) || String(a.name || '').localeCompare(String(b.name || ''))); setSessionsList(sRows); setTermsList(tRows); const curSess = sRows.find((r: any) => r.is_current) || sRows.find((r: any) => r.name === (data?.current_session || '')) || sRows[0]; if (curSess) { setActiveSessionId(curSess.id); if (curSess.name) setActiveSessionName(curSess.name); } const scopedTerms = curSess ? tRows.filter((t: any) => t.session_id === curSess.id) : tRows; const curTerm = scopedTerms.find((t: any) => t.is_current) || tRows.find((t: any) => t.is_current) || scopedTerms[0]; if (curTerm) { setActiveTermId(curTerm.id); if (curTerm.name) setActiveTermName(curTerm.name); } }
      } catch (e) { console.warn('Settings load failed', e) }
    }
    loadSettings()
  }, [])

  useEffect(() => {
    setSidebarOpen(false)
    setShowUserMenu(false)
  }, [location.pathname])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (sidebarOpen) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = ''
    return () => { document.body.style.overflow = '' }
  }, [sidebarOpen])

  const handleLogout = async () => {
    try { await logout() } catch {}
    navigate('/login-method')
  }

  const isActive = (item: { to: string; exact?: boolean }): boolean => {
    if (item.exact) return location.pathname === item.to
    return location.pathname === item.to || location.pathname.startsWith(item.to + '/')
  }

  const currentNavItem = NAV_SECTIONS
    .flatMap(s => s.items)
    .find(i => isActive(i))

  return (
    <div className="min-h-screen bg-slate-50 flex relative">
      {sidebarOpen && (
        <div className="fixed inset-0 z-30 bg-slate-900/60 backdrop-blur-sm lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-72 flex-shrink-0 transform transition-transform duration-300 ease-out ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'} flex flex-col text-white shadow-2xl`}
        style={{ background: `linear-gradient(180deg, ${schoolPrimary} 0%, ${schoolPrimary}e8 100%)` }}
      >
        {/* School header */}
        <div className="relative px-5 py-5 border-b border-white/15">
          <button onClick={() => setSidebarOpen(false)}
            className="lg:hidden absolute top-4 right-4 p-1.5 rounded-md text-white/80 hover:bg-white/10">
            <X size={18} />
          </button>
          <div className="flex items-center gap-3">
            {logoUrl ? (
              <img src={logoUrl} alt={schoolName}
                className="w-11 h-11 rounded-xl object-cover bg-white/95 ring-2 ring-white/40"
                onError={(e) => { const t = e.target as HTMLImageElement; t.style.display = 'none' }} />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-white/95 text-slate-700 flex items-center justify-center">
                <School size={22} strokeWidth={2.2} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold truncate">{schoolName}</div>
              <div className="text-[11px] text-white/80 truncate">Admin Portal</div>
            </div>
          </div>
        </div>

        {/* Nav sections */}
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title} className="mb-4">
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-white/40">
                {section.title}
              </div>
              <div className="space-y-1 mt-1">
                {section.items.map((item) => {
                  const active = isActive(item)
                  const Icon = item.icon
                  return (
                    <Link key={item.to} to={item.to}
                      className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition ${active ? 'bg-white text-slate-900 shadow-sm' : 'text-white/90 hover:bg-white/10'}`}>
                      <Icon size={16} strokeWidth={active ? 2.4 : 2.2} />
                      <span className="flex-1">{item.label}</span>
                      {active && <ChevronLeft size={12} className="rotate-180" strokeWidth={2.4} />}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Session info + logout */}
        <div className="px-3 py-3 border-t border-white/15 space-y-2">
          {(currentSession || currentTerm) && (
            <div className="px-3 py-2 rounded-lg bg-white/10 text-[11px]">
              <div className="font-semibold text-white/90">{currentSession || '—'}</div>
              <div className="text-white/70">{currentTerm || '—'}</div>
            </div>
          )}
          <button onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-white/90 hover:bg-red-500/30 transition">
            <LogOut size={16} strokeWidth={2.2} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className={`sticky top-0 z-20 bg-white/95 backdrop-blur-sm transition-shadow ${scrolled ? 'shadow-sm border-b border-slate-200' : 'border-b border-slate-100'}`}>
          <div className="flex items-center justify-between px-4 sm:px-6 py-3">
            <button onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-md text-slate-700 hover:bg-slate-100">
              <Menu size={20} strokeWidth={2.2} />
            </button>
            <div className="lg:hidden flex items-center gap-2 min-w-0 flex-1 ml-2">
              {logoUrl && <img src={logoUrl} alt="" className="w-7 h-7 rounded-md object-cover" />}
              <span className="font-bold text-slate-900 text-sm truncate">{schoolName}</span>
            </div>
            <div className="hidden lg:flex items-center gap-2 text-sm">
              <span className="text-slate-400">Admin Portal</span>
              <span className="text-slate-300">/</span>
              <span className="font-semibold text-slate-900">{currentNavItem?.label || 'Dashboard'}</span>
            </div>
            <div className="flex items-center gap-3">
              {(sessionsList.length > 0 || currentSession) && (
                <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-xs">
                  {sessionsList.length > 0 ? (
                    <select disabled={switchingPeriod} value={activeSessionId} onChange={async (e) => { const nextId = e.target.value; const nextSess = sessionsList.find((x: any) => x.id === nextId); if (!nextId || !schoolId) return; setSwitchingPeriod(true); try { await dbProxy.from('academic_sessions').update({ is_current: false }).eq('school_id', schoolId); await dbProxy.from('academic_sessions').update({ is_current: true }).eq('id', nextId); const sTerms = termsList.filter((t: any) => t.session_id === nextId); const pickTerm = sTerms.find((t: any) => t.is_current) || sTerms[0]; await dbProxy.from('terms').update({ is_current: false }).eq('school_id', schoolId); if (pickTerm?.id) await dbProxy.from('terms').update({ is_current: true }).eq('id', pickTerm.id); if (data?.id) await dbProxy.from('school_settings').update({ current_session: nextSess?.name || '', ...(pickTerm?.name ? { current_term: pickTerm.name } : {}) }).eq('id', data.id); window.location.reload(); } finally { setSwitchingPeriod(false); } }} className="bg-transparent font-semibold text-slate-700 focus:outline-none cursor-pointer">
                      {sessionsList.map((x: any) => (<option key={x.id} value={x.id}>{x.name}</option>))}
                    </select>
                  ) : (<span className="font-semibold text-slate-700">{currentSession}</span>)}
                  {termsList.filter((t: any) => !activeSessionId || t.session_id === activeSessionId).length > 0 ? (<><span className="text-slate-300">•</span><select disabled={switchingPeriod} value={activeTermId} onChange={async (e) => { const nextTermId = e.target.value; const nextTerm = termsList.find((x: any) => x.id === nextTermId); if (!nextTermId || !schoolId) return; setSwitchingPeriod(true); try { const scopeIds = termsList.filter((t: any) => t.session_id === (nextTerm?.session_id || activeSessionId)).map((t: any) => t.id); if (scopeIds.length > 0) await dbProxy.from('terms').update({ is_current: false }).in('id', scopeIds); else await dbProxy.from('terms').update({ is_current: false }).eq('school_id', schoolId); await dbProxy.from('terms').update({ is_current: true }).eq('id', nextTermId); if (data?.id && nextTerm?.name) await dbProxy.from('school_settings').update({ current_term: nextTerm.name }).eq('id', data.id); window.location.reload(); } finally { setSwitchingPeriod(false); } }} className="bg-transparent text-slate-600 focus:outline-none cursor-pointer">{termsList.filter((t: any) => !activeSessionId || t.session_id === activeSessionId).map((t: any) => (<option key={t.id} value={t.id}>{t.name}</option>))}</select></>) : (currentTerm && (<><span className="text-slate-300">•</span><span className="text-slate-500">{currentTerm}</span></>))}
                </div>
              )}

              {/* Clean Professional AI Assistant Button */}
              <button
                onClick={() => setChatOpen(true)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs transition"
                title="AI Assistant"
              >
                <Bot size={15} className="text-slate-600" />
                <span className="hidden sm:inline font-semibold">AI Assistant</span>
              </button>

              <div className="relative">
                <button onClick={() => setShowUserMenu(!showUserMenu)}
                  className="flex items-center gap-2 pl-1.5 pr-2 py-1.5 rounded-lg hover:bg-slate-100 transition">
                  <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs">
                    <User size={14} strokeWidth={2.2} />
                  </div>
                  <span className="hidden sm:block text-sm font-medium text-slate-700">Admin</span>
                </button>
                {showUserMenu && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setShowUserMenu(false)} />
                    <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-slate-200 py-2 z-40">
                      <div className="px-4 py-2 border-b border-slate-100">
                        <div className="text-sm font-bold text-slate-900 truncate">{schoolName}</div>
                        <div className="text-xs text-slate-500">Administrator</div>
                      </div>
                      <Link to="/dashboard/schooladmin/settings"
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
                        <Settings size={14} strokeWidth={2.2} />Settings
                      </Link>
                      <button onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-red-600 hover:bg-red-50">
                        <LogOut size={14} strokeWidth={2.2} />Logout
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0">
          <Outlet />
        </main>

        <footer className="px-4 sm:px-6 py-4 text-center text-[11px] text-slate-400 border-t border-slate-100">
          © {new Date().getFullYear()} {schoolName} • Admin Portal
        </footer>
      </div>

      <Suspense fallback={null}>
        <ChatBotWidget
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          role="School Admin"
          schoolContext={schoolName}
        />
      </Suspense>
    </div>
  )
}
