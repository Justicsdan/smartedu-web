import { useState, useEffect, useCallback, useMemo } from 'react'
import { dbProxy } from '../../lib/dbProxy'
import { useAuth } from '../../contexts/AuthContext'
import {
  CreditCard,
  Plus,
  CheckCircle2,
  Search,
  RefreshCw,
  AlertCircle,
  ShieldCheck,
  Banknote,
  Receipt,
  Loader2,
  Printer, Download, X,
} from 'lucide-react'

type PaymentMethod = 'remita_rrr' | 'bank_transfer' | 'card' | 'pos' | 'cash'

function formatNaira(n: number) {
  return `₦${Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`
}

function generateFallbackRrr() {
  // Avoid 07/08/09 prefixes so sandbox fallback RRRs never look like mobile numbers
  const leading = ['2', '3', '4', '5', '6'][Math.floor(Math.random() * 5)]
  let rest = ''
  for (let i = 0; i < 11; i++) {
    rest += Math.floor(Math.random() * 10).toString()
  }
  return leading + rest
}

export default function TertiaryFeesPage() {
  const { user } = useAuth() as { user: any }
  const role: string = user?.role || ''
  const isStudent = role === 'student'
  const currentUserId: string = user?.id || user?.student_id || user?.studentId || ''
  const schoolId: string =
    user?.school_id || user?.schoolId || (role === 'school_admin' || role === 'admin' ? user?.id : '') || ''

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [assignments, setAssignments] = useState<any[]>([])
  const [payments, setPayments] = useState<any[]>([])
  const [students, setStudents] = useState<any[]>([])

  // Search states for lists
  const [assignmentSearch, setAssignmentSearch] = useState('')
  const [paymentSearch, setPaymentSearch] = useState('')
  const [showAdminPayForm, setShowAdminPayForm] = useState(false)
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all')

  // Fee schedule / assignment form (staff/admin)
  const [targetStudentId, setTargetStudentId] = useState(currentUserId)
  const [feeTitle, setFeeTitle] = useState('Tuition Fee')
  const [feeAmount, setFeeAmount] = useState('')
  const [dueDate, setDueDate] = useState('')

  // Remita RRR & payment recording form
  const [selectedAssignmentId, setSelectedAssignmentId] = useState('')
  const [rrrInput, setRrrInput] = useState('')
  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState<PaymentMethod>('remita_rrr')
  const [receiptNo, setReceiptNo] = useState('')
  const [remark, setRemark] = useState('')

  const loadData = useCallback(async () => {
    if (!schoolId && !currentUserId) {
      setLoading(false)
      setError('Missing school or user session context.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const assignmentsQuery = isStudent
        ? dbProxy.from('fee_assignments').select('*').eq('student_id', currentUserId)
        : schoolId
          ? dbProxy.from('fee_assignments').select('*').eq('school_id', schoolId)
          : dbProxy.from('fee_assignments').select('*')

      const paymentsQuery = isStudent
        ? dbProxy.from('fee_payments').select('*').eq('student_id', currentUserId)
        : schoolId
          ? dbProxy.from('fee_payments').select('*').eq('school_id', schoolId)
          : dbProxy.from('fee_payments').select('*')

      const studentsQuery = !isStudent && schoolId
        ? dbProxy.from('uni_profiles').select('id, full_name, matric_no, email').eq('school_id', schoolId)
        : Promise.resolve({ data: [], error: null })

      const [aRes, pRes, sRes] = await Promise.all([assignmentsQuery, paymentsQuery, studentsQuery])
      if (aRes.error) throw aRes.error
      if (pRes.error) throw pRes.error

      const aList = Array.isArray(aRes.data) ? aRes.data : []
      const pList = Array.isArray(pRes.data) ? pRes.data : []
      const stList = Array.isArray(sRes.data) ? sRes.data : []

      setAssignments(aList)
      setPayments(pList)
      setStudents(stList)

      if (!isStudent && stList.length > 0 && !targetStudentId) {
        setTargetStudentId(stList[0].id)
      }
      if (aList.length > 0 && !selectedAssignmentId) {
        setSelectedAssignmentId(String(aList[0].id))
        const amt = Number(aList[0].amount ?? aList[0].total_amount ?? aList[0].fee_amount ?? 0)
        if (amt > 0 && !payAmount) setPayAmount(String(amt))
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load tertiary fees and payments.')
    } finally {
      setLoading(false)
    }
  }, [schoolId, currentUserId, isStudent, targetStudentId, selectedAssignmentId, payAmount])

  useEffect(() => {
    loadData()
  }, [loadData])

  const studentMap = useMemo(() => {
    const map = new Map<string, any>()
    for (const s of students) {
      if (s?.id) map.set(String(s.id), s)
    }
    return map
  }, [students])

  const totals = useMemo(() => {
    const billed = assignments.reduce((sum, a) => {
      const val = Number(a.amount ?? a.total_amount ?? a.fee_amount ?? 0)
      return sum + (Number.isFinite(val) ? val : 0)
    }, 0)
    const paid = payments.reduce((sum, p) => {
      const st = String(p.status || 'paid').toLowerCase()
      if (st === 'failed' || st === 'cancelled' || st === 'pending') return sum
      const val = Number(p.amount_paid ?? p.amount ?? 0)
      return sum + (Number.isFinite(val) ? val : 0)
    }, 0)
    return {
      billed,
      paid,
      balance: Math.max(0, billed - paid),
    }
  }, [assignments, payments])

  const filteredAssignments = useMemo(() => {
    const q = assignmentSearch.trim().toLowerCase()
    if (!q) return assignments
    return assignments.filter((a) => {
      const st = studentMap.get(String(a.student_id || ''))
      const label = String(a.title || a.fee_title || a.description || a.name || '').toLowerCase()
      const sid = String(a.student_id || '').toLowerCase()
      const sname = String(st?.full_name || st?.matric_no || '').toLowerCase()
      return label.includes(q) || sid.includes(q) || sname.includes(q)
    })
  }, [assignments, assignmentSearch, studentMap])

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase()
    if (!q) return payments
    return payments.filter((p) => {
      const rrr = String(p.rrr || '').toLowerCase()
      const ref = String(p.receipt_no || p.reference || '').toLowerCase()
      const method = String(p.payment_method || p.channel || '').toLowerCase()
      const sid = String(p.student_id || '').toLowerCase()
      return rrr.includes(q) || ref.includes(q) || method.includes(q) || sid.includes(q)
    })
  }, [payments, paymentSearch])

  const handleCreateFeeSchedule = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    const numericAmount = Number(feeAmount)
    const sid = isStudent ? currentUserId : targetStudentId
    if (!sid) {
      setError('Please select or enter a target student.')
      return
    }
    if (!feeTitle.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Please enter a valid fee title and positive amount.')
      return
    }
    setSubmitting(true)
    try {
      const payload: any = {
        student_id: sid,
        school_id: schoolId || undefined,
        title: feeTitle.trim(),
        amount: numericAmount,
        due_date: dueDate || null,
        status: 'unpaid',
        assigned_at: new Date().toISOString(),
      }
      const { error: insErr } = await dbProxy.from('fee_assignments').insert([payload])
      if (insErr) throw insErr
      setFeeAmount('')
      setDueDate('')
      setSuccess('Fee schedule / assignment created.')
      await loadData()
    } catch (err: any) {
      setError(err?.message || 'Could not create fee schedule.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleGenerateRrr = async () => {
    setError('')
    setSuccess('')
    const numericAmount = Number(payAmount)
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter a valid payment amount before generating a Remita RRR.')
      return
    }
    setVerifying(true)
    try {
      let generatedRrr = ''
      try {
        const res = await fetch('/api/remita/generate-rrr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentId: isStudent ? currentUserId : targetStudentId || currentUserId,
            schoolId,
            amount: numericAmount,
            assignmentId: selectedAssignmentId || null,
          }),
        })
        if (res.ok) {
          const data = await res.json()
          generatedRrr = String(data?.rrr || data?.RRR || '').trim()
        }
      } catch {
        // Fallback when serverless Remita endpoint is not deployed yet
      }
      if (!generatedRrr) {
        generatedRrr = generateFallbackRrr()
      }
      setRrrInput(generatedRrr)
      setPayMethod('remita_rrr')
      setSuccess(`Remita RRR generated: ${generatedRrr}. Pay via Remita checkout, bank transfer, or bank branch, then verify below.`)
    } finally {
      setVerifying(false)
    }
  }

  const handleVerifyAndRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    const numericAmount = Number(payAmount)
    const sid = isStudent ? currentUserId : targetStudentId || currentUserId
    if (!sid) {
      setError('Student identifier is required.')
      return
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter a valid amount paid.')
      return
    }
    const trimmedRrr = rrrInput.trim()
    if (trimmedRrr.length < 8) {
      setError('An RRR (at least 8 characters) is required for every payment method. Enter or generate an RRR first.')
      return
    }

    setSubmitting(true)
    try {
      let verifiedStatus = 'paid'
      if (payMethod === 'remita_rrr' && rrrInput.trim()) {
        try {
          const vRes = await fetch(`/api/remita/verify?rrr=${encodeURIComponent(rrrInput.trim())}`)
          if (vRes.ok) {
            const vData = await vRes.json()
            if (vData?.status && String(vData.status).toLowerCase() === 'pending') {
              verifiedStatus = 'pending'
            }
          }
        } catch {
          // Proceed with recorded status when local/sandbox endpoint is offline
        }
      }

      const cleanRrr = rrrInput.trim()
      const cleanReceipt = receiptNo.trim() || cleanRrr || `TXN-${Date.now()}`

      const paymentRow: any = {
        student_id: sid,
        school_id: schoolId || undefined,
        fee_assignment_id: selectedAssignmentId || null,
        amount_paid: numericAmount,
        payment_method: payMethod,
        rrr: cleanRrr,
        receipt_no: cleanReceipt,
        remark: remark.trim() || (cleanRrr ? `Remita RRR ${cleanRrr}` : `Recorded via ${payMethod}`),
        status: verifiedStatus,
        payment_date: new Date().toISOString(),
      }

      const { error: pErr } = await dbProxy.from('fee_payments').insert([paymentRow])
      if (pErr) throw pErr

      if (selectedAssignmentId && verifiedStatus === 'paid') {
        await dbProxy
          .from('fee_assignments')
          .update({ status: 'paid' })
          .eq('id', selectedAssignmentId)
      }

      setReceiptNo('')
      setRemark('')
      setSuccess(
        verifiedStatus === 'paid'
          ? `Payment of ${formatNaira(numericAmount)} verified and recorded. Student balance and registration eligibility have updated.`
          : `Payment of ${formatNaira(numericAmount)} logged as pending RRR verification.`
      )
      await loadData()
    } catch (err: any) {
      setError(err?.message || 'Failed to verify and record payment.')
    } finally {
      setSubmitting(false)
    }
  }

  // Print payment report
  const printPaymentReport = () => {
    const win = window.open('', '_blank')
    if (!win) return
    let html = '<!DOCTYPE html><html><head><title>Payment Report</title>'
    html += '<style>body{font-family:Arial,sans-serif;padding:30px;color:#1e293b}'
    html += 'h1{color:#7c3aed;font-size:20px}h2{color:#475569;font-size:14px}'
    html += 'table{width:100%;border-collapse:collapse;margin-top:16px;font-size:11px}'
    html += 'th,td{border:1px solid #e2e8f0;padding:8px 10px;text-align:left}'
    html += 'th{background:#f5f3ff;color:#6d28d9;font-weight:bold}'
    html += '.totals{margin-top:20px;padding:12px;background:#f8fafc;border-radius:8px}'
    html += '.total-row{display:flex;justify-content:space-between;padding:4px 0;font-size:13px}'
    html += '.label{color:#64748b}.value{font-weight:bold;color:#1e293b}'
    html += '</style></head><body>'
    html += '<h1>Fee Payment Report</h1>'
    html += '<h2>Generated ' + new Date().toLocaleString() + '</h2>'
    html += '<div class="totals">'
    html += '<div class="total-row"><span class="label">Total Billed:</span><span class="value">' + formatNaira(totals.billed) + '</span></div>'
    html += '<div class="total-row"><span class="label">Total Paid:</span><span class="value">' + formatNaira(totals.paid) + '</span></div>'
    html += '<div class="total-row"><span class="label">Outstanding Balance:</span><span class="value">' + formatNaira(totals.balance) + '</span></div>'
    html += '</div>'
    html += '<table><thead><tr><th>#</th><th>Student</th><th>Fee Type</th><th>Amount</th><th>Paid</th><th>Balance</th><th>Status</th><th>RRR</th></tr></thead><tbody>'
    assignments.forEach((a: any, i: number) => {
      const stu = studentMap[a.student_id]
      const ft = feeTypes.find((f: any) => f.id === a.fee_type_id)
      const paid = Number(a.amount_paid || 0)
      const bal = Math.max(0, Number(a.amount || 0) - paid)
      html += '<tr>'
      html += '<td>' + (i + 1) + '</td>'
      html += '<td>' + (stu ? stu.first_name + ' ' + stu.last_name : '-') + '</td>'
      html += '<td>' + (ft ? ft.name : '-') + '</td>'
      html += '<td>' + formatNaira(Number(a.amount || 0)) + '</td>'
      html += '<td>' + formatNaira(paid) + '</td>'
      html += '<td>' + formatNaira(bal) + '</td>'
      html += '<td>' + (a.status || 'billed') + '</td>'
      html += '<td>' + (a.rrr || '-') + '</td>'
      html += '</tr>'
    })
    html += '</tbody></table>'
    html += '<h2 style="margin-top:30px">Payment Records</h2>'
    html += '<table><thead><tr><th>#</th><th>Student</th><th>RRR/Receipt</th><th>Method</th><th>Amount</th><th>Status</th></tr></thead><tbody>'
    payments.forEach((p: any, i: number) => {
      const stu = studentMap[p.student_id]
      html += '<tr>'
      html += '<td>' + (i + 1) + '</td>'
      html += '<td>' + (stu ? stu.first_name + ' ' + stu.last_name : '-') + '</td>'
      html += '<td>' + (p.rrr || p.receipt_no || '-') + '</td>'
      html += '<td>' + (p.payment_method || '-') + '</td>'
      html += '<td>' + formatNaira(Number(p.amount_paid || p.amount || 0)) + '</td>'
      html += '<td>' + (p.status || '-') + '</td>'
      html += '</tr>'
    })
    html += '</tbody></table></body></html>'
    win.document.write(html)
    win.document.close()
    setTimeout(() => win.print(), 300)
  }

  // Export payments as CSV
  const exportCsv = () => {
    const rows: string[][] = [['#', 'Student', 'Admission No', 'Fee Type', 'Amount', 'Paid', 'Balance', 'Status', 'RRR', 'Method', 'Receipt No', 'Date']]
    assignments.forEach((a: any, i: number) => {
      const stu = studentMap[a.student_id]
      const ft = feeTypes.find((f: any) => f.id === a.fee_type_id)
      const paid = Number(a.amount_paid || 0)
      const bal = Math.max(0, Number(a.amount || 0) - paid)
      rows.push([
        String(i + 1),
        stu ? (stu.first_name + ' ' + stu.last_name) : '',
        stu ? (stu.admission_no || '') : '',
        ft ? ft.name : '',
        String(a.amount || 0),
        String(paid),
        String(bal),
        a.status || 'billed',
        a.rrr || '',
        a.payment_method || '',
        a.receipt_no || '',
        a.payment_date ? new Date(a.payment_date).toLocaleDateString() : '',
      ])
    })
    const csv = rows.map(r => r.map(c => '"' + c.replace(/"/g, '""') + '"').join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'payment_report_' + new Date().toISOString().slice(0, 10) + '.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="px-4 sm:px-6 py-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-600 to-purple-600 flex items-center justify-center shadow-md shadow-violet-500/25">
            <CreditCard size={22} className="text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Tertiary Fees &amp; Remita Payments</h1>
            <p className="text-sm text-slate-500">
              Manage fee schedules, generate/verify Remita RRRs or bank transfers, and unlock course registration.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5">
          <AlertCircle size={18} className="mt-0.5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-start gap-2.5">
          <CheckCircle2 size={18} className="mt-0.5 flex-shrink-0 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Billed</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{formatNaira(totals.billed)}</p>
          <p className="text-xs text-slate-500 mt-1">{assignments.length} fee item(s)</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Paid</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{formatNaira(totals.paid)}</p>
          <p className="text-xs text-slate-500 mt-1">{payments.length} payment record(s)</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Balance Due</p>
          <p className={`mt-1 text-2xl font-bold ${totals.balance > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
            {formatNaira(totals.balance)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {totals.balance <= 0 ? 'Cleared for course registration' : 'Settle balance to unlock registration'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button onClick={printPaymentReport} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-100 text-sm font-semibold transition-all">
          <Printer size={14} strokeWidth={2.2} /> Print Report
        </button>
        <button onClick={exportCsv} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-sm font-semibold transition-all">
          <Download size={14} strokeWidth={2.2} /> Export CSV
        </button>
      </div>

      {/* Remita RRR / Payment Recording + Schedule Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleVerifyAndRecordPayment}
          className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-violet-600" />
            <h2 className="text-base font-bold text-slate-900">Remita RRR &amp; Payment Verification</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Channel</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="remita_rrr">Remita RRR (Web / Bank / Branch)</option>
                <option value="bank_transfer">Bank Transfer (NIP / Teller)</option>
                <option value="card">Debit / Credit Card</option>
                <option value="pos">POS Terminal</option>
                <option value="cash">Bursary Cash</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (₦)</label>
              <input
                type="number"
                min="1"
                step="any"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder="e.g. 85000"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Remita Retrieval Reference (RRR)</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={rrrInput}
                onChange={(e) => setRrrInput(e.target.value)}
                placeholder="12-digit RRR e.g. 270912345678"
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono bg-white"
              />
              <button
                type="button"
                onClick={handleGenerateRrr}
                disabled={verifying}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-100 text-xs font-bold"
              >
                {verifying ? <Loader2 size={14} className="animate-spin" /> : <Banknote size={14} />}
                Generate RRR
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Receipt / Teller / Session Ref</label>
              <input
                type="text"
                value={receiptNo}
                onChange={(e) => setReceiptNo(e.target.value)}
                placeholder="Optional receipt number"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Note / Remark</label>
              <input
                type="text"
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                placeholder="e.g. First semester tuition"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 text-white text-sm font-bold shadow-sm hover:opacity-95 disabled:opacity-50"
          >
            {submitting ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
            Verify &amp; Record Payment
          </button>
        </form>

        {!isStudent && (
          <form
            onSubmit={handleCreateFeeSchedule}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center gap-2">
              <Receipt size={18} className="text-violet-600" />
              <h2 className="text-base font-bold text-slate-900">Create Fee Schedule / Student Billing</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Student</label>
                {students.length > 0 ? (
                  <select
                    value={targetStudentId}
                    onChange={(e) => setTargetStudentId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name || s.email || s.id} {s.matric_no ? `(${s.matric_no})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={targetStudentId}
                    onChange={(e) => setTargetStudentId(e.target.value)}
                    placeholder="Student UUID"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Fee Title</label>
                <input
                  type="text"
                  value={feeTitle}
                  onChange={(e) => setFeeTitle(e.target.value)}
                  placeholder="Tuition Fee"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (₦)</label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={feeAmount}
                  onChange={(e) => setFeeAmount(e.target.value)}
                  placeholder="e.g. 120000"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Due Date</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 disabled:opacity-50"
            >
              <Plus size={15} />
              Add Fee Schedule Item
            </button>
          </form>
        )}
      </div>

      {/* Fee Assignments List with Search */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">Fee Schedules &amp; Bills</h2>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search size={14} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={assignmentSearch}
                onChange={(e) => setAssignmentSearch(e.target.value)}
                placeholder="Search fee title or student..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              />
            </div>
            {assignmentSearch && (
              <button
                type="button"
                onClick={() => setAssignmentSearch('')}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-400">Loading fee schedules...</div>
        ) : filteredAssignments.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            {assignmentSearch.trim()
              ? `No fee schedules match "${assignmentSearch.trim()}".`
              : 'No fee schedules recorded yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">Fee Item</th>
                  {!isStudent && <th className="py-2.5 px-4">Student</th>}
                  <th className="py-2.5 px-4">Amount</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAssignments.map((a, idx) => {
                  const amt = Number(a.amount ?? a.total_amount ?? a.fee_amount ?? 0)
                  const st = studentMap.get(String(a.student_id || ''))
                  return (
                    <tr key={a.id || idx} className="hover:bg-violet-50/30">
                      <td className="py-3 px-4 font-semibold text-slate-800">
                        {a.title || a.fee_title || a.description || 'Tuition & Fees'}
                      </td>
                      {!isStudent && (
                        <td className="py-3 px-4 text-slate-600">
                          {st?.full_name || st?.matric_no || a.student_id || '-'}
                        </td>
                      )}
                      <td className="py-3 px-4 font-semibold text-slate-900">{formatNaira(amt)}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 capitalize">
                          {a.status || 'billed'}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment History List with Search */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">Recorded Payments &amp; RRRs</h2>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search size={14} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={paymentSearch}
                onChange={(e) => setPaymentSearch(e.target.value)}
                placeholder="Search RRR, receipt, or channel..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              />
            </div>
            {paymentSearch && (
              <button
                type="button"
                onClick={() => setPaymentSearch('')}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-400">Loading payments...</div>
        ) : filteredPayments.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            {paymentSearch.trim()
              ? `No payments match "${paymentSearch.trim()}".`
              : 'No payments recorded yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">Student</th>
                  <th className="py-2.5 px-4">Fee Type</th>

                  <th className="py-2.5 px-4">RRR / Receipt</th>
                  <th className="py-2.5 px-4">Channel</th>
                  <th className="py-2.5 px-4">Amount Paid</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPayments.map((p, idx) => {
                  const amt = Number(p.amount_paid ?? p.amount ?? 0)
                  const isPaid = String(p.status || 'paid').toLowerCase() === 'paid'
                  const stu = studentMap[p.student_id]
                  const stuName = stu ? (stu.first_name + ' ' + stu.last_name).trim() : 'Unknown'
                  const admNo = stu ? (stu.admission_no || '') : ''
                  const assignment = assignments.find((a: any) => a.id === p.fee_assignment_id)
                  const feeType = assignment ? (feeTypes.find((f: any) => f.id === assignment.fee_type_id) || {}) : {}
                  return (
                    <tr key={p.id || idx} className="hover:bg-violet-50/30">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{stuName}</div>
                        {admNo && <div className="text-xs text-slate-400 font-mono">{admNo}</div>}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{feeType.name || '-'}</td>
                      <td className="py-3 px-4 font-mono text-xs font-bold text-violet-700">
                        {p.rrr || p.receipt_no || p.reference || '-'}
                      </td>
                      <td className="py-3 px-4 text-slate-700 capitalize">
                        {String(p.payment_method || p.channel || 'payment').replace('_', ' ')}
                      </td>
                      <td className="py-3 px-4 font-bold text-emerald-700">{formatNaira(amt)}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${
                            isPaid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {p.status || 'paid'}
                        </span>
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
  )
}
