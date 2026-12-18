import { useState, useEffect, useCallback, useMemo } from 'react'
import { dbProxy } from '../../lib/dbProxy'
import { useAuth } from '../../contexts/AuthContext'
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'

type Tab = 'verify' | 'invoices' | 'create'

const inputCls = 'w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 bg-white text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100'
const labelCls = 'block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wider'
const primaryBtn = 'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 text-white text-sm font-bold shadow-md shadow-violet-500/30 hover:shadow-lg transition-all disabled:opacity-50'
const ghostBtn = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border-2 border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 disabled:opacity-50'
const STATUS_STYLE: Record<string, string> = {
  paid: 'bg-emerald-50 text-emerald-700',
  partial: 'bg-amber-50 text-amber-700',
  unpaid: 'bg-slate-100 text-slate-600',
  waived: 'bg-blue-50 text-blue-700',
}

function money(n: any, currency?: string): string {
  const v = Number(n) || 0
  try {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency: currency || 'NGN' }).format(v)
  } catch {
    return (currency || '') + ' ' + v.toFixed(2)
  }
}

function csvCell(v: any): string {
  const s = String(v === null || v === undefined ? '' : v)
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

export default function TertiaryFeesMonitorPage() {
  const { user } = useAuth() as { user: any }
  const schoolId: string = user?.school_id || user?.schoolId || (user?.role === 'school_admin' ? user?.id : '') || ''

  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [tab, setTab] = useState<Tab>('verify')
  const [invoices, setInvoices] = useState<any[]>([])
  const [payments, setPayments] = useState<any[]>([])
  const [students, setStudents] = useState<any[]>([])
  const [profiles, setProfiles] = useState<any[]>([])
  const [departments, setDepartments] = useState<any[]>([])
  const [programmes, setProgrammes] = useState<any[]>([])
  const [semesters, setSemesters] = useState<any[]>([])
  const [search, setSearch] = useState('')
  const [fStatus, setFStatus] = useState('')
  const [fDept, setFDept] = useState('')
  const [fProg, setFProg] = useState('')
  const [fLevel, setFLevel] = useState('')
  const [fSem, setFSem] = useState('')
  const [form, setForm] = useState({ title: '', amount: '', semester_id: '', due_date: '', programme_id: '', department_id: '', level: '' })

  const flash = (msg: string) => {
    setSuccess(msg)
    setTimeout(() => setSuccess(''), 4000)
  }

  const load = useCallback(async () => {
    if (!schoolId) {
      setLoading(false)
      setError('Your session has no school ID. Please log out and log in again.')
      return
    }
    setLoading(true)
    try {
      const responses: any[] = await Promise.all([
        dbProxy.from('uni_fee_invoices').select('*').eq('school_id', schoolId).order('created_at', { ascending: false }),
        dbProxy.from('uni_fee_payments').select('*').eq('school_id', schoolId).order('submitted_at', { ascending: false }),
        dbProxy.from('students').select('id, first_name, last_name, admission_no').eq('school_id', schoolId),
        dbProxy.from('uni_profiles').select('student_id, matric_number, current_level, programme_id, department_id').eq('school_id', schoolId),
        dbProxy.from('uni_departments').select('id, name').eq('school_id', schoolId).order('name'),
        dbProxy.from('uni_programmes').select('id, name').eq('school_id', schoolId).order('name'),
        dbProxy.from('uni_semesters').select('id, name, is_current').eq('school_id', schoolId).order('created_at', { ascending: false }),
      ])
      for (const r of responses) { if (r.error) throw r.error }
      setInvoices(responses[0].data || [])
      setPayments(responses[1].data || [])
      setStudents(responses[2].data || [])
      setProfiles(responses[3].data || [])
      setDepartments(responses[4].data || [])
      setProgrammes(responses[5].data || [])
      setSemesters(responses[6].data || [])
    } catch (e: any) {
      setError(e?.message || 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [schoolId])

  useEffect(() => { load() }, [load])

  const studentById = useMemo(() => {
    const m: Record<string, any> = {}
    for (const s of students) m[s.id] = s
    return m
  }, [students])

  const profileByStudent = useMemo(() => {
    const m: Record<string, any> = {}
    for (const p of profiles) m[p.student_id] = p
    return m
  }, [profiles])

  const invoiceById = useMemo(() => {
    const m: Record<string, any> = {}
    for (const i of invoices) m[i.id] = i
    return m
  }, [invoices])

  const paymentsByInvoice = useMemo(() => {
    const m: Record<string, any[]> = {}
    for (const p of payments) {
      if (!m[p.invoice_id]) m[p.invoice_id] = []
      m[p.invoice_id].push(p)
    }
    return m
  }, [payments])

  const info = (studentId: string) => {
    const s = studentById[studentId]
    const p = profileByStudent[studentId]
    return {
      name: s ? [s.first_name, s.last_name].filter(Boolean).join(' ') : 'Unknown student',
      matric: (p && p.matric_number) || (s && s.admission_no) || '-',
      level: p && p.current_level ? String(p.current_level) : '',
      deptId: (p && p.department_id) || '',
      progId: (p && p.programme_id) || '',
    }
  }
  const nameOf = (list: any[], id: string) => {
    const f = list.find((x: any) => x.id === id)
    return f ? f.name : ''
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return invoices.filter((inv: any) => {
      const i = info(inv.student_id)
      if (fStatus && inv.status !== fStatus) return false
      if (fDept && i.deptId !== fDept) return false
      if (fProg && i.progId !== fProg) return false
      if (fLevel && i.level !== fLevel) return false
      if (fSem && inv.semester_id !== fSem) return false
      if (q) {
        const rrrs = (paymentsByInvoice[inv.id] || []).map((p: any) => p.rrr).join(' ')
        if (!(i.name + ' ' + i.matric + ' ' + inv.title + ' ' + rrrs).toLowerCase().includes(q)) return false
      }
      return true
    })
  }, [invoices, studentById, profileByStudent, paymentsByInvoice, search, fStatus, fDept, fProg, fLevel, fSem])

  const counted = filtered.filter((i: any) => i.status !== 'waived')
  const expected = counted.reduce((n: number, i: any) => n + Number(i.amount || 0), 0)
  const collected = counted.reduce((n: number, i: any) => n + Number(i.amount_paid || 0), 0)
  const filteredIds = new Set<string>(filtered.map((i: any) => i.id))
  const pending = payments.filter((p: any) => p.status === 'pending' && filteredIds.has(p.invoice_id))
  const pendingTotal = pending.reduce((n: number, p: any) => n + Number(p.amount || 0), 0)
  const levels = Array.from(new Set(profiles.map((p: any) => p.current_level).filter(Boolean))).sort((a: any, b: any) => a - b)

  const review = async (p: any, action: 'verify' | 'reject') => {
    let amount: number | null = null
    let note: string | null = null
    if (action === 'verify') {
      const input = window.prompt('Amount received for RRR ' + p.rrr + '. Change it if it differs from what the student entered.', String(p.amount))
      if (input === null) return
      const n = Number(input)
      if (!Number.isFinite(n) || n <= 0) { setError('Enter a valid amount'); return }
      amount = n
    } else {
      const input = window.prompt('Reason for rejecting RRR ' + p.rrr + ' (the student will see this)', 'Payment not found')
      if (input === null) return
      note = input.trim() || null
    }
    setBusy(true); setError('')
    try {
      const res: any = await dbProxy.rpc('review_fee_payment', { p_payment_id: p.id, p_action: action, p_amount: amount, p_note: note })
      if (res.error) throw res.error
      flash(action === 'verify' ? 'Payment verified' : 'Payment rejected')
      await load()
    } catch (e: any) {
      setError(e?.message || 'Action failed')
    } finally {
      setBusy(false)
    }
  }

  const deleteInvoice = async (inv: any) => {
    if ((paymentsByInvoice[inv.id] || []).length > 0) {
      setError('This invoice has payments recorded, so it cannot be deleted.')
      return
    }
    if (!window.confirm('Delete the invoice "' + inv.title + '" for ' + info(inv.student_id).name + '?')) return
    setBusy(true); setError('')
    try {
      const res: any = await dbProxy.from('uni_fee_invoices').delete().eq('id', inv.id)
      if (res.error) throw res.error
      flash('Invoice deleted')
      await load()
    } catch (e: any) {
      setError(e?.message || 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  const createInvoices = async () => {
    const amount = Number(form.amount)
    if (!form.title.trim()) { setError('Enter a title for the fee'); return }
    if (!Number.isFinite(amount) || amount <= 0) { setError('Enter a valid amount'); return }
    if (form.level && !Number.isInteger(Number(form.level))) { setError('Level must be a whole number'); return }
    const parts: string[] = []
    if (form.programme_id) parts.push('programme ' + nameOf(programmes, form.programme_id))
    if (form.department_id) parts.push('department ' + nameOf(departments, form.department_id))
    if (form.level) parts.push(form.level + ' Level')
    const who = parts.length > 0 ? 'every student in ' + parts.join(', ') : 'EVERY student with an academic profile'
    if (!window.confirm('Create the fee "' + form.title.trim() + '" of ' + money(amount) + ' for ' + who + '? Students already billed for it are skipped.')) return
    setBusy(true); setError('')
    try {
      const res: any = await dbProxy.rpc('create_fee_invoices', {
        p_title: form.title.trim(),
        p_amount: amount,
        p_semester_id: form.semester_id || null,
        p_due_date: form.due_date || null,
        p_programme_id: form.programme_id || null,
        p_department_id: form.department_id || null,
        p_level: form.level ? Number(form.level) : null,
      })
      if (res.error) throw res.error
      const created = res.data && typeof res.data === 'object' ? (res.data as any).created : 0
      flash(created > 0 ? 'Created ' + created + ' invoice(s)' : 'No new invoices: everyone matching is already billed, or no students matched.')
      await load()
    } catch (e: any) {
      setError(e?.message || 'Could not create invoices')
    } finally {
      setBusy(false)
    }
  }

  const exportCsv = () => {
    const rows: string[][] = [['Student', 'Matric', 'Level', 'Department', 'Programme', 'Fee', 'Semester', 'Amount', 'Paid', 'Balance', 'Status', 'Verified RRRs']]
    for (const inv of filtered) {
      const i = info(inv.student_id)
      const rrrs = (paymentsByInvoice[inv.id] || []).filter((p: any) => p.status === 'verified').map((p: any) => p.rrr).join(' ')
      rows.push([
        i.name, i.matric, i.level, nameOf(departments, i.deptId), nameOf(programmes, i.progId),
        inv.title, nameOf(semesters, inv.semester_id),
        String(inv.amount), String(inv.amount_paid), String(Math.max(0, Number(inv.amount) - Number(inv.amount_paid))), inv.status, rrrs,
      ])
    }
    const blob = new Blob([rows.map((r) => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'tuition-payments.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 size={32} className="animate-spin text-violet-500" />
      </div>
    )
  }

  const cards = [
    { label: 'Expected', value: money(expected), sub: counted.length + ' invoices' },
    { label: 'Collected', value: money(collected), sub: expected > 0 ? Math.round((collected / expected) * 100) + '% of expected' : '-' },
    { label: 'Awaiting verification', value: String(pending.length), sub: money(pendingTotal) },
    { label: 'Outstanding', value: money(Math.max(0, expected - collected)), sub: 'not yet collected' },
  ]

  return (
    <div className="px-4 sm:px-6 py-6 max-w-7xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold bg-gradient-to-r from-violet-700 to-purple-600 bg-clip-text text-transparent">Tuition Fees</h1>
        <p className="text-sm text-slate-500 mt-1">Bill students, verify RRR payments and monitor what has been collected.</p>
      </div>

      {error && (
        <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-800">
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">{error}</div>
          <button onClick={() => setError('')} className="text-xs font-bold">Close</button>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 size={18} className="shrink-0" />{success}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="bg-white rounded-2xl border border-slate-200 shadow-lg shadow-slate-200/40 p-4">
            <div className="text-xl font-bold text-slate-900">{c.value}</div>
            <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 mt-0.5">{c.label}</div>
            <div className="text-xs text-slate-400 mt-0.5">{c.sub}</div>
          </div>
        ))}
      </div>

      <div className="inline-flex p-1 rounded-xl bg-slate-100">
        {([['verify', 'To verify (' + pending.length + ')'], ['invoices', 'Invoices (' + filtered.length + ')'], ['create', 'Create invoices']] as [Tab, string][]).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)}
            className={'px-4 py-2 rounded-lg text-sm font-semibold transition-all ' + (tab === k ? 'bg-white text-violet-700 shadow' : 'text-slate-500 hover:text-slate-700')}>
            {label}
          </button>
        ))}
      </div>

      {tab !== 'create' && (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, matric, RRR..." className={inputCls + ' col-span-2'} />
          <select value={fStatus} onChange={(e) => setFStatus(e.target.value)} className={inputCls}>
            <option value="">All statuses</option>
            <option value="unpaid">Unpaid</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
            <option value="waived">Waived</option>
          </select>
          <select value={fSem} onChange={(e) => setFSem(e.target.value)} className={inputCls}>
            <option value="">All semesters</option>
            {semesters.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select value={fDept} onChange={(e) => setFDept(e.target.value)} className={inputCls}>
            <option value="">All departments</option>
            {departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select value={fProg} onChange={(e) => setFProg(e.target.value)} className={inputCls}>
            <option value="">All programmes</option>
            {programmes.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select value={fLevel} onChange={(e) => setFLevel(e.target.value)} className={inputCls}>
            <option value="">All levels</option>
            {levels.map((l: any) => <option key={String(l)} value={String(l)}>{String(l)} Level</option>)}
          </select>
        </div>
      )}

      {tab === 'verify' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-lg shadow-slate-200/40 overflow-hidden">
          {pending.length === 0 ? (
            <div className="py-14 text-center text-slate-400 text-sm">Nothing is waiting for verification.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">RRR</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Invoice</th>
                    <th className="py-3 px-4">Submitted</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pending.map((p: any) => {
                    const inv = invoiceById[p.invoice_id]
                    const i = info(p.student_id)
                    const balance = inv ? Math.max(0, Number(inv.amount) - Number(inv.amount_paid)) : 0
                    return (
                      <tr key={p.id} className="hover:bg-violet-50/40">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{i.name}</div>
                          <div className="text-xs text-slate-500">{i.matric}</div>
                        </td>
                        <td className="py-3 px-4"><span className="font-mono text-xs font-bold text-violet-700">{p.rrr}</span></td>
                        <td className="py-3 px-4 text-right">
                          <div className="font-semibold">{money(p.amount, inv ? inv.currency : undefined)}</div>
                          {inv && Number(p.amount) > balance && <div className="text-xs text-amber-600">More than the balance</div>}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{inv ? inv.title : '-'}<div className="text-slate-400">Balance {money(balance, inv ? inv.currency : undefined)}</div></td>
                        <td className="py-3 px-4 text-xs text-slate-500">{p.submitted_at ? new Date(p.submitted_at).toLocaleString() : ''}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button onClick={() => review(p, 'verify')} disabled={busy} className={primaryBtn + ' !px-3 !py-1.5 !text-xs'}>Verify</button>
                          <button onClick={() => review(p, 'reject')} disabled={busy} className={ghostBtn + ' ml-2'}>Reject</button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'invoices' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button onClick={exportCsv} disabled={filtered.length === 0} className={ghostBtn}>Export CSV</button>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 shadow-lg shadow-slate-200/40 overflow-hidden">
            {filtered.length === 0 ? (
              <div className="py-14 text-center text-slate-400 text-sm">No invoices match.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4">Fee</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4 text-right">Paid</th>
                      <th className="py-3 px-4 text-right">Balance</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">RRRs</th>
                      <th className="py-3 px-4"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((inv: any) => {
                      const i = info(inv.student_id)
                      const list = paymentsByInvoice[inv.id] || []
                      return (
                        <tr key={inv.id} className="hover:bg-violet-50/40">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{i.name}</div>
                            <div className="text-xs text-slate-500">{i.matric}{i.level ? ' | ' + i.level + 'L' : ''}</div>
                          </td>
                          <td className="py-3 px-4 text-slate-700">{inv.title}<div className="text-xs text-slate-400">{nameOf(semesters, inv.semester_id)}</div></td>
                          <td className="py-3 px-4 text-right">{money(inv.amount, inv.currency)}</td>
                          <td className="py-3 px-4 text-right">{money(inv.amount_paid, inv.currency)}</td>
                          <td className="py-3 px-4 text-right font-semibold">{money(Math.max(0, Number(inv.amount) - Number(inv.amount_paid)), inv.currency)}</td>
                          <td className="py-3 px-4"><span className={'px-2.5 py-1 rounded-full text-xs font-bold capitalize ' + (STATUS_STYLE[inv.status] || STATUS_STYLE.unpaid)}>{inv.status}</span></td>
                          <td className="py-3 px-4">
                            {list.length === 0 ? <span className="text-xs text-slate-400">None</span> : list.map((p: any) => (
                              <div key={p.id} className="text-xs">
                                <span className="font-mono font-bold text-violet-700">{p.rrr}</span>
                                <span className={p.status === 'verified' ? ' text-emerald-600' : p.status === 'rejected' ? ' text-red-600' : ' text-amber-600'}> {p.status}</span>
                              </div>
                            ))}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {list.length === 0 && (
                              <button onClick={() => deleteInvoice(inv)} disabled={busy} className="text-xs font-semibold text-slate-400 hover:text-red-600">Delete</button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'create' && (
        <div className="bg-white rounded-2xl border border-violet-100 shadow-lg shadow-violet-100/50 p-5 space-y-4 max-w-3xl">
          <p className="text-sm text-slate-600">Leave programme, department and level empty to bill every student with an academic profile. Students already billed for the same fee and semester are skipped.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Fee title</label>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Tuition Fee 2026/2027" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Amount</label>
              <input value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="150000" inputMode="decimal" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Semester (optional)</label>
              <select value={form.semester_id} onChange={(e) => setForm({ ...form, semester_id: e.target.value })} className={inputCls}>
                <option value="">Not tied to a semester</option>
                {semesters.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Due date (optional)</label>
              <input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Programme</label>
              <select value={form.programme_id} onChange={(e) => setForm({ ...form, programme_id: e.target.value })} className={inputCls}>
                <option value="">All programmes</option>
                {programmes.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Department</label>
              <select value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })} className={inputCls}>
                <option value="">All departments</option>
                {departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Level</label>
              <select value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} className={inputCls}>
                <option value="">All levels</option>
                {levels.map((l: any) => <option key={String(l)} value={String(l)}>{String(l)} Level</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button onClick={createInvoices} disabled={busy} className={primaryBtn}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : null}Create invoices
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
