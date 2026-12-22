import { useState, useEffect, useCallback, useMemo } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useSearchParams, Link } from 'react-router-dom'
import { dbProxy } from '../../lib/dbProxy'
import { detectSchoolTimeZone, formatSchoolTime, schoolToday } from '../../lib/schoolTime'

type Field = { key: string; label: string; type?: string; options?: string[] }
const CONFIG: Record<string, { title: string; hint: string; fields: Field[]; statuses: string[] }> = {
  hostel_officer: { title: 'Hostel Allocation', hint: 'Allocate rooms and beds, track clearance and complaints.', statuses: ['allocated','occupied','vacated','cleared','complaint'],
    fields: [{key:'student_name',label:'Student name'},{key:'reference',label:'Matric number'},{key:'hostel',label:'Hostel name'},{key:'room',label:'Room number'},{key:'bed',label:'Bed space'},{key:'session',label:'Session'}] },
  librarian: { title: 'Library Desk', hint: 'Student sign in, sign out, time spent and who is currently inside.', statuses: ['borrowed','returned','overdue','lost','cleared'],
    fields: [{key:'student_name',label:'Borrower name'},{key:'reference',label:'Matric or staff ID'},{key:'book',label:'Book title'},{key:'author',label:'Author'},{key:'isbn',label:'ISBN or accession no'},{key:'due_date',label:'Due date',type:'date'}] },
  clinic_officer: { title: 'Clinic', hint: 'Clinic visits and medical clearance. Keep details brief.', statuses: ['seen','referred','admitted','discharged','cleared'],
    fields: [{key:'student_name',label:'Student or staff name'},{key:'reference',label:'Matric or staff ID'},{key:'visit_date',label:'Visit date',type:'date'},{key:'complaint',label:'Complaint brief'},{key:'treatment',label:'Treatment or action'}] },
  payroll_officer: { title: 'Payroll', hint: 'Monthly salary calculation. Net pay is calculated automatically.', statuses: ['draft','approved','paid'],
    fields: [{key:'student_name',label:'Staff name'},{key:'reference',label:'Staff ID'},{key:'month',label:'Month',type:'month'},{key:'basic',label:'Basic salary',type:'number'},{key:'allowances',label:'Allowances',type:'number'},{key:'deductions',label:'Deductions',type:'number'}] },
  admission_officer: { title: 'Admission', hint: 'Applications, screening score and admission decision.', statuses: ['applied','screened','admitted','rejected','accepted'],
    fields: [{key:'student_name',label:'Applicant name'},{key:'reference',label:'Application number'},{key:'programme',label:'Programme applied'},{key:'score',label:'Screening score',type:'number'},{key:'phone',label:'Phone number'}] },
  project_supervisor: { title: 'Project Supervision', hint: 'Project topic, chapter progress and defence readiness.', statuses: ['topic_approved','chapter_1','chapter_2','chapter_3','chapter_4','chapter_5','ready_for_defence','completed'],
    fields: [{key:'student_name',label:'Student name'},{key:'reference',label:'Matric number'},{key:'topic',label:'Project topic'},{key:'supervisor',label:'Supervisor name'}] },
  student_affairs: { title: 'Student Affairs', hint: 'Welfare, discipline, clearance and student matters.', statuses: ['open','in_progress','completed','cleared'],
    fields: [{key:'student_name',label:'Student name'},{key:'reference',label:'Matric number'},{key:'matter',label:'Matter type'},{key:'details',label:'Details'}] },
  transcript_officer: { title: 'Transcript Requests', hint: 'Transcript requests, payment confirmation and collection.', statuses: ['requested','processing','ready','collected'],
    fields: [{key:'student_name',label:'Student name'},{key:'reference',label:'Matric number'},{key:'destination',label:'Destination institution'},{key:'amount',label:'Amount paid',type:'number'}] },
  provost: { title: 'Head Office Approvals', hint: 'Approvals and directives from Provost, Vice Chancellor or Rector.', statuses: ['pending','approved','rejected','completed'],
    fields: [{key:'student_name',label:'Subject or person'},{key:'reference',label:'Reference'},{key:'matter',label:'Matter'},{key:'details',label:'Directive or decision'}] },
  admin: { title: 'HR Records', hint: 'Staff attendance, leave, appraisal and HR matters.', statuses: ['present','absent','on_leave','approved','completed'],
    fields: [{key:'student_name',label:'Staff name'},{key:'reference',label:'Staff ID'},{key:'matter',label:'Matter type'},{key:'date',label:'Date',type:'date'},{key:'details',label:'Details'}] },
  records_officer: { title: 'Records', hint: 'Student file, document verification and records matters.', statuses: ['open','verified','completed','cleared'],
    fields: [{key:'student_name',label:'Student name'},{key:'reference',label:'Matric number'},{key:'document',label:'Document type'},{key:'details',label:'Details'}] },
}
const DEFAULT = CONFIG.student_affairs


