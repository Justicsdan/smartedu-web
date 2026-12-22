import { useState, useEffect, useCallback, useMemo } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { dbProxy } from '../../lib/dbProxy'

type Field = { key: string; label: string; type?: string; options?: string[] }
const CONFIG: Record<string, { title: string; hint: string; fields: Field[]; statuses: string[] }> = {
  hostel_officer: { title: 'Hostel Allocation', hint: 'Allocate rooms and beds, track clearance and complaints.', statuses: ['allocated','occupied','vacated','cleared','complaint'],
    fields: [{key:'student_name',label:'Student name'},{key:'reference',label:'Matric number'},{key:'hostel',label:'Hostel name'},{key:'room',label:'Room number'},{key:'bed',label:'Bed space'},{key:'session',label:'Session'}] },
  librarian: { title: 'Library', hint: 'Catalogue borrowing, due dates, returns and clearance.', statuses: ['borrowed','returned','overdue','lost','cleared'],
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

export default function TertiaryOfficeRecordsPage() {
  const { user } = useAuth() as { user: any }
  const schoolId = user?.school_id || user?.schoolId || (user?.role === 'school_admin' ? user?.id : '') || ''
  const isAdmin = user?.role === 'school_admin' || user?.office === 'admin' || user?.office === 'provost'
  const [adminOffice, setAdminOffice] = useState('hostel_officer')
  const office = isAdmin ? adminOffice : String(user?.office || 'student_affairs')
  const cfg = CONFIG[office] || DEFAULT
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
  const filtered = useMemo(() => records.filter(r => !search || JSON.stringify(r).toLowerCase().includes(search.toLowerCase())), [records, search])
  const isOverdue = (r: any) => office === 'librarian' && r.status === 'borrowed' && r.meta?.due_date && new Date(r.meta.due_date) < new Date(new Date().toDateString())

  return (
    <div className="px-4 py-6 max-w-5xl mx-auto space-y-5">
      <div><h1 className="text-2xl font-bold text-slate-900">{cfg.title}</h1>
      <p className="text-sm text-slate-500 mt-1">{cfg.hint}</p></div>
      {isAdmin && <select value={adminOffice} onChange={e => setAdminOffice(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white capitalize">
        {Object.keys(CONFIG).map(o => <option key={o} value={o}>{CONFIG[o].title}</option>)}
      </select>}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4"><p className="text-2xl font-bold">{records.length}</p><p className="text-xs text-slate-500">Total records</p></div>
        {cfg.statuses.slice(0,3).map(s => <div key={s} className="bg-white rounded-2xl border border-slate-200 p-4"><p className="text-2xl font-bold">{records.filter(r => r.status === s).length}</p><p className="text-xs text-slate-500 capitalize">{s.replace(/_/g,' ')}</p></div>)}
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
    </div>
  )
}
