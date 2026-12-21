import { useState, useEffect, useMemo } from "react"
import { dbProxy } from '../../lib/dbProxy'
import { useAuth } from '../../contexts/AuthContext'
import { Calendar, CalendarDays, Plus, CheckCircle, Loader2, AlertCircle, X, Save } from 'lucide-react'

type Tab = 'sessions' | 'terms'

interface Session {
  id: string
  name: string
  is_current: boolean
  created_at: string
}

interface Term {
  id: string
  name: string
  session_id: string
  is_current: boolean
  term_start_date: string | null
  term_end_date: string | null
  created_at: string
}

export default function AcademicPage() {
  const { user } = useAuth()
  const schoolId = user?.id || ''

  const [tab, setTab] = useState<Tab>('sessions')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const [sessions, setSessions] = useState<Session[]>([])
  const [terms, setTerms] = useState<Term[]>([])

  const [showSessionModal, setShowSessionModal] = useState(false)
  const [showTermModal, setShowTermModal] = useState(false)
  const [sessionForm, setSessionForm] = useState({ name: '' })
  const [termForm, setTermForm] = useState({ name: '', session_id: '', term_start_date: '', term_end_date: '' })
  const [editingTermId, setEditingTermId] = useState('')

  const yearOf = (name?: string) => parseInt(String(name || '').slice(0, 4)) || 0
  const termRank = (name?: string) => {
    const t = String(name || '').toLowerCase()
    if (t.includes('1') || t.includes('first')) return 1
    if (t.includes('2') || t.includes('second')) return 2
    if (t.includes('3') || t.includes('third')) return 3
    return 9
  }
  const sortedSessions = useMemo(
    () => [...sessions].sort((a, b) => yearOf(a.name) - yearOf(b.name) || a.name.localeCompare(b.name)),
    [sessions]
  )
  const sortedTerms = useMemo(
    () => [...terms].sort((a, b) => {
      const sa = sessions.find(x => x.id === a.session_id)
      const sb = sessions.find(x => x.id === b.session_id)
      return yearOf(sa?.name) - yearOf(sb?.name) || termRank(a.name) - termRank(b.name) || a.name.localeCompare(b.name)
    }),
    [terms, sessions]
  )

  useEffect(() => {
    if (!schoolId) return
    ;(async () => {
      setLoading(true)
      try {
        const [sRes, tRes] = await Promise.all([
          dbProxy.from('academic_sessions').select('*').eq('school_id', schoolId).order('created_at', { ascending: false }),
          dbProxy.from('terms').select('*').eq('school_id', schoolId).order('created_at', { ascending: false }),
        ])
        if (sRes.error) throw sRes.error
        if (tRes.error) throw tRes.error
        setSessions((sRes.data || []) as Session[])
        setTerms((tRes.data || []) as Term[])
      } catch (e: any) {
        setError(e.message || 'Failed to load')
      } finally {
        setLoading(false)
      }
    })()
  }, [schoolId])

  const saveSession = async () => {
    if (!sessionForm.name.trim()) { setError('Session name is required'); return }
    setError('')
    try {
      // 1. Set all existing sessions to is_current = false for this school
      await dbProxy.from('academic_sessions').update({ is_current: false }).eq('school_id', schoolId)
      // 2. Insert the new session as is_current = true
      const { error } = await dbProxy.from('academic_sessions').insert({
        school_id: schoolId,
        name: sessionForm.name.trim(),
        is_current: true,
      })
      if (error) throw error
      setShowSessionModal(false)
      setSessionForm({ name: '' })
      const { data } = await dbProxy.from('academic_sessions').select('*').eq('school_id', schoolId).order('created_at', { ascending: false })
      setSessions((data || []) as Session[])
      setSuccessMsg('Session created and set as current')
    } catch (e: any) {
      setError(e.message || 'Save failed')
    }
  }

  const saveTerm = async () => {
    if (!termForm.name.trim() || !termForm.session_id) { setError('Term name and session are required'); return }
    setError('')
    try {
      const payload = {
        name: termForm.name.trim(),
        session_id: termForm.session_id,
        term_start_date: termForm.term_start_date || null,
        term_end_date: termForm.term_end_date || null,
      }
      const { error } = editingTermId
        ? await dbProxy.from('terms').update(payload).eq('id', editingTermId).eq('school_id', schoolId)
        : await dbProxy.from('terms').insert({ school_id: schoolId, is_current: false, ...payload })
      if (error) throw error
      setShowTermModal(false)
      setEditingTermId('')
      setTermForm({ name: '', session_id: '', term_start_date: '', term_end_date: '' })
      const { data } = await dbProxy.from('terms').select('*').eq('school_id', schoolId).order('created_at', { ascending: false })
      const curSess = (sessions || []).find((x: any) => x.is_current)?.name || ''
      const curTerm = (data || []).find((x: any) => x.is_current)?.name || ''
      await dbProxy.from('school_settings').update({ current_session: curSess, current_term: curTerm }).eq('school_id', schoolId)
      setTerms((data || []) as Term[])
      setSuccessMsg(editingTermId ? 'Term updated' : 'Term created')
    } catch (e: any) {
      setError(e.message || 'Save failed')
    }
  }

  const [creatingMissing, setCreatingMissing] = useState(false)
  const createMissingTerms = async () => {
    if (!schoolId || sortedSessions.length === 0) return
    setCreatingMissing(true)
    setError('')
    setSuccessMsg('')
    try {
      const wanted = [
        { rank: 1, name: '1st Term' },
        { rank: 2, name: '2nd Term' },
        { rank: 3, name: '3rd Term' },
      ]
      let created = 0
      for (const sess of sortedSessions) {
        for (const w of wanted) {
          const exists = terms.some(t => t.session_id === sess.id && termRank(t.name) === w.rank)
          if (exists) continue
          const { error } = await dbProxy.from('terms').insert({
            school_id: schoolId,
            name: w.name,
            session_id: sess.id,
            is_current: false,
            term_start_date: null,
            term_end_date: null,
          })
          if (error) throw error
          created++
        }
      }
      const { data, error } = await dbProxy.from('terms').select('*').eq('school_id', schoolId)
      if (error) throw error
      setTerms((data || []) as Term[])
      setSuccessMsg(created > 0 ? created + ' missing term(s) created' : 'All sessions already have 1st, 2nd and 3rd Term')
    } catch (e: any) {
      setError(e.message || 'Failed to create missing terms')
    } finally {
      setCreatingMissing(false)
    }
  }

  const setActiveSession = async (sessionId: string) => {
    try {
      // First, set all sessions is_current=false
      await dbProxy.from('academic_sessions').update({ is_current: false }).eq('school_id', schoolId)
      // Then set the selected one is_current=true
      const { error } = await dbProxy.from('academic_sessions').update({ is_current: true }).eq('id', sessionId)
      if (error) throw error
      const { data } = await dbProxy.from('academic_sessions').select('*').eq('school_id', schoolId).order('created_at', { ascending: false })
      const nextSess = (data || []) as Session[]
      setSessions(nextSess)
      const chosenSess = nextSess.find(x => x.id === sessionId)?.name || ''
      if (chosenSess) await dbProxy.from('school_settings').update({ current_session: chosenSess }).eq('school_id', schoolId)
      setSuccessMsg('Session set as active')
      window.location.reload()
    } catch (e: any) {
      setError(e.message || 'Failed to set active session')
    }
  }

  const setActiveTerm = async (termId: string) => {
    try {
      const term = terms.find(t => t.id === termId)
      if (!term) return
      // Set all terms in the same session is_current=false
      await dbProxy.from('terms').update({ is_current: false }).eq('school_id', schoolId)
      // Set the selected term is_current=true
      const { error } = await dbProxy.from('terms').update({ is_current: true }).eq('id', termId)
      if (error) throw error
      const { data } = await dbProxy.from('terms').select('*').eq('school_id', schoolId).order('created_at', { ascending: false })
      const nextTerms = (data || []) as Term[]
      setTerms(nextTerms)
      const chosenTerm = nextTerms.find(t => t.id === termId)?.name || ''
      const activeSess = sessions.find(x => x.is_current)?.name || ''
      await dbProxy.from('school_settings').update({ current_term: chosenTerm, ...(activeSess ? { current_session: activeSess } : {}) }).eq('school_id', schoolId)
      setSuccessMsg('Term set as active')
      window.location.reload()
    } catch (e: any) {
      setError(e.message || 'Failed to set active term')
    }
  }

  if (loading) {
    return <div className="flex items-center justify-center min-h-[60vh] bg-gradient-to-br from-slate-50 via-white to-emerald-50/30"><div className="flex flex-col items-center gap-4"><div className="w-14 h-14 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin shadow-lg shadow-emerald-500/20" /><span className="text-sm font-semibold text-slate-700">Loading...</span></div></div>
  }

  return (
    <div className="px-3 sm:px-4 lg:px-6 py-4 sm:py-6 max-w-5xl mx-auto space-y-5 bg-gradient-to-br from-slate-50 via-white to-emerald-50/30 min-h-screen">
      <div>
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Academic
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight bg-gradient-to-r from-slate-900 via-slate-800 to-slate-700 bg-clip-text text-transparent">Academic Sessions & Terms</h1>
        </div>
        <p className="text-sm text-slate-500 mt-1">Manage academic years and terms. Set the active session/term used by scores, publish, and other pages.</p>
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

      <div className="flex gap-1 bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-1">
        <button onClick={() => setTab('sessions')} className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${tab === 'sessions' ? 'bg-[#059669] text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
          Sessions ({sessions.length})
        </button>
        <button onClick={() => setTab('terms')} className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${tab === 'terms' ? 'bg-[#059669] text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
          Terms ({terms.length})
        </button>
      </div>

      {tab === 'sessions' && (
        <div>
          <div className="flex justify-end mb-3">
            <button onClick={() => { setSessionForm({ name: '' }); setShowSessionModal(true) }} className="flex items-center gap-1.5 px-3 py-1.5 bg-[#059669] text-white rounded-lg text-xs font-medium hover:bg-[#059669] transition">
              <Plus className="w-3.5 h-3.5" /> New Session
            </button>
          </div>
          {sessions.length === 0 ? (
            <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-12 text-center">
              <div className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center mb-4"><Calendar className="w-8 h-8 text-blue-400" /></div>
              <p className="text-slate-400 text-sm">No sessions created yet.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {sortedSessions.map(s => (
                <div key={s.id} className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-4 flex items-center justify-between hover:shadow-sm transition">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${s.is_current ? 'bg-green-50' : 'bg-slate-100'}`}>
                      <Calendar className={`w-5 h-5 ${s.is_current ? 'text-green-600' : 'text-slate-400'}`} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-800">{s.name}</p>
                      <p className="text-xs text-slate-400">Created {new Date(s.created_at).toLocaleDateString()}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {s.is_current && (
                      <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded text-xs font-medium">
                        <CheckCircle className="w-3 h-3" /> Active
                      </span>
                    )}
                    {!s.is_current && (
                      <button onClick={() => setActiveSession(s.id)} className="px-3 py-1.5 bg-violet-50 text-violet-700 border border-violet-200 rounded-lg text-xs font-medium hover:bg-indigo-100 transition">
                        Set Active
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'terms' && (
        <div>
          <div className="flex justify-end gap-2 mb-3">
            <button onClick={createMissingTerms} disabled={creatingMissing} className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-700 text-white rounded-lg text-xs font-medium hover:bg-violet-800 transition disabled:opacity-60">
              {creatingMissing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Create Missing Terms
            </button>
            <button onClick={() => { setEditingTermId(''); setTermForm({ name: '', session_id: '', term_start_date: '', term_end_date: '' }); setShowTermModal(true) }} className="flex items-center gap-1.5 px-3 py-1.5 bg-[#059669] text-white rounded-lg text-xs font-medium hover:bg-[#059669] transition">
              <Plus className="w-3.5 h-3.5" /> New Term
            </button>
          </div>
          {terms.length === 0 ? (
            <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-12 text-center">
              <div className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center mb-4"><CalendarDays className="w-8 h-8 text-blue-400" /></div>
              <p className="text-slate-400 text-sm">No terms created yet.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {sortedTerms.map(t => {
                const session = sessions.find(s => s.id === t.session_id)
                return (
                  <div key={t.id} className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-4 flex items-center justify-between hover:shadow-sm transition">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${t.is_current ? 'bg-green-50' : 'bg-slate-100'}`}>
                        <CalendarDays className={`w-5 h-5 ${t.is_current ? 'text-green-600' : 'text-slate-400'}`} />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-slate-800">{t.name}</p>
                        <p className="text-xs text-slate-400">
                          {session?.name || '-'}
                          {t.term_start_date && ` · ${new Date(t.term_start_date).toLocaleDateString()}`}
                          {t.term_end_date && ` → ${new Date(t.term_end_date).toLocaleDateString()}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => { setEditingTermId(t.id); setTermForm({ name: t.name, session_id: t.session_id, term_start_date: t.term_start_date || '', term_end_date: t.term_end_date || '' }); setShowTermModal(true) }} className="px-3 py-1.5 bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium hover:bg-slate-100 transition">Edit Dates</button>
                      {t.is_current && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded text-xs font-medium">
                          <CheckCircle className="w-3 h-3" /> Active
                        </span>
                      )}
                      {!t.is_current && (
                        <button onClick={() => setActiveTerm(t.id)} className="px-3 py-1.5 bg-violet-50 text-violet-700 border border-violet-200 rounded-lg text-xs font-medium hover:bg-indigo-100 transition">
                          Set Active
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Session Modal */}
      {showSessionModal && (
        <div className="fixed inset-0 bg-gradient-to-r from-slate-900 to-slate-700/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setShowSessionModal(false)}>
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-800">New Session</h2>
              <button onClick={() => setShowSessionModal(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Session Name *</label>
                <input value={sessionForm.name} onChange={e => setSessionForm({ name: e.target.value })} placeholder="e.g., 2025/2026" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#059669] focus:ring-2 focus:ring-emerald-100 outline-none transition" />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 p-5 border-t border-slate-100">
              <button onClick={() => setShowSessionModal(false)} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 rounded-lg">Cancel</button>
              <button onClick={saveSession} className="flex items-center gap-2 px-4 py-2 bg-[#059669] text-white rounded-lg text-sm font-medium hover:bg-[#059669] transition">
                <Save className="w-4 h-4" /> Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Term Modal */}
      {showTermModal && (
        <div className="fixed inset-0 bg-gradient-to-r from-slate-900 to-slate-700/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setShowTermModal(false)}>
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-800">{editingTermId ? 'Edit Term' : 'New Term'}</h2>
              <button onClick={() => setShowTermModal(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Term Name *</label>
                <input value={termForm.name} onChange={e => setTermForm({ ...termForm, name: e.target.value })} placeholder="e.g., First Term" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#059669] focus:ring-2 focus:ring-emerald-100 outline-none transition" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Session *</label>
                <select value={termForm.session_id} onChange={e => setTermForm({ ...termForm, session_id: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#059669] focus:ring-2 focus:ring-emerald-100 outline-none transition">
                  <option value="">Select session</option>
                  {sortedSessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">Start Date</label>
                  <input type="date" value={termForm.term_start_date} onChange={e => setTermForm({ ...termForm, term_start_date: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#059669] focus:ring-2 focus:ring-emerald-100 outline-none transition" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">End Date</label>
                  <input type="date" value={termForm.term_end_date} onChange={e => setTermForm({ ...termForm, term_end_date: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#059669] focus:ring-2 focus:ring-emerald-100 outline-none transition" />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 p-5 border-t border-slate-100">
              <button onClick={() => setShowTermModal(false)} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 rounded-lg">Cancel</button>
              <button onClick={saveTerm} className="flex items-center gap-2 px-4 py-2 bg-[#059669] text-white rounded-lg text-sm font-medium hover:bg-[#059669] transition">
                <Save className="w-4 h-4" /> Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
