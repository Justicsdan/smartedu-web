import { useState, useEffect, useCallback } from 'react'
import { dbProxy } from '../../lib/dbProxy'
import { useAuth } from '../../contexts/AuthContext'
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'

const inputCls = 'w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 bg-white text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100'
const primaryBtn = 'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 text-white text-sm font-bold shadow-md shadow-violet-500/30 hover:shadow-lg transition-all disabled:opacity-50'

const STATUS_STYLE: Record<string, string> = {
  paid: 'bg-emerald-50 text-emerald-700',
  partial: 'bg-amber-50 text-amber-700',
  unpaid: 'bg-slate-100 text-slate-600',
  waived: 'bg-blue-50 text-blue-700',
}
const PAY_STYLE: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-700',
  verified: 'bg-emerald-50 text-emerald-700',
  rejected: 'bg-red-50 text-red-700',
}
const PAY_LABEL: Record<string, string> = {
  pending: 'Awaiting verification',
  verified: 'Verified',
  rejected: 'Rejected',
}

function money(n: any, currency: string): string {
  const v = Number(n) || 0
  try {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency: currency || 'NGN' }).format(v)
  } catch {
    return (currency || '') + ' ' + v.toFixed(2)
  }
}

export default function TertiaryTuitionPage() {
  const { user } = useAuth() as { user: any }
  const studentId: string = user?.id || user?.student_id || user?.studentId || ''
  const schoolId: string = user?.school_id || user?.schoolId || ''

  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [invoices, setInvoices] = useState<any[]>([])
  const [payments, setPayments] = useState<any[]>([])
  const [semesters, setSemesters] = useState<any[]>([])
  const [forms, setForms] = useState<Record<string, { rrr: string; amount: string }>>({})
  const [showPayForm, setShowPayForm] = useState<Record<string, boolean>>({})

  const load = useCallback(async () => {
    if (!studentId || !schoolId) {
      setLoading(false)
      setError('Your session is missing student or school details. Please log out and log in again.')
      return
    }
    setLoading(true)
    try {
      const responses: any[] = await Promise.all([
        dbProxy.from('uni_fee_invoices').select('*').eq('student_id', studentId).order('created_at', { ascending: false }),
        dbProxy.from('uni_fee_payments').select('*').eq('student_id', studentId).order('submitted_at', { ascending: false }),
        dbProxy.from('uni_semesters').select('id, name').eq('school_id', schoolId),
      ])
      for (const r of responses) { if (r.error) throw r.error }
      setInvoices(responses[0].data || [])
      setPayments(responses[1].data || [])
      setSemesters(responses[2].data || [])
    } catch (e: any) {
      setError(e?.message || 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [studentId, schoolId])

  useEffect(() => { load() }, [load])

  const setField = (id: string, key: 'rrr' | 'amount', value: string) => {
    setForms((prev) => {
      const existing = prev[id] || {}
      return { ...prev, [id]: { ...existing, [key]: value } }
    })
  }

  const submit = async (inv: any) => {
    const f = forms[inv.id] || { rrr: '', amount: '' }
    const balance = Math.max(0, Number(inv.amount) - Number(inv.amount_paid))
    const amount = Number(f.amount || balance)
    if (!f.rrr.trim()) { setError('Enter the RRR of your payment'); return }
    if (!Number.isFinite(amount) || amount <= 0) { setError('Enter the amount you paid'); return }
    setBusyId(inv.id); setError(''); setSuccess('')
    try {
      const res: any = await dbProxy.rpc('submit_fee_payment', {
        p_invoice_id: inv.id, p_rrr: f.rrr.trim(), p_amount: amount,
      })
      if (res.error) throw res.error
      setForms((prev) => { const n = { ...prev }; delete n[inv.id]; return n })
      await load()
      setSuccess('Your payment reference was submitted. It will show as verified once the finance office confirms it.')
    } catch (e: any) {
      setError(e?.message || 'Submission failed')
    } finally {
      setBusyId('')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 size={32} className="animate-spin text-violet-500" />
      </div>
    )
  }

  const counted = invoices.filter((i: any) => i.status !== 'waived')
  const billed = counted.reduce((n: number, i: any) => n + Number(i.amount || 0), 0)
  const paid = counted.reduce((n: number, i: any) => n + Number(i.amount_paid || 0), 0)
  const currency: string = invoices.length > 0 ? invoices[0].currency || 'NGN' : 'NGN'
  const semName = (id: string | null) => {
    const s = semesters.find((x: any) => x.id === id)
    return s ? s.name : ''
  }

  return (
    <div className="px-4 sm:px-6 py-6 max-w-4xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold bg-gradient-to-r from-violet-700 to-purple-600 bg-clip-text text-transparent">Tuition Fees</h1>
        <p className="text-sm text-slate-500 mt-1">Pay with your RRR, then enter it here so the finance office can confirm it.</p>
      </div>

      {error && (
        <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-800">
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">{error}</div>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 size={18} className="shrink-0" />{success}
        </div>
      )}

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Billed', value: money(billed, currency) },
          { label: 'Paid', value: money(paid, currency) },
          { label: 'Balance', value: money(Math.max(0, billed - paid), currency) },
        ].map((c) => (
          <div key={c.label} className="bg-white rounded-2xl border border-slate-200 shadow-lg shadow-slate-200/40 p-4">
            <div className="text-lg sm:text-xl font-bold text-slate-900">{c.value}</div>
            <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 mt-0.5">{c.label}</div>
          </div>
        ))}
      </div>

      {invoices.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 py-14 text-center text-slate-400 text-sm">
          No fees have been billed to you yet.
        </div>
      )}

      {invoices.map((inv: any) => {
        const balance = Math.max(0, Number(inv.amount) - Number(inv.amount_paid))
        const mine = payments.filter((p: any) => p.invoice_id === inv.id)
        const f = forms[inv.id] || { rrr: '', amount: '' }
        const canPay = inv.status !== 'paid' && inv.status !== 'waived'
        return (
          <div key={inv.id} className="bg-white rounded-2xl border border-slate-200 shadow-lg shadow-slate-200/40 p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="font-bold text-slate-900">{inv.title}</div>
                <div className="text-xs text-slate-500">
                  {semName(inv.semester_id)}{inv.due_date ? (semName(inv.semester_id) ? ' | ' : '') + 'Due ' + inv.due_date : ''}
                </div>
              </div>
              <span className={'px-2.5 py-1 rounded-full text-xs font-bold capitalize ' + (STATUS_STYLE[inv.status] || STATUS_STYLE.unpaid)}>{inv.status}</span>
            </div>
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div><div className="text-xs text-slate-500">Amount</div><div className="font-semibold">{money(inv.amount, inv.currency)}</div></div>
              <div><div className="text-xs text-slate-500">Paid</div><div className="font-semibold">{money(inv.amount_paid, inv.currency)}</div></div>
              <div><div className="text-xs text-slate-500">Balance</div><div className="font-semibold">{money(balance, inv.currency)}</div></div>
            </div>

            {mine.length > 0 && (
              <div className="rounded-xl border border-slate-100 divide-y divide-slate-100">
                {mine.map((p: any) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    <div>
                      <span className="font-mono text-xs font-bold text-violet-700">{p.rrr}</span>
                      <span className="ml-2 text-slate-600">{money(p.amount, inv.currency)}</span>
                      {p.status === 'rejected' && p.note ? <span className="ml-2 text-xs text-red-600">{p.note}</span> : null}
                    </div>
                    <span className={'px-2 py-0.5 rounded-full text-xs font-semibold ' + (PAY_STYLE[p.status] || PAY_STYLE.pending)}>{PAY_LABEL[p.status] || p.status}</span>
                  </div>
                ))}
              </div>
            )}

            {canPay && (
              <div className="pt-1">
                {!showPayForm[inv.id] ? (
                  <button onClick={() => setShowPayForm((prev) => ({ ...prev, [inv.id]: true }))} className={primaryBtn}>
                    Make Payment
                  </button>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="flex-1 min-w-[200px]">
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wider">RRR</label>
                        <input value={f.rrr} onChange={(e) => setField(inv.id, 'rrr', e.target.value)} placeholder="e.g. 300007775870" inputMode="numeric" className={inputCls} />
                      </div>
                      <div className="w-40">
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wider">Amount paid</label>
                        <input value={f.amount} onChange={(e) => setField(inv.id, 'amount', e.target.value)} placeholder={String(balance)} inputMode="decimal" className={inputCls} />
                      </div>
                      <button onClick={() => submit(inv)} disabled={busyId === inv.id} className={primaryBtn}>
                        {busyId === inv.id ? <Loader2 size={16} className="animate-spin" /> : null}Submit payment
                      </button>
                      <button onClick={() => { setShowPayForm((prev) => ({ ...prev, [inv.id]: false })); setForms((prev) => ({ ...prev, [inv.id]: { rrr: '', amount: '' } })) }} className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-all">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
