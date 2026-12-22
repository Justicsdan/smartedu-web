import { useState, useEffect, useMemo } from "react"
import { dbProxy } from '../../lib/dbProxy'
import { useAuth } from '../../contexts/AuthContext'
import {
  Loader2, AlertCircle, CheckCircle, Plus, Trash2, X, Save,
  BookOpen, ChevronRight, Search,
} from 'lucide-react'

interface PaceScore {
  id: string
  student_id: string
  subject_id: string
  pace_no: string
  pt_score: number | null
  grade?: string | null
}

interface StudentLite {
  id: string
  first_name: string
  middle_name: string | null
  last_name: string
  admission_no: string
}

function studentName(s: StudentLite): string {
  return [s.first_name, s.middle_name, s.last_name].filter(Boolean).join(' ').trim()
}

export default function PaceScoresPage() {
  const { user } = useAuth()
  const schoolId = user?.id || ''

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const [classes, setClasses] = useState<any[]>([])
  const [subjects, setSubjects] = useState<any[]>([])
  const [classId, setClassId] = useState('')
  const [sessions, setSessions] = useState<any[]>([])
  const [terms, setTerms] = useState<any[]>([])
  const [sessionId, setSessionId] = useState('')
  const [termId, setTermId] = useState('')
  const [students, setStudents] = useState<StudentLite[]>([])
  const [paceScores, setPaceScores] = useState<Record<string, PaceScore[]>>({})
  const [search, setSearch] = useState('')
  const [editingStudent, setEditingStudent] = useState<StudentLite | null>(null)

  useEffect(() => {
    if (!schoolId) return
    ;(async () => {
      setLoading(true)
      try {
        const [cRes, sRes] = await Promise.all([
          dbProxy.from('classes').select('id, name, section').eq('school_id', schoolId).order('name'),
          dbProxy.from('subjects').select('id, name, code').eq('school_id', schoolId).order('name'),
        ])
        setClasses(cRes.data || [])
        setSubjects(sRes.data || [])
      } catch (e: any) {
        setError(e.message || 'Failed to load')
      } finally {
        setLoading(false)
      }
    })()
  }, [schoolId])

  const loadStudents = async (cid: string) => {
    setLoading(true); setError('')
    try {
      const { data: sessList } = await dbProxy.from('academic_sessions').select('id, name, is_current').eq('school_id', schoolId).order('name', { ascending: false })
      const { data: termList } = await dbProxy.from('terms').select('id, name, is_current').eq('school_id', schoolId).order('name')
      const sArr = sessList || []
      const tArr = termList || []
      setSessions(sArr)
      setTerms(tArr)
      const curSession = sArr.find((x: any) => x.is_current) || sArr[0]
      const curTerm = tArr.find((x: any) => x.is_current) || tArr[0]
      if (curSession?.id) setSessionId(curSession.id)
      if (curTerm?.id) setTermId(curTerm.id)
      const sRow = Array.isArray(curSession) ? curSession[0] : curSession
      const tRow = Array.isArray(curTerm) ? curTerm[0] : curTerm
      const sid = sRow?.id || ''
      const tid = tRow?.id || ''

      const { data: studs, error: sErr } = await dbProxy
        .from('students')
        .select('id, first_name, middle_name, last_name, admission_no')
        .eq('class_id', cid)
        .eq('is_active', true)
        .order('first_name')
      if (sErr) throw sErr
      const list = (studs || []) as StudentLite[]
      setStudents(list)

      const scoreMap: Record<string, PaceScore[]> = {}
      for (const s of list) {
        const { data: scores } = await dbProxy
          .from('ace_pace_scores')
          .select('*')
          .eq('student_id', s.id)
          .eq('session_id', sid)
          .eq('term_id', tid)
        scoreMap[s.id] = (scores || []) as PaceScore[]
      }
      setPaceScores(scoreMap)
    } catch (e: any) {
      setError(e.message || 'Failed to load students')
    } finally {
      setLoading(false)
    }
  }

  const filteredStudents = useMemo(() => {
    if (!search.trim()) return students
    const q = search.toLowerCase()
    return students.filter(s => studentName(s).toLowerCase().includes(q) || (s.admission_no || '').toLowerCase().includes(q))
  }, [students, search])

  const paceCount = (sid: string) => paceScores[sid]?.length || 0
  const avgScore = (sid: string): number | null => {
    const scores = paceScores[sid] || []
    const valid = scores.filter(s => s.pt_score != null)
    if (valid.length === 0) return null
    return valid.reduce((sum, s) => sum + Number(s.pt_score), 0) / valid.length
  }
  const totalScore = (sid: string): number | null => {
    const scores = paceScores[sid] || []
    const valid = scores.filter(s => s.pt_score != null)
    if (valid.length === 0) return null
    return valid.reduce((sum, s) => sum + Number(s.pt_score), 0)
  }
  const fmtTotal = (n: number) => Number.isInteger(n) ? String(n) : n.toFixed(1)

  if (loading && classes.length === 0) {
    return <div className="flex items-center justify-center min-h-[60vh] bg-gradient-to-br from-slate-50 via-white to-violet-50/30"><div className="flex flex-col items-center gap-4"><div className="w-14 h-14 border-4 border-violet-500 border-t-transparent rounded-full animate-spin shadow-lg shadow-violet-500/20" /><span className="text-sm font-semibold text-slate-700">Loading...</span></div></div>
  }

  return (
    <div className="px-3 sm:px-4 lg:px-6 py-4 sm:py-6 max-w-5xl mx-auto space-y-5 bg-gradient-to-br from-slate-50 via-white to-violet-50/30 min-h-screen">
      <div>
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-100 text-violet-700 text-[10px] font-bold uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-violet-500 animate-pulse"></span>
              PACE Scores
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight bg-gradient-to-r from-slate-900 via-slate-800 to-slate-700 bg-clip-text text-transparent">PACE Scores</h1>
        </div>
        <p className="text-sm text-slate-500 mt-1">Enter numeric score or grade E, G, S, N per PACE. Use whichever is on the card.</p>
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

      <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-4 space-y-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1.5">Select Class</label>
          <select value={classId} onChange={e => { setClassId(e.target.value); if (e.target.value) loadStudents(e.target.value) }} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-2 focus:ring-violet-100 outline-none transition">
            <option value="">Select class</option>
            {classes.map(c => <option key={c.id} value={c.id}>{c.name}{c.section ? ` (${c.section})` : ''}</option>)}
          </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Session</label>
                <select value={sessionId} onChange={e => { const nextSid = e.target.value; setSessionId(nextSid); if (classId) loadStudents(classId, nextSid, termId) }} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-2 focus:ring-violet-100 outline-none transition">
                  {sessions.map((s: any) => <option key={s.id} value={s.id}>{s.name}{s.is_current ? " (Current)" : ""}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Term</label>
                <select value={termId} onChange={e => { const nextTid = e.target.value; setTermId(nextTid); if (classId) loadStudents(classId, sessionId, nextTid) }} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-2 focus:ring-violet-100 outline-none transition">
                  {terms.map((t: any) => <option key={t.id} value={t.id}>{t.name}{t.is_current ? " (Current)" : ""}</option>)}
                </select>
        </div>
        {classId && (
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search student..." className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-2 focus:ring-violet-100 outline-none transition" />
          </div>
        )}
      </div>

      {!classId ? (
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-12 text-center">
          <div className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center mb-4"><BookOpen className="w-8 h-8 text-blue-400" /></div>
          <p className="text-slate-400 text-sm">Select a class to begin</p>
        </div>
      ) : loading ? (
        <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 text-[#7C3AED] animate-spin" /></div>
      ) : filteredStudents.length === 0 ? (
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-12 text-center">
          <p className="text-slate-400 text-sm">No students in this class.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredStudents.map(s => {
            const pc = paceCount(s.id)
            const avg = avgScore(s.id)
            const total = totalScore(s.id)
            return (
              <div key={s.id} className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-4 flex items-center justify-between hover:shadow-sm transition cursor-pointer" onClick={() => setEditingStudent(s)}>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-violet-400 to-violet-600 flex items-center justify-center text-white text-sm font-semibold flex-shrink-0">
                    {studentName(s).charAt(0) || '?'}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-800">{studentName(s)}</p>
                    <p className="text-xs text-slate-400">{s.admission_no || '-'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-xs text-slate-500">{pc} PACE{pc !== 1 ? 's' : ''}</p>
                    {total !== null && (
                      <p className="text-xs font-medium text-slate-600">Total: {fmtTotal(total)} / {pc * 100}</p>
                    )}
                    {avg !== null && (
                      <p className={`text-sm font-semibold ${avg < 80 ? 'text-red-600' : 'text-green-600'}`}>Avg: {avg.toFixed(1)}</p>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </div>
            )
          })}
        </div>
      )}

      {editingStudent && (
        <PaceEntryModal
          sessionId={sessionId}
          termId={termId}
          student={editingStudent}
          subjects={subjects}
          existingScores={paceScores[editingStudent.id] || []}
          schoolId={schoolId}
          onClose={() => setEditingStudent(null)}
          onSaved={() => {
            setEditingStudent(null)
            if (classId) loadStudents(classId)
            setSuccessMsg('PACE scores saved')
          }}
        />
      )}
    </div>
  )
}

function PaceEntryModal({ student, subjects, existingScores, schoolId, sessionId, termId, onClose, onSaved }: {
student: StudentLite
subjects: any[]
existingScores: PaceScore[]
schoolId: string
  sessionId: string
  termId: string
onClose: () => void
onSaved: () => void
}) {
const [scores, setScores] = useState<any[]>(existingScores.map((s, i) => ({ ...s, _rid: s.id || `init-${i}-${Math.random().toString(36).slice(2,7)}` })))
const [saving, setSaving] = useState(false)
const [error, setError] = useState('')

const addRow = (prefillSubjectId = '') => { setScores(prev => [...prev, { _rid: `new-${Date.now()}-${Math.random().toString(36).slice(2,7)}`, id: '', student_id: student.id, subject_id: prefillSubjectId, pace_no: '', pt_score: '', grade: '', isNew: true }])
}

const updateRow = (index: number, field: string, value: any) => {
setScores(prev => {
  const updated = [...prev]
  updated[index] = { ...updated[index], [field]: value }
  return updated
})
}

const deleteRow = (index: number) => {
setScores(prev => prev.filter((_, i) => i !== index))
}

const subjectNameMap = useMemo(() => {
const m: Record<string, string> = {}
subjects.forEach((sub: any) => { m[sub.id] = sub.name })
return m
}, [subjects])

const groupedEntries = useMemo(() => {
const groups = new Map<string, { key: string; subjectId: string; label: string; items: { item: any; idx: number }[] }>()
scores.forEach((item, idx) => {
  const sid = item.subject_id || ''
  const key = sid || '__unassigned__'
  const label = sid ? (subjectNameMap[sid] || 'Selected Subject') : 'Unassigned Subject'
  if (!groups.has(key)) {
    groups.set(key, { key, subjectId: sid, label, items: [] })
  }
  groups.get(key)!.items.push({ item, idx })
})
return Array.from(groups.values()).map(g => {
  const valid = g.items.filter(({ item }) => item.pt_score !== '' && item.pt_score != null).map(({ item }) => Number(item.pt_score)).filter(n => !Number.isNaN(n))
  const total = valid.length > 0 ? valid.reduce((a, b) => a + b, 0) : null
  const avg = valid.length > 0 && total !== null ? total / valid.length : null
  return { ...g, avg, total, validCount: valid.length }
})
}, [scores, subjectNameMap])

const overall = useMemo(() => {
  const valid = scores.filter((x: any) => x.pt_score !== '' && x.pt_score != null).map((x: any) => Number(x.pt_score)).filter((n: number) => !Number.isNaN(n))
  const total = valid.reduce((a: number, b: number) => a + b, 0)
  return {
    count: scores.filter((x: any) => x.subject_id && x.pace_no).length,
    total,
    max: valid.length * 100,
    avg: valid.length > 0 ? total / valid.length : null,
  }
}, [scores])

const handleSave = async () => {
setSaving(true); setError('')
try {
  const { data: curSession } = await dbProxy.from('academic_sessions').select('id').eq('school_id', schoolId).eq('is_current', true).limit(1)
  const { data: curTerm } = await dbProxy.from('terms').select('id').eq('school_id', schoolId).eq('is_current', true).limit(1)
  const sRow = Array.isArray(curSession) ? curSession[0] : curSession
  const tRow = Array.isArray(curTerm) ? curTerm[0] : curTerm
  const sid = sRow?.id || ''
  const tid = tRow?.id || ''

  const existingIds = existingScores.map(s => s.id)
  if (existingIds.length > 0) {
    await dbProxy.from('ace_pace_scores').delete().in('id', existingIds)
  }

  const toInsert = scores.filter(s => s.subject_id && s.pace_no).map(s => ({
    school_id: schoolId,
    student_id: student.id,
    subject_id: s.subject_id,
    session_id: sid,
    term_id: tid,
    pace_no: s.pace_no,
    pt_score: s.grade ? null : (s.pt_score === '' || s.pt_score == null ? null : Number(s.pt_score)),
    grade: s.grade || null,
    recorded_by: null,
  }))

  if (toInsert.length > 0) {
    const { error: inErr } = await dbProxy.from('ace_pace_scores').insert(toInsert)
    if (inErr) throw inErr
  }

  onSaved()
} catch (e: any) {
  setError(e.message || 'Save failed')
} finally {
  setSaving(false)
}
}

return (
<div className="fixed inset-0 bg-gradient-to-r from-slate-900 to-slate-700/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={onClose}>
  <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
    <div className="flex items-center justify-between p-5 border-b border-slate-100 sticky top-0 bg-white z-10">
      <h2 className="text-lg font-bold text-slate-800">PACE Scores — {studentName(student)}</h2>
      <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
    </div>
    <div className="p-5 space-y-3">
      {error && <div className="p-2 bg-red-50 text-red-700 text-sm rounded">{error}</div>}

      {overall.count > 0 && (
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-violet-50 border border-violet-100 p-3 text-center">
            <p className="text- font-medium text-violet-600 uppercase tracking-wide">Total PACEs</p>
            <p className="text-xl font-bold text-violet-800">{overall.count}</p>
          </div>
          <div className="rounded-xl bg-blue-50 border border-blue-100 p-3 text-center">
            <p className="text- font-medium text-blue-600 uppercase tracking-wide">Total Score</p>
            <p className="text-xl font-bold text-blue-800">{Number.isInteger(overall.total) ? overall.total : overall.total.toFixed(1)} <span className="text-sm font-medium text-blue-500">/ {overall.max}</span></p>
          </div>
          <div className={`rounded-xl border p-3 text-center ${overall.avg !== null && overall.avg < 80 ? 'bg-red-50 border-red-100' : 'bg-emerald-50 border-emerald-100'}`}>
            <p className={`text- font-medium uppercase tracking-wide ${overall.avg !== null && overall.avg < 80 ? 'text-red-600' : 'text-emerald-600'}`}>Overall Avg</p>
            <p className={`text-xl font-bold ${overall.avg !== null && overall.avg < 80 ? 'text-red-700' : 'text-emerald-700'}`}>{overall.avg !== null ? overall.avg.toFixed(1) : '-'}</p>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-700">{scores.length} PACE entries</p>
        <button onClick={() => addRow('')} className="flex items-center gap-1.5 px-3 py-1.5 bg-[#7C3AED] text-white rounded-lg text-xs font-medium hover:bg-[#7C3AED] transition">
          <Plus className="w-3.5 h-3.5" /> Add PACE
        </button>
      </div>

      {scores.length === 0 ? (
        <p className="text-center text-slate-400 text-sm py-8">No PACE scores yet. Click "Add PACE" to begin.</p>
      ) : (
        <div className="space-y-4">
          {groupedEntries.map(group => (
            <div key={group.key} className="border border-slate-200/80 rounded-xl p-3 bg-slate-50/60 space-y-2">
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-slate-800">{group.label}</span>
                </div>
                {group.subjectId && (
                  <button type="button" onClick={() => addRow(group.subjectId)} className="text-xs font-medium text-violet-700 hover:text-violet-900">
                    + Add {group.label}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs text-slate-600">
                <span>PACEs: <strong className="text-violet-700">{group.items.length}</strong></span>
                {group.total !== null && (
                  <span>Total Score: <strong className="text-blue-700">{Number.isInteger(group.total) ? group.total : group.total.toFixed(1)} / {group.validCount * 100}</strong></span>
                )}
                {group.avg !== null && (
                  <span>Average: <strong className={group.avg < 80 ? 'text-red-600' : 'text-emerald-600'}>{group.avg.toFixed(1)}</strong></span>
                )}
              </div>
              <div className="space-y-2">
                {group.items.map(({ item: s, idx: i }) => (
                  <div key={s._rid || i} className="flex items-center gap-2 p-2.5 bg-white rounded-lg border border-slate-100">
                    <div className="flex-1">
                      <label className="block text-[10px] text-slate-500 mb-0.5">Subject</label>
                      <select value={s.subject_id} onChange={e => updateRow(i, 'subject_id', e.target.value)} className="w-full px-2 py-1 border border-slate-200 rounded text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-1 focus:ring-violet-100 outline-none transition">
                        <option value="">Select subject</option>
                        {subjects.map(sub => <option key={sub.id} value={sub.id}>{sub.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">PACE No</label>
                      <input value={s.pace_no} onChange={e => updateRow(i, 'pace_no', e.target.value)} placeholder="e.g., 1041" className="w-20 px-2 py-1 border border-slate-200 rounded text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-1 focus:ring-violet-100 outline-none transition" />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Score</label>
                      <input type="number" value={s.pt_score ?? ''} placeholder="85" onChange={e => { updateRow(i, 'pt_score', e.target.value); if (e.target.value) updateRow(i, 'grade', '') }} className="w-16 px-2 py-1 border border-slate-200 rounded text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-1 focus:ring-violet-100 outline-none transition" />
                    </div>
                    <div>
                      <label className="block text- text-slate-500 mb-0.5">Or Grade</label>
                      <select value={s.grade || ''} onChange={e => { updateRow(i, 'grade', e.target.value); if (e.target.value) updateRow(i, 'pt_score', '') }} className="w-16 px-2 py-1 border border-slate-200 rounded text-sm font-bold text-slate-900 bg-white">
                        <option value="">-</option><option value="E">E</option><option value="G">G</option><option value="S">S</option><option value="N">N</option>
                      </select>
                    </div>
                    <button onClick={() => deleteRow(i)} className="text-red-400 hover:text-red-600 mt-4"><Trash2 className="w-4 h-4" /></button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
    <div className="flex items-center justify-end gap-2 p-5 border-t border-slate-100 sticky bottom-0 bg-white">
      <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 rounded-lg">Cancel</button>
      <button onClick={handleSave} disabled={saving} className="flex items-center gap-2 px-4 py-2 bg-[#7C3AED] text-white rounded-lg text-sm font-medium hover:bg-[#7C3AED] transition disabled:opacity-50">
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
        {saving ? 'Saving...' : 'Save'}
      </button>
    </div>
  </div>
</div>
)
}
