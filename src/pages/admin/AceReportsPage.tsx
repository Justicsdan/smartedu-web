import { useState, useEffect, useMemo } from "react"
import { dbProxy } from "../../lib/dbProxy"
import { useAuth } from '../../contexts/AuthContext'
import {
  Loader2, AlertCircle, CheckCircle, Save, X, ChevronRight,
  BookOpen, Eye, EyeOff, Send, Calculator,
} from 'lucide-react'

interface AceReport {
  id: string
  student_id: string
  class_id: string
  session_id: string
  term_id: string
  day_in_term: number
  days_absent: number
  supervisor_comment: string
  principal_comment: string
  reading_progress: string
  reading_wpm: number
  reading_composite: number
  reading_comprehension: number
  hacs_score: number
  nce_score: number
  total_score: number
  paces_completed: number
  paces_avg: number
  paces_total: number
  is_published: boolean
  published_at: string | null
  habits_traits?: Record<string, string>
  alphabet_progress?: Record<string, string>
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

const HABIT_GROUPS: { title: string; items: [string, string][] }[] = [
  { title: 'Work Habits', items: [
    ['attentive_to_directions', 'Attentive to directions'],
    ['works_well_independently', 'Works well independently'],
    ['does_not_disturb_others', 'Does not disturb others'],
    ['does_work_neatly', 'Does work neatly'],
    ['responsible_for_materials', 'Responsible for materials'],
    ['completes_work_required', 'Completes work required'],
  ]},
  { title: 'Social Traits', items: [
    ['considerate_of_others', 'Considerate of others'],
    ['is_cooperative', 'Is cooperative'],
    ['exhibits_self_control', 'Exhibits self control'],
    ['respectful_of_authority', 'Respectful of authority'],
    ['responds_well_to_corrections', 'Responds well to corrections'],
    ['promotes_school_spirit', 'Promotes school spirit'],
  ]},
  { title: 'Personal Traits', items: [
    ['ability_to_establish_own_goals', 'Ability to establish own goals'],
    ['successfully_reaches_goals', 'Successfully reaches goals'],
    ['displays_flexibility', 'Displays flexibility'],
    ['shows_creativity', 'Shows creativity'],
    ['general_overall_progress', 'General overall progress'],
  ]},
]

const RR_LESSONS: [string, string][] = [
  ['antelope', 'Antelope'], ['mule', 'Mule'], ['sunfish', 'Sunfish'],
  ['fox', 'Fox'], ['rabbit', 'Rabbit'], ['elephant', 'Elephant'],
  ['buffalo', 'Buffalo'], ['nightingale', 'Nightingale'], ['goldfish', 'Goldfish'],
  ['tiger', 'Tiger'], ['peacock', 'Peacock'], ['inchworm', 'Inchworm'],
  ['duck', 'Duck'], ['hippopotamus', 'Hippopotamus'], ['ostrich', 'Ostrich'],
  ['lizard', 'Lizard'], ['kangaroo', 'Kangaroo'], ['cockatoo', 'Cockatoo'],
  ['jaguar', 'Jaguar'], ['walrus', 'Walrus'], ['umbrella_bird', 'Umbrella Bird'],
  ['vole', 'Vole'], ['quail', 'Quail'], ['ox', 'Ox'],
  ['yak', 'Yak'], ['zebra', 'Zebra'], ['ape', 'Ape'],
  ['emu', 'Emu'], ['gerbil', 'Gerbil'], ['ibex', 'Ibex'],
  ['okapi', 'Okapi'], ['civet', 'Civet'], ['unicorn', 'Unicorn'],
  ['butterfly', 'Butterfly'], ['armadillo', 'Armadillo'], ['review', 'Review'],
]
const RR_SKILLS: [string, string][] = [
  ['sound_recognition', 'Sound Recognition'],
  ['auditory_comprehension', 'Auditory Comprehension'],
  ['oral_work', 'Oral Work'],
  ['physical_development', 'Physical Development'],
]

const ACE_ROW_COLORS = ['#cfe8f7', '#fff3a6', '#f8bbd0']
const aceRowColor = (i: number, isRR = false) => ACE_ROW_COLORS[isRR ? i % 3 : Math.floor(i / 3) % 3]
const GRADE1_LESSONS: [string, string][] = [
  ['ape', 'Ape'],
  ['antelope', 'Antelope'],
  ['armadillo', 'Armadillo'],
  ['mule', 'Mule'],
  ['sunfish', 'Sunfish'],
  ['fox', 'Fox'],
  ['robin', 'Robin'],
  ['emu', 'Emu'],
  ['elephant', 'Elephant'],
  ['buffalo', 'Buffalo'],
  ['nightingale', 'Nightingale'],
  ['gerbil', 'Gerbil'],
  ['panther', 'Panther'],
  ['tiger', 'Tiger'],
  ['peacock', 'Peacock'],
  ['ibex', 'Ibex'],
  ['inchworm', 'Inchworm'],
  ['duck', 'Duck'],
  ['hippopotamus', 'Hippopotamus'],
  ['okapi', 'Okapi'],
  ['ostrich', 'Ostrich'],
  ['lizard', 'Lizard'],
  ['kangaroo', 'Kangaroo'],
  ['cockatoo', 'Cockatoo'],
  ['giraffe', 'Giraffe'],
  ['jaguar', 'Jaguar'],
  ['walrus', 'Walrus'],
  ['unicorn', 'Unicorn'],
  ['umbrella_bird', 'Umbrella Bird'],
  ['vole', 'Vole'],
  ['quail', 'Quail'],
  ['ox', 'Ox'],
  ['butterfly', 'Butterfly'],
  ['yak', 'Yak'],
  ['zebra', 'Zebra'],
]
const GRADE1_SKILLS: [string, string][] = [
  ['letter_recognition', 'Letter Recognition'],
  ['sounding_of_letter', 'Sounding of Letter'],
  ['letter_formation', 'Letter Formation'],
  ['blending_of_sounds', 'Blending of Sounds'],
  ['physical_development', 'Physical Development'],
  ['bible_memorization', 'Bible Memorization'],
]

export default function AceReportsPage() {
  const { user } = useAuth()
  const schoolId = user?.id || ''

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const [classes, setClasses] = useState<any[]>([])
  const [classId, setClassId] = useState('')
  const [students, setStudents] = useState<StudentLite[]>([])
  const [reports, setReports] = useState<Record<string, AceReport | null>>({})
  const [paceCounts, setPaceCounts] = useState<Record<string, number>>({})
  const [paceAvgs, setPaceAvgs] = useState<Record<string, number | null>>({})
  const [paceTotals, setPaceTotals] = useState<Record<string, number>>({})
  const [paceHacs, setPaceHacs] = useState<Record<string, number | null>>({})
  const [editingStudent, setEditingStudent] = useState<StudentLite | null>(null)
  const [sessions, setSessions] = useState<any[]>([])
  const [terms, setTerms] = useState<any[]>([])
  const [sessionId, setSessionId] = useState('')
  const [termId, setTermId] = useState('')

  useEffect(() => {
    if (!schoolId) return
    ;(async () => {
      setLoading(true)
      try {
        const [cRes, ssRes, tRes] = await Promise.all([
          dbProxy.from('classes').select('id, name, section').eq('school_id', schoolId).order('name'),
          dbProxy.from('academic_sessions').select('id, name, is_current').eq('school_id', schoolId).order('name', { ascending: false }),
          dbProxy.from('terms').select('id, name, is_current').eq('school_id', schoolId).order('name'),
        ])
        setClasses(cRes.data || [])
        const sArr = Array.isArray(ssRes.data) ? ssRes.data : []
        const tArr = Array.isArray(tRes.data) ? tRes.data : []
        setSessions(sArr)
        setTerms(tArr)
        const sRow = sArr.find((x: any) => x.is_current) || sArr[0]
        const tRow = tArr.find((x: any) => x.is_current) || tArr[0]
        setSessionId(sRow?.id || '')
        setTermId(tRow?.id || '')
      } catch (e: any) {
        setError(e.message || 'Failed to load')
      } finally {
        setLoading(false)
      }
    })()
  }, [schoolId])

  const loadData = async (cid: string, overrideSessionId?: string, overrideTermId?: string) => {
    const activeSid = overrideSessionId ?? sessionId
    const activeTid = overrideTermId ?? termId
    setLoading(true); setError('')
    try {
      const { data: studs } = await dbProxy
        .from('students')
        .select('id, first_name, middle_name, last_name, admission_no')
        .eq('class_id', cid)
        .eq('is_active', true)
        .order('first_name')
      const list = (studs || []) as StudentLite[]
      setStudents(list)

      const repMap: Record<string, AceReport | null> = {}
      const paceMap: Record<string, number> = {}
      const avgMap: Record<string, number | null> = {}
      const totalMap: Record<string, number> = {}
      const hacsMap: Record<string, number | null> = {}
      for (const s of list) {
        const { data: repData } = await dbProxy
          .from('ace_term_reports')
          .select('*')
          .eq('student_id', s.id)
          .eq('session_id', activeSid)
          .eq('term_id', activeTid)
          .order('created_at', { ascending: false })
          .limit(1)
        const rep = Array.isArray(repData) ? repData[0] : repData
        repMap[s.id] = rep as AceReport || null

        const { data: paces } = await dbProxy
          .from('ace_pace_scores')
          .select('id, pt_score, grade, subject_id')
          .eq('student_id', s.id)
          .eq('session_id', activeSid)
          .eq('term_id', activeTid)
        const pList = paces || []
        paceMap[s.id] = pList.length
        const validScores = pList.filter((x: any) => x.pt_score != null).map((x: any) => Number(x.pt_score)).filter((n: number) => !Number.isNaN(n))
        avgMap[s.id] = validScores.length > 0 ? validScores.reduce((a: number, b: number) => a + b, 0) / validScores.length : null
        totalMap[s.id] = validScores.reduce((a: number, b: number) => a + b, 0)
        const bySubject: Record<string, number[]> = {}
        pList.forEach((x: any) => {
          if (x.pt_score == null) return
          const n = Number(x.pt_score)
          if (!Number.isNaN(n)) { (bySubject[x.subject_id] = bySubject[x.subject_id] || []).push(n) }
        })
        const subjectAvgs = Object.values(bySubject).map(vals => vals.reduce((a, b) => a + b, 0) / vals.length)
        hacsMap[s.id] = subjectAvgs.length ? subjectAvgs.reduce((a, b) => a + b, 0) / subjectAvgs.length : null
      }
      setReports(repMap)
      setPaceCounts(paceMap)
      setPaceAvgs(avgMap)
      setPaceTotals(totalMap)
      setPaceHacs(hacsMap)
    } catch (e: any) {
      setError(e.message || 'Failed to load')
    } finally {
      setLoading(false)
    }
  }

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
              ACE Progress Reports
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight bg-gradient-to-r from-slate-900 via-slate-800 to-slate-700 bg-clip-text text-transparent">ACE Progress Reports</h1>
        </div>
        <p className="text-sm text-slate-500 mt-1">Generate and publish ACE progress reports with PACE summaries</p>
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

      <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-4">
        <label className="block text-xs font-medium text-slate-600 mb-1.5">Select Class</label>
        <select value={classId} onChange={e => { setClassId(e.target.value); if (e.target.value) loadData(e.target.value) }} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-2 focus:ring-violet-100 outline-none transition">
          <option value="">Select class</option>
          {classes.map(c => <option key={c.id} value={c.id}>{c.name}{c.section ? ` (${c.section})` : ''}</option>)}
        </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Session</label>
                <select value={sessionId} onChange={e => { const nextSid = e.target.value; setSessionId(nextSid); if (classId) loadData(classId, nextSid, termId) }} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-2 focus:ring-violet-100 outline-none transition">
                  {sessions.map((s: any) => <option key={s.id} value={s.id}>{s.name}{s.is_current ? " (Current)" : ""}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Term</label>
                <select value={termId} onChange={e => { const nextTid = e.target.value; setTermId(nextTid); if (classId) loadData(classId, sessionId, nextTid) }} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-2 focus:ring-violet-100 outline-none transition">
                  {terms.map((t: any) => <option key={t.id} value={t.id}>{t.name}{t.is_current ? " (Current)" : ""}</option>)}
                </select>
      </div>

      {!classId ? (
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-12 text-center">
          <div className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center mb-4"><BookOpen className="w-8 h-8 text-blue-400" /></div>
          <p className="text-slate-400 text-sm">Select a class to begin</p>
        </div>
      ) : loading ? (
        <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 text-[#7C3AED] animate-spin" /></div>
      ) : students.length === 0 ? (
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-12 text-center">
          <p className="text-slate-400 text-sm">No students in this class.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {students.map(s => {
            const rep = reports[s.id]
            const pc = paceCounts[s.id] || 0
            return (
              <div key={s.id} className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg shadow-slate-200/40 border border-slate-200/60 p-4 flex items-center justify-between hover:shadow-sm transition cursor-pointer" onClick={() => setEditingStudent(s)}>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-violet-400 to-violet-600 flex items-center justify-center text-white text-sm font-semibold flex-shrink-0">
                    {studentName(s).charAt(0) || '?'}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-800">{studentName(s)}</p>
                    <p className="text-xs text-slate-400">{pc} PACE{pc !== 1 ? 's' : ''} recorded</p>
                    {rep?.is_published ? (
                      <p className="text-xs font-medium text-emerald-600">Published{rep.published_at ? ' on ' + new Date(rep.published_at).toLocaleString() : ''}</p>
                    ) : rep ? (
                      <p className="text-xs font-medium text-amber-600">Draft, not published</p>
                    ) : (
                      <p className="text-xs text-slate-400">No report yet</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap justify-end">
                  {rep?.hacs_score != null && (
                    <span className="px-2 py-1 bg-orange-100 text-orange-700 rounded text-xs font-medium">HACS: {Number(rep.hacs_score).toFixed(1)}</span>
                  )}
                  {rep?.is_published ? (
                    <span className="px-2 py-1 bg-green-100 text-green-700 rounded text-xs font-semibold">Published</span>
                  ) : (
                    <span className="px-2 py-1 bg-amber-100 text-amber-700 rounded text-xs font-medium">Draft</span>
                  )}
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </div>
            )
          })}
        </div>
      )}

      {editingStudent && (
        <AceReportModal
          student={editingStudent}
          existingReport={reports[editingStudent.id]}
          paceCount={paceCounts[editingStudent.id] || 0}
          paceAvg={paceAvgs[editingStudent.id] ?? null}
          paceTotal={paceTotals[editingStudent.id] || 0}
          paceHacs={paceHacs[editingStudent.id] ?? null}
          classAvgs={Object.values(paceAvgs).filter((v): v is number => v !== null)}
          className={(() => { const c = classes.find(c => c.id === classId); return c ? c.name + (c.section ? ' ' + c.section : '') : '' })()}
          schoolId={schoolId}
          classId={classId}
          sessionId={sessionId}
          termId={termId}
          onClose={() => setEditingStudent(null)}
          onSaved={() => {
            if (classId) loadData(classId)
          }}
        />
      )}
    </div>
  )
}

function AceReportModal({ student, existingReport, paceCount, paceAvg, paceTotal, paceHacs, classAvgs, className, schoolId, classId, sessionId, termId, onClose, onSaved }: {
  student: StudentLite
  existingReport: AceReport | null
  paceCount: number
  paceAvg: number | null
  paceTotal: number
  paceHacs: number | null
  classAvgs: number[]
  className: string
  schoolId: string
  classId: string
  sessionId: string
  termId: string
  onClose: () => void
  onSaved: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [isPublished, setIsPublished] = useState(!!existingReport?.is_published)
  const [publishedAt, setPublishedAt] = useState<string | null>(existingReport?.published_at || null)

  const [form, setForm] = useState({
    day_in_term: existingReport?.day_in_term || 0,
    days_absent: existingReport?.days_absent || 0,
    supervisor_comment: existingReport?.supervisor_comment || '',
    principal_comment: existingReport?.principal_comment || '',
    reading_progress: existingReport?.reading_progress || '',
    reading_wpm: existingReport?.reading_wpm || 0,
    reading_composite: existingReport?.reading_composite || 0,
    reading_comprehension: existingReport?.reading_comprehension || 0,
  })

  const [habits, setHabits] = useState<Record<string, string>>(existingReport?.habits_traits || {})
  const [alpha, setAlpha] = useState<Record<string, string>>(existingReport?.alphabet_progress || {})
  const isRR = className.toUpperCase().replace(/\s+/g, '').includes('RR')
  const isGrade1 = className.includes('Grade 1')
  const activeLessons = isRR ? RR_LESSONS : GRADE1_LESSONS
  const activeSkills = isRR ? RR_SKILLS : GRADE1_SKILLS

  const updateField = (field: string, value: any) => {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  const handleSave = async (publishOverride?: boolean): Promise<boolean> => {
    setSaving(true); setError('')
    try {
      const payload = {
        school_id: schoolId,
        student_id: student.id,
        class_id: classId,
        session_id: sessionId,
        term_id: termId,
        day_in_term: Number(form.day_in_term) || 0,
        days_absent: Number(form.days_absent) || 0,
        supervisor_comment: form.supervisor_comment,
        principal_comment: form.principal_comment,
        reading_progress: form.reading_progress,
        reading_wpm: Number(form.reading_wpm) || 0,
        reading_composite: Number(form.reading_composite) || 0,
        reading_comprehension: Number(form.reading_comprehension) || 0,
        paces_completed: paceCount,
        paces_total: paceCount,
        paces_avg: paceAvg !== null ? Number(paceAvg.toFixed(2)) : null,
        total_score: paceTotal || 0,
        hacs_score: paceHacs !== null ? Number(paceHacs.toFixed(1)) : null,
        nce_score: (() => {
          if (paceAvg === null || classAvgs.length < 2) return null
          const mean = classAvgs.reduce((a, b) => a + b, 0) / classAvgs.length
          const sd = Math.sqrt(classAvgs.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / classAvgs.length)
          if (!sd) return 50
          const nce = 50 + 21.04 * ((paceAvg - mean) / sd)
          return Number(Math.min(99, Math.max(1, nce)).toFixed(1))
        })(),
        is_published: publishOverride ?? isPublished,
        habits_traits: habits,
        alphabet_progress: alpha,
      }

      if (existingReport?.id) {
        const { error } = await dbProxy.from('ace_term_reports').update(payload).eq('id', existingReport.id)
        if (error) throw error
      } else {
        const { data: existingRows } = await dbProxy
          .from('ace_term_reports')
          .select('id')
          .eq('student_id', student.id)
          .eq('session_id', sessionId)
          .eq('term_id', termId)
          .order('created_at', { ascending: false })
          .limit(1)
        const existingRow = Array.isArray(existingRows) ? existingRows[0] : existingRows
        if (existingRow?.id) {
          const { error } = await dbProxy.from('ace_term_reports').update(payload).eq('id', existingRow.id)
          if (error) throw error
        } else {
          const { error } = await dbProxy.from('ace_term_reports').insert(payload)
          if (error) throw error
        }
      }
      if (publishOverride) setIsPublished(true)
      setSuccessMsg((publishOverride ?? isPublished) ? 'Saved. Report is Published.' : 'Saved as Draft. Not published yet.')
      onSaved()
      return true
    } catch (e: any) {
      setError(e.message || 'Save failed')
      return false
    } finally {
      setSaving(false)
    }
  }

  const handlePublish = async () => {
    setPublishing(true); setError('')
    try {
      const saved = await handleSave(true)
      if (!saved) return
      const nowIso = new Date().toISOString()
      let q = dbProxy
        .from('ace_term_reports')
        .update({ is_published: true, published_at: nowIso })
      q = existingReport?.id
        ? q.eq('id', existingReport.id)
        : q.eq('student_id', student.id).eq('session_id', sessionId).eq('term_id', termId)
      const { data, error } = await q.select('id, is_published, published_at')
      if (error) throw error
      const row = Array.isArray(data) ? data[0] : data
      if (!row?.is_published) throw new Error('Publish did not update any report. Save first, then Publish again.')
      setIsPublished(true)
      setPublishedAt(row.published_at || nowIso)
      setSuccessMsg('Published successfully. Student can now see this report.')
      onSaved()
    } catch (e: any) {
      setError(e.message || 'Publish failed')
    } finally {
      setPublishing(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-gradient-to-r from-slate-900 to-slate-700/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-slate-100 sticky top-0 bg-white z-10">
          <h2 className="text-lg font-bold text-slate-800">ACE Report — {studentName(student)}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-4">
          {error && <div className="p-2 bg-red-50 text-red-700 text-sm rounded">{error}</div>}
          {successMsg && <div className="p-2 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded font-medium">{successMsg}</div>}
          <div className={`flex items-center justify-between p-3 rounded-lg border ${isPublished ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'}`}>
            <span className={`text-sm font-bold ${isPublished ? 'text-emerald-700' : 'text-amber-700'}`}>{isPublished ? 'Status: Published' : 'Status: Draft, not published'}</span>
            {isPublished && publishedAt && <span className="text-xs text-emerald-600">{new Date(publishedAt).toLocaleString()}</span>}
          </div>

          <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-sm text-blue-700">PACEs recorded: <span className="font-semibold">{paceCount}</span></p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Day in Term</label>
              <input type="number" value={form.day_in_term} onChange={e => updateField('day_in_term', e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-2 focus:ring-violet-100 outline-none transition" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Days Absent</label>
              <input type="number" value={form.days_absent} onChange={e => updateField('days_absent', e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-2 focus:ring-violet-100 outline-none transition" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Reading WPM</label>
              <input type="number" value={form.reading_wpm} onChange={e => updateField('reading_wpm', e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-2 focus:ring-violet-100 outline-none transition" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Reading Composite</label>
              <input type="number" value={form.reading_composite} onChange={e => updateField('reading_composite', e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-2 focus:ring-violet-100 outline-none transition" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Reading Comp.</label>
              <input type="number" value={form.reading_comprehension} onChange={e => updateField('reading_comprehension', e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-2 focus:ring-violet-100 outline-none transition" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Reading Progress</label>
            <textarea value={form.reading_progress} onChange={e => updateField('reading_progress', e.target.value)} rows={2} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-2 focus:ring-violet-100 outline-none transition resize-none" />
          </div>

          {(isRR || isGrade1) && (
          <div className="border border-slate-200 rounded-xl p-3 space-y-3 bg-blue-50/50">
            <div>
              <p className="text-sm font-bold text-slate-800">{isRR ? 'Reading Progress' : 'Alphabet Progress'}</p>
              <p className="text-xs text-slate-500">E Excellent, G Good, S Satisfactory, N Needs Improvement</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr>
                    <th className="text-left p-1.5 text-slate-600">Lesson</th>
                    {activeSkills.map(([k, label]) => <th key={k} className="p-1.5 text-slate-600 font-medium">{label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {activeLessons.map(([lessonKey, lessonLabel], lessonIndex) => (
                    <tr key={lessonKey} className="border-t border-slate-100" style={{ backgroundColor: aceRowColor(lessonIndex, isRR) }}>
                      <td className="p-1.5 font-medium text-slate-700">{lessonLabel}</td>
                      {activeSkills.map(([skillKey]) => {
                        const field = lessonKey + '__' + skillKey
                        return (
                          <td key={skillKey} className="p-1 text-center">
                            <select value={alpha[field] || Object.entries(alpha).find(([k]) => k.endsWith('__' + skillKey) && ('_' + k.split('__')[0] + '_').includes('_' + lessonKey + '_'))?.[1] || ''} onChange={e => setAlpha(prev => ({ ...prev, [field]: e.target.value }))}
                              className="w-12 px-1 py-1 border border-slate-200 rounded text-xs font-bold text-slate-800 bg-white">
                              <option value="">-</option>
                              <option value="E">E</option>
                              <option value="G">G</option>
                              <option value="S">S</option>
                              <option value="N">N</option>
                            </select>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {['1st', '2nd', '3rd'].map((label, i) => {
                const field = 'civics_' + (i + 1)
                return (
                  <div key={field}>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Civics {label}</label>
                    <select value={alpha[field] || ''} onChange={e => setAlpha(prev => ({ ...prev, [field]: e.target.value }))}
                      className="w-full px-2 py-2 border border-slate-200 rounded-lg text-sm bg-white text-slate-900">
                      <option value="">Select</option>
                      <option value="E">E Excellent</option>
                      <option value="G">G Good</option>
                      <option value="S">S Satisfactory</option>
                      <option value="N">N Needs Improvement</option>
                    </select>
                  </div>
                )
              })}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Post Test Date</label>
                <input type="date" value={alpha.post_test_date || ''} onChange={e => setAlpha(prev => ({ ...prev, post_test_date: e.target.value }))}
                  className="w-full px-2 py-2 border border-slate-200 rounded-lg text-sm bg-white text-slate-900" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Post Test Score %</label>
                <input type="number" value={alpha.post_test_score || ''} onChange={e => setAlpha(prev => ({ ...prev, post_test_score: e.target.value }))}
                  className="w-full px-2 py-2 border border-slate-200 rounded-lg text-sm bg-white text-slate-900" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Post Test Comments</label>
              <textarea value={alpha.post_test_comments || ''} onChange={e => setAlpha(prev => ({ ...prev, post_test_comments: e.target.value }))} rows={2}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white text-slate-900 resize-none" />
            </div>
          </div>
          )}

          <div className="border border-slate-200 rounded-xl p-3 space-y-4 bg-slate-50/60">
            <div>
              <p className="text-sm font-bold text-slate-800">Desirable Habits and Traits</p>
              <p className="text-xs text-slate-500">E Excellent, G Good, S Satisfactory, N Needs Improvement</p>
            </div>
            {HABIT_GROUPS.map(group => (
              <div key={group.title} className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wide text-violet-700">{group.title}</p>
                {group.items.map(([key, label]) => (
                  <div key={key} className="flex items-center justify-between gap-2 bg-white rounded-lg border border-slate-100 px-2.5 py-1.5">
                    <span className="text-xs text-slate-700">{label}</span>
                    <div className="flex gap-1 shrink-0">
                      {['E', 'G', 'S', 'N'].map(v => (
                        <button key={v} type="button" onClick={() => setHabits(prev => ({ ...prev, [key]: prev[key] === v ? '' : v }))}
                          className={`w-7 h-7 rounded-md text-xs font-bold border transition ${habits[key] === v ? 'bg-violet-600 text-white border-violet-600' : 'bg-white text-slate-500 border-slate-200 hover:border-violet-400'}`}>
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Supervisor Comment</label>
            <textarea value={form.supervisor_comment} onChange={e => updateField('supervisor_comment', e.target.value)} rows={2} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-2 focus:ring-violet-100 outline-none transition resize-none" />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Principal Comment</label>
            <textarea value={form.principal_comment} onChange={e => updateField('principal_comment', e.target.value)} rows={2} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-900 focus:border-[#7C3AED] focus:ring-2 focus:ring-violet-100 outline-none transition resize-none" />
          </div>

          {existingReport?.hacs_score != null && (
            <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 rounded-lg">
              <div><p className="text-xs text-slate-500">HACS Score</p><p className="text-sm font-semibold text-slate-800">{Number(existingReport.hacs_score).toFixed(1)}</p></div>
              <div><p className="text-xs text-slate-500">NCE Score</p><p className="text-sm font-semibold text-slate-800">{existingReport.nce_score ? Number(existingReport.nce_score).toFixed(1) : '-'}</p></div>
              <div><p className="text-xs text-slate-500">Total</p><p className="text-sm font-semibold text-slate-800">{existingReport.total_score ? Number(existingReport.total_score).toFixed(1) : '-'}</p></div>
            </div>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 p-5 border-t border-slate-100 sticky bottom-0 bg-white">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 rounded-lg">Cancel</button>
          <button onClick={handleSave} disabled={saving} className="flex items-center gap-2 px-4 py-2 bg-[#7C3AED] text-white rounded-lg text-sm font-medium hover:bg-[#7C3AED] transition disabled:opacity-50">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Saving...' : 'Save'}
          </button>
          <button onClick={handlePublish} disabled={publishing} className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 transition disabled:opacity-50">
            {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {publishing ? 'Publishing...' : isPublished ? 'Update Published Report' : 'Publish'}
          </button>
        </div>
      </div>
    </div>
  )
}