function LibraryAttendance({ schoolId, user, records, reload }: any) {
  const [students, setStudents] = useState<any[]>([])
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [tzInfo, setTzInfo] = useState(() => detectSchoolTimeZone())
  const [, setClockTick] = useState(0)
  useEffect(() => { const t = setInterval(() => setClockTick(x => x + 1), 30000); return () => clearInterval(t) }, [])
  useEffect(() => {
    if (!schoolId) return
    Promise.all([
      dbProxy.from('schools').select('location').eq('id', schoolId),
      dbProxy.from('school_settings').select('timezone').eq('school_id', schoolId),
    ]).then(([sch, set]: any[]) => setTzInfo(detectSchoolTimeZone(sch.data?.[0]?.location, set.data?.[0]?.timezone))).catch(() => {})
  }, [schoolId])
  useEffect(() => {
    if (!schoolId) return
    Promise.all([
      dbProxy.from('students').select('id, first_name, last_name, middle_name, admission_no').eq('school_id', schoolId).order('first_name'),
      dbProxy.from('uni_profiles').select('student_id, matric_number, current_level, department').eq('school_id', schoolId),
    ]).then(([stu, prof]: any[]) => {
      const map = new Map((prof.data || []).map((x: any) => [x.student_id, x]))
      setStudents((stu.data || []).map((x: any) => ({ ...x, matric: map.get(x.id)?.matric_number || x.admission_no || '', level: map.get(x.id)?.current_level || '', department: map.get(x.id)?.department || '' })))
    })
  }, [schoolId])
  const visits = records.filter((r: any) => r.meta?.type === 'library_visit')
  const openVisit = (studentId: string) => visits.find((r: any) => r.meta?.student_id === studentId && r.status === 'in_library')
  const today = schoolToday(tzInfo.timeZone)
  const todayVisits = visits.filter((r: any) => r.meta?.date === today)
  const inside = visits.filter((r: any) => r.status === 'in_library')
  const results = query.trim() ? students.filter((x: any) => `${x.first_name} ${x.middle_name || ''} ${x.last_name} ${x.matric}`.toLowerCase().includes(query.toLowerCase())).slice(0, 8) : []
  const fmt = (iso?: string) => iso ? formatSchoolTime(iso, tzInfo.timeZone) : ''
  const duration = (r: any) => {
    if (!r.meta?.sign_in || !r.meta?.sign_out) return ''
    const mins = Math.max(0, Math.round((new Date(r.meta.sign_out).getTime() - new Date(r.meta.sign_in).getTime()) / 60000))
    return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`
  }
  const toggle = async (student: any) => {
    const open = openVisit(student.id)
    setBusy(student.id); setMsg('')
    const now = new Date().toISOString()
    const name = `${student.first_name} ${student.last_name}`.trim()
    if (open) {
      const mins = Math.max(0, Math.round((Date.now() - new Date(open.meta.sign_in).getTime()) / 60000))
      const { error } = await dbProxy.from('uni_office_records').update({ status: 'signed_out', details: `Signed in ${fmt(open.meta.sign_in)} · Signed out ${fmt(now)} · ${mins} minutes`, meta: { ...open.meta, sign_out: now } }).eq('id', open.id)
      setMsg(error ? error.message : `${name} signed out at ${fmt(now)}`)
    } else {
      const { error } = await dbProxy.from('uni_office_records').insert({ school_id: schoolId, office: 'librarian', student_name: name, reference: student.matric || null, details: `Signed in ${fmt(now)}`, status: 'in_library', meta: { type: 'library_visit', student_id: student.id, sign_in: now, date: today, level: String(student.level || ''), department: student.department || '' }, created_by: user?.id || null })
      setMsg(error ? error.message : `${name} signed in at ${fmt(now)}`)
    }
    setBusy(''); reload()
  }
  const row = (student: any) => {
    const open = openVisit(student.id)
    return (
      <label key={student.id} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-white cursor-pointer hover:border-violet-300">
        <input type="checkbox" checked={Boolean(open)} disabled={busy === student.id} onChange={() => toggle(student)} className="w-5 h-5 accent-violet-600" />
        <span className="flex-1 min-w-0">
          <span className="block font-semibold text-slate-900 text-sm">{student.first_name} {student.last_name}</span>
          <span className="block text-xs text-slate-500">{student.matric}{student.level ? ` · ${student.level}L` : ''}{student.department ? ` · ${student.department}` : ''}</span>
        </span>
        <span className={`text-xs font-bold ${open ? 'text-emerald-600' : 'text-slate-400'}`}>{busy === student.id ? 'Saving...' : open ? `IN since ${fmt(open.meta.sign_in)}` : 'Tick to sign in'}</span>
      </label>
    )
  }
  return (
    <section className="bg-violet-50/60 rounded-2xl border border-violet-200 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="font-bold text-slate-900">Library Desk</h2>
        <p className="text-xs text-slate-500">Search student, tick to sign in. Untick when leaving. School time now: <b>{formatSchoolTime(new Date(), tzInfo.timeZone)}</b> · {tzInfo.timeZone}{tzInfo.country ? ` (${tzInfo.country})` : ''}</p></div>
        <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold">{inside.length} currently inside</span>
      </div>
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search student name or matric number" className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white" />
      {msg && <p className="text-sm font-semibold text-violet-700">{msg}</p>}
      {query.trim() && <div className="space-y-2">{results.length ? results.map(row) : <p className="text-sm text-slate-500">No student found.</p>}</div>}
      {inside.length > 0 && <div className="space-y-2"><h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">Currently inside, untick to sign out</h3>
        {inside.map((r: any) => { const stu = students.find((x: any) => x.id === r.meta.student_id) || { id: r.meta.student_id, first_name: r.student_name, last_name: '', matric: r.reference || '' }; return row(stu) })}
      </div>}
      {todayVisits.length > 0 && <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
        <p className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-600">Today</p>
        {todayVisits.map((r: any) => <div key={r.id} className="px-3 py-2 flex flex-wrap gap-x-3 text-sm"><span className="font-semibold text-slate-900">{r.student_name}</span><span className="text-slate-500">{r.reference || ''}</span><span className="text-emerald-600 font-semibold">In {fmt(r.meta.sign_in)}</span><span className="text-red-500 font-semibold">{r.meta.sign_out ? `Out ${fmt(r.meta.sign_out)}` : 'Still inside'}</span>{duration(r) && <span className="text-slate-500">{duration(r)}</span>}</div>)}
      </div>}
    </section>
  )
}


function useLibraryStudents(schoolId: string) {
  const [students, setStudents] = useState<any[]>([])
  useEffect(() => {
    if (!schoolId) return
    Promise.all([
      dbProxy.from('students').select('id, first_name, last_name, middle_name, admission_no').eq('school_id', schoolId).order('first_name'),
      dbProxy.from('uni_profiles').select('student_id, matric_number, current_level, department').eq('school_id', schoolId),
    ]).then(([stu, prof]: any[]) => {
      const map = new Map((prof.data || []).map((x: any) => [x.student_id, x]))
      setStudents((stu.data || []).map((x: any) => ({ ...x, matric: map.get(x.id)?.matric_number || x.admission_no || '', level: map.get(x.id)?.current_level || '', department: map.get(x.id)?.department || '' })))
    })
  }, [schoolId])
  return students
}
const studentName = (x: any) => `${x.first_name || ''} ${x.middle_name || ''} ${x.last_name || ''}`.replace(/\s+/g, ' ').trim()
const isLoan = (r: any) => r.meta?.type === 'book_loan' || (!r.meta?.type && Boolean(r.meta?.book))
const loanTitle = (r: any) => r.meta?.book_title || r.meta?.book || 'Book'
const loanDue = (r: any) => r.meta?.due_date || ''
const activeLoan = (r: any) => isLoan(r) && ['borrowed','overdue'].includes(r.status)

function LibraryCatalogue({ schoolId, user, records, reload }: any) {
  const students = useLibraryStudents(schoolId)
  const [form, setForm] = useState<any>({ total_copies: '1' })
  const [search, setSearch] = useState('')
  const [msg, setMsg] = useState('')
  const books = records.filter((r: any) => r.meta?.type === 'book')
  const loans = records.filter(activeLoan)
  const reservations = records.filter((r: any) => r.meta?.type === 'reservation' && r.status === 'reserved')
  const available = (b: any) => Math.max(0, Number(b.meta?.total_copies || 1) - loans.filter((l: any) => l.meta?.book_id === b.id || (b.meta?.accession && l.meta?.accession === b.meta.accession)).length)
  const shown = books.filter((b: any) => !search || JSON.stringify(b).toLowerCase().includes(search.toLowerCase()))
  const add = async (e: any) => {
    e.preventDefault()
    if (!form.title?.trim()) { setMsg('Book title is required'); return }
    const { error } = await dbProxy.from('uni_office_records').insert({ school_id: schoolId, office: 'librarian', student_name: form.title.trim(), reference: form.accession || null, details: [form.author, form.isbn, form.shelf].filter(Boolean).join(' · '), status: 'available', meta: { type: 'book', title: form.title.trim(), author: form.author || '', isbn: form.isbn || '', accession: form.accession || '', shelf: form.shelf || '', total_copies: Number(form.total_copies || 1) }, created_by: user?.id || null })
    setMsg(error ? error.message : 'Book added to catalogue'); if (!error) { setForm({ total_copies: '1' }); reload() }
  }
  const reserve = async (b: any) => {
    const q = window.prompt('Enter student name or matric number for reservation') || ''
    const stu = students.find((x: any) => studentName(x).toLowerCase() === q.toLowerCase() || String(x.matric).toLowerCase() === q.toLowerCase())
    if (!stu) { setMsg('Student not found. Enter exact name or matric number.'); return }
    const { error } = await dbProxy.from('uni_office_records').insert({ school_id: schoolId, office: 'librarian', student_name: studentName(stu), reference: stu.matric || null, details: `Reserved: ${b.meta.title}`, status: 'reserved', meta: { type: 'reservation', student_id: stu.id, book_id: b.id, book_title: b.meta.title, reserved_at: new Date().toISOString() }, created_by: user?.id || null })
    setMsg(error ? error.message : `${b.meta.title} reserved for ${studentName(stu)}`); reload()
  }
  const field = (key: string, label: string, type = 'text') => (
    <div key={key}><label className="block text-xs font-semibold text-slate-700 mb-1">{label}</label>
    <input type={type} value={form[key] || ''} onChange={e => setForm({ ...form, [key]: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" /></div>
  )
  return <section className="space-y-4">
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {[['Book titles', books.length], ['Total copies', books.reduce((a: number,b: any) => a + Number(b.meta?.total_copies || 1), 0)], ['Available copies', books.reduce((a: number,b: any) => a + available(b), 0)], ['Reservations', reservations.length]].map(([label, value]: any) => <div key={label} className="bg-white rounded-2xl border border-slate-200 p-4"><p className="text-2xl font-bold">{value}</p><p className="text-xs text-slate-500">{label}</p></div>)}
    </div>
    <form onSubmit={add} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
      <h2 className="font-bold text-slate-900">Add book</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{field('title','Book title')}{field('author','Author')}{field('isbn','ISBN')}{field('accession','Accession number')}{field('shelf','Shelf location')}{field('total_copies','Total copies','number')}</div>
      <button className="px-4 py-2 rounded-lg bg-violet-600 text-white text-sm font-semibold">Add to catalogue</button>
      {msg && <p className="text-sm font-semibold text-violet-700">{msg}</p>}
    </form>
    <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search title, author, ISBN or accession number" className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white" />
    <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
      {shown.length === 0 && <p className="p-5 text-sm text-slate-500">No books in catalogue yet.</p>}
      {shown.map((b: any) => <div key={b.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1"><p className="font-semibold text-slate-900">{b.meta.title}</p>
        <p className="text-sm text-slate-600">{[b.meta.author, b.meta.isbn, b.meta.accession, b.meta.shelf].filter(Boolean).join(' · ')}</p>
        <p className="text-xs font-bold mt-1"><span className={available(b) ? 'text-emerald-600' : 'text-red-500'}>{available(b)} available</span><span className="text-slate-400"> of {b.meta.total_copies || 1} copies</span></p></div>
        {available(b) === 0 && <button onClick={() => reserve(b)} className="px-3 py-2 rounded-lg border border-violet-200 text-violet-700 text-xs font-bold">Reserve</button>}
      </div>)}
    </div>
    {reservations.length > 0 && <div className="bg-white rounded-2xl border border-slate-200 p-4"><h3 className="font-bold text-slate-900 mb-2">Reservations</h3>{reservations.map((r: any) => <p key={r.id} className="text-sm text-slate-600 py-1">{r.student_name} · {r.reference || ''} · {r.meta.book_title}</p>)}</div>}
  </section>
}

function LibraryLoans({ schoolId, user, records, reload, overdueOnly = false }: any) {
  const students = useLibraryStudents(schoolId)
  const [query, setQuery] = useState('')
  const [studentId, setStudentId] = useState('')
  const [bookId, setBookId] = useState('')
  const [days, setDays] = useState('14')
  const [rate, setRate] = useState('100')
  const [search, setSearch] = useState('')
  const [msg, setMsg] = useState('')
  const books = records.filter((r: any) => r.meta?.type === 'book')
  const loans = records.filter(isLoan)
  const active = loans.filter(activeLoan)
  const available = (b: any) => Math.max(0, Number(b.meta?.total_copies || 1) - active.filter((l: any) => l.meta?.book_id === b.id || (b.meta?.accession && l.meta?.accession === b.meta.accession)).length)
  const results = query.trim() ? students.filter((x: any) => `${studentName(x)} ${x.matric}`.toLowerCase().includes(query.toLowerCase())).slice(0, 6) : []
  const selectedStudent = students.find((x: any) => x.id === studentId)
  const today = new Date().toISOString().slice(0, 10)
  const overdue = active.filter((r: any) => loanDue(r) && loanDue(r) < today)
  const daysLate = (r: any) => Math.max(0, Math.floor((new Date(today).getTime() - new Date(loanDue(r)).getTime()) / 86400000))
  const shown = (overdueOnly ? overdue : loans).filter((r: any) => !search || JSON.stringify(r).toLowerCase().includes(search.toLowerCase()))
  const issue = async () => {
    const book = books.find((b: any) => b.id === bookId)
    if (!selectedStudent || !book) { setMsg('Select student and book first'); return }
    if (!available(book)) { setMsg('No available copy of this book'); return }
    const due = new Date(Date.now() + Number(days || 14) * 86400000).toISOString().slice(0, 10)
    const { error } = await dbProxy.from('uni_office_records').insert({ school_id: schoolId, office: 'librarian', student_name: studentName(selectedStudent), reference: selectedStudent.matric || null, details: `${book.meta.title} · Due ${due}`, status: 'borrowed', meta: { type: 'book_loan', student_id: selectedStudent.id, book_id: book.id, book_title: book.meta.title, accession: book.meta.accession || '', issue_date: today, due_date: due }, created_by: user?.id || null })
    setMsg(error ? error.message : `Issued ${book.meta.title} to ${studentName(selectedStudent)}. Due ${due}`); reload()
  }
  const updateLoan = async (r: any, status: string, extra: any = {}) => {
    const { error } = await dbProxy.from('uni_office_records').update({ status, meta: { ...r.meta, ...extra } }).eq('id', r.id)
    setMsg(error ? error.message : 'Record updated'); reload()
  }
  return <section className="space-y-4">
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {[['Active loans', active.length], ['Issued today', loans.filter((r: any) => r.meta?.issue_date === today).length], ['Returned today', loans.filter((r: any) => r.meta?.return_date === today).length], ['Overdue', overdue.length]].map(([label, value]: any) => <div key={label} className="bg-white rounded-2xl border border-slate-200 p-4"><p className="text-2xl font-bold">{value}</p><p className="text-xs text-slate-500">{label}</p></div>)}
    </div>
    {!overdueOnly && <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
      <h2 className="font-bold text-slate-900">Issue book</h2>
      <input value={query} onChange={e => { setQuery(e.target.value); setStudentId('') }} placeholder="Search borrower name or matric number" className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm" />
      {results.map((x: any) => <button key={x.id} onClick={() => { setStudentId(x.id); setQuery(`${studentName(x)} · ${x.matric}`) }} className="block w-full text-left px-3 py-2 rounded-lg border border-slate-200 text-sm hover:border-violet-300"><b>{studentName(x)}</b> · {x.matric}{x.level ? ` · ${x.level}L` : ''}</button>)}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <select value={bookId} onChange={e => setBookId(e.target.value)} className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"><option value="">Select available book</option>{books.map((b: any) => <option key={b.id} value={b.id} disabled={!available(b)}>{b.meta.title} ({available(b)} available)</option>)}</select>
        <label className="text-xs font-semibold text-slate-700">Loan days<input type="number" value={days} onChange={e => setDays(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" /></label>
      </div>
      {books.length === 0 && <p className="text-sm text-amber-600 font-semibold">Add books in Book Catalogue first.</p>}
      <button onClick={issue} className="px-4 py-2 rounded-lg bg-violet-600 text-white text-sm font-semibold">Issue book</button>
    </div>}
    {overdueOnly && <label className="block bg-white rounded-2xl border border-slate-200 p-4 text-xs font-semibold text-slate-700">Fine per day (₦)<input type="number" value={rate} onChange={e => setRate(e.target.value)} className="mt-1 w-40 px-3 py-2 rounded-lg border border-slate-200 text-sm" /></label>}
    {msg && <p className="text-sm font-semibold text-violet-700">{msg}</p>}
    <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search borrower, matric number or book for history" className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white" />
    <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
      {shown.length === 0 && <p className="p-5 text-sm text-slate-500">{overdueOnly ? 'No overdue books.' : 'No loan records yet.'}</p>}
      {shown.map((r: any) => { const late = loanDue(r) && loanDue(r) < today && activeLoan(r); return <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1"><p className="font-semibold text-slate-900">{loanTitle(r)} <span className="text-slate-500 font-normal">· {r.student_name} · {r.reference || ''}</span></p>
        <p className="text-sm text-slate-600">Issued {r.meta?.issue_date || new Date(r.created_at).toISOString().slice(0,10)} · Due {loanDue(r) || 'not set'}{r.meta?.return_date ? ` · Returned ${r.meta.return_date}` : ''}</p>
        <p className="text-xs font-bold mt-1 capitalize">{late ? <span className="text-red-600">Overdue {daysLate(r)} days · Fine ₦{(daysLate(r) * Number(rate || 0)).toLocaleString()}{r.meta?.fine_paid ? ' · Paid' : ''}</span> : <span className="text-slate-500">{r.status.replace(/_/g,' ')}</span>}</p></div>
        {activeLoan(r) && <div className="flex flex-wrap gap-2">
          <button onClick={() => updateLoan(r, 'returned', { return_date: today })} className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold">Return</button>
          {late && !r.meta?.fine_paid && <button onClick={() => updateLoan(r, r.status, { fine_paid: true, fine_amount: daysLate(r) * Number(rate || 0) })} className="px-3 py-2 rounded-lg border border-amber-300 text-amber-700 text-xs font-bold">Mark fine paid</button>}
          <button onClick={() => updateLoan(r, 'lost', { lost_date: today })} className="px-3 py-2 rounded-lg border border-red-200 text-red-600 text-xs font-bold">Lost</button>
        </div>}
      </div> })}
    </div>
  </section>
}

export default function TertiaryOfficeRecordsPage() {
  const { user } = useAuth() as { user: any }
  const schoolId = user?.school_id || user?.schoolId || (user?.role === 'school_admin' ? user?.id : '') || ''
  const isAdmin = user?.role === 'school_admin' || user?.office === 'admin' || user?.office === 'provost'
  const [adminOffice, setAdminOffice] = useState('hostel_officer')
  const office = isAdmin ? adminOffice : String(user?.office || 'student_affairs')
  const [searchParams] = useSearchParams()
  const view = searchParams.get('view') || ''
  const baseCfg = CONFIG[office] || DEFAULT
  const libraryTitles: Record<string, any> = {
    loans: { title: 'Book Loans', hint: 'Issue books, record returns and view borrower history.' },
    catalogue: { title: 'Book Catalogue', hint: 'Books, copies, shelf location, availability and reservations.' },
    overdue: { title: 'Overdue and Fines', hint: 'Overdue books, fines, returns and lost book records.' },
  }
  const cfg = office === 'librarian' && libraryTitles[view] ? { ...baseCfg, ...libraryTitles[view] } : baseCfg
  const showAttendance = office === 'librarian' && (view === 'desk' || !view)
  const showLoans = office !== 'librarian'
  const [records, setRecords] = useState<any[]>([])
  const [form, setForm] = useState<Record<string,string>>({})
  const [status, setStatus] = useState(cfg.statuses[0])
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    if (!schoolId) return
    const { data, error: err } = await dbProxy.from('uni_office_records').select('*').eq('school_id', schoolId).eq('office', office).order('created_at', { ascending: false })
    if (err) setError(err.message || 'Failed to load records')
    else setRecords(data || [])
  }, [schoolId, office])
  useEffect(() => { load() }, [load])
  useEffect(() => { setStatus(cfg.statuses[0]); setForm({}) }, [office])

  const netPay = office === 'payroll_officer' ? Number(form.basic || 0) + Number(form.allowances || 0) - Number(form.deductions || 0) : null

  const save = async (e: any) => {
    e.preventDefault()
    if (!form.student_name?.trim()) { setError('Name is required'); return }
    setSaving(true); setError('')
    const meta: Record<string,string> = {}
    cfg.fields.forEach(f => { if (form[f.key]) meta[f.key] = form[f.key] })
    const details = cfg.fields.filter(f => !['student_name','reference'].includes(f.key) && form[f.key]).map(f => `${f.label}: ${form[f.key]}`).join(' · ')
    const { error: err } = await dbProxy.from('uni_office_records').insert({
      school_id: schoolId, office, student_name: form.student_name.trim(),
      reference: form.reference?.trim() || null, details: details || null,
      amount: netPay != null ? netPay : (form.amount ? Number(form.amount) : null),
      status, meta, created_by: user?.id || null,
    })
    setSaving(false)
    if (err) { setError(err.message || 'Save failed'); return }
    setForm({}); load()
  }
  const changeStatus = async (id: string, next: string) => {
    await dbProxy.from('uni_office_records').update({ status: next }).eq('id', id); load()
  }
  const borrowingRecords = records.filter(r => r.meta?.type !== 'library_visit')
  const filtered = useMemo(() => borrowingRecords.filter(r => !search || JSON.stringify(r).toLowerCase().includes(search.toLowerCase())), [borrowingRecords, search])
  const isOverdue = (r: any) => office === 'librarian' && r.status === 'borrowed' && r.meta?.due_date && new Date(r.meta.due_date) < new Date(new Date().toDateString())

  return (
    <div className="px-4 py-6 max-w-5xl mx-auto space-y-5">
      <div><h1 className="text-2xl font-bold text-slate-900">{cfg.title}</h1>
      <p className="text-sm text-slate-500 mt-1">{cfg.hint}</p></div>
      {isAdmin && <select value={adminOffice} onChange={e => setAdminOffice(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white capitalize">
        {Object.keys(CONFIG).map(o => <option key={o} value={o}>{CONFIG[o].title}</option>)}
      </select>}
      {office === 'librarian' && <div className="flex flex-wrap gap-2">{[['desk','Library Desk'],['loans','Book Loans'],['catalogue','Book Catalogue'],['overdue','Overdue and Fines']].map(([v,label]) => <Link key={v} to={`/dashboard/tertiary/office-records?view=${v}`} className={`px-3 py-2 rounded-lg text-xs font-bold border ${(view || 'desk') === v ? 'bg-violet-600 text-white border-violet-600' : 'bg-white text-slate-700 border-slate-200'}`}>{label}</Link>)}</div>}
      {showAttendance && <LibraryAttendance schoolId={schoolId} user={user} records={records} reload={load} />}
      {office === 'librarian' && view === 'catalogue' && <LibraryCatalogue schoolId={schoolId} user={user} records={records} reload={load} />}
      {office === 'librarian' && (view === 'loans' || view === 'overdue') && <LibraryLoans schoolId={schoolId} user={user} records={records} reload={load} overdueOnly={view === 'overdue'} />}
      {showLoans && <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4"><p className="text-2xl font-bold">{borrowingRecords.length}</p><p className="text-xs text-slate-500">Total records</p></div>
        {cfg.statuses.slice(0,3).map(s => <div key={s} className="bg-white rounded-2xl border border-slate-200 p-4"><p className="text-2xl font-bold">{borrowingRecords.filter(r => r.status === s).length}</p><p className="text-xs text-slate-500 capitalize">{s.replace(/_/g,' ')}</p></div>)}
      </div>
      {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}
      <form onSubmit={save} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {cfg.fields.map(f => (
            <div key={f.key}><label className="block text-xs font-semibold text-slate-700 mb-1">{f.label}</label>
            <input type={f.type || 'text'} value={form[f.key] || ''} onChange={e => setForm({ ...form, [f.key]: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" /></div>
          ))}
          <div><label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
          <select value={status} onChange={e => setStatus(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white">
            {cfg.statuses.map(s => <option key={s} value={s}>{s.replace(/_/g,' ')}</option>)}
          </select></div>
        </div>
        {netPay != null && <p className="text-sm font-semibold text-slate-800">Net pay: ₦{netPay.toLocaleString()}</p>}
        <button disabled={saving} className="px-4 py-2 rounded-lg bg-violet-600 text-white text-sm font-semibold disabled:opacity-60">{saving ? 'Saving...' : 'Add record'}</button>
      </form>
      <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search records" className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white" />
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {filtered.length === 0 && <p className="p-5 text-sm text-slate-500">No records yet.</p>}
        {filtered.map(r => (
          <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-slate-900">{r.student_name || 'Record'} {r.reference ? <span className="text-slate-500 font-normal">· {r.reference}</span> : null} {isOverdue(r) && <span className="text-xs font-bold text-red-600">OVERDUE</span>}</p>
              {r.details && <p className="text-sm text-slate-600 mt-0.5">{r.details}</p>}
              <p className="text-xs text-slate-400 mt-1">{new Date(r.created_at).toLocaleString()}{r.amount != null ? ' · ₦' + Number(r.amount).toLocaleString() : ''}</p>
            </div>
            <select value={r.status} onChange={e => changeStatus(r.id, e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 text-xs bg-white capitalize">
              {cfg.statuses.map(s => <option key={s} value={s}>{s.replace(/_/g,' ')}</option>)}
            </select>
          </div>
        ))}
      </div>
      </>}
    </div>
  )
}
