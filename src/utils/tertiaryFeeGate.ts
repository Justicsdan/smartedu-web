import { dbProxy } from '../lib/dbProxy'

export interface TertiaryFeeStatus {
  totalBilled: number
  totalPaid: number
  balance: number
  isCleared: boolean
  rrrs: string[]
  latestRrr: string | null
  hasRrr: boolean
}

export async function getTertiaryFeeStatus(
  studentId: string,
  schoolId: string
): Promise<TertiaryFeeStatus> {
  if (!studentId || !schoolId) {
    return { totalBilled: 0, totalPaid: 0, balance: 0, isCleared: true, rrrs: [], latestRrr: null, hasRrr: false }
  }

  const [aRes, pRes] = await Promise.all([
    dbProxy.from('fee_assignments').select('*').eq('student_id', studentId),
    dbProxy.from('fee_payments').select('*').eq('student_id', studentId),
  ])

  const assignments = Array.isArray(aRes.data) ? aRes.data : []
  const payments = Array.isArray(pRes.data) ? pRes.data : []

  const totalBilled = assignments.reduce((sum: number, a: any) => {
    const val = Number(a.amount ?? a.total_amount ?? a.fee_amount ?? 0)
    return sum + (Number.isFinite(val) ? val : 0)
  }, 0)

  const totalPaid = payments.reduce((sum: number, p: any) => {
    const status = String(p.status || 'paid').toLowerCase()
    if (status === 'failed' || status === 'cancelled' || status === 'pending') return sum
    const val = Number(p.amount_paid ?? p.amount ?? 0)
    return sum + (Number.isFinite(val) ? val : 0)
  }, 0)

  const balance = Math.max(0, totalBilled - totalPaid)
  const rrrs = Array.from(
    new Set(
      payments
        .map((p: any) => String(p.rrr || p.receipt_no || p.reference || '').trim())
        .filter(Boolean)
    )
  )

  // If tuition/fees have been assigned, require balance <= 0 to register courses
  const isCleared = totalBilled <= 0 || balance <= 0
  const latestRrr = rrrs.length > 0 ? rrrs[rrrs.length - 1] : null
  const hasRrr = rrrs.length > 0

  return { totalBilled, totalPaid, balance, isCleared, rrrs, latestRrr, hasRrr }
}


export function extractFeeRrrs(
  payments: Array<Record<string, any>> = [],
  assignments: Array<Record<string, any>> = [],
): { rrrs: string[]; latestRrr: string | null; hasRrr: boolean } {
  const seen = new Set<string>()
  const ordered: string[] = []
  const pushRrr = (raw: unknown) => {
    if (typeof raw !== 'string') return
    const cleaned = raw.trim()
    if (!cleaned || seen.has(cleaned)) return
    seen.add(cleaned)
    ordered.push(cleaned)
  }
  for (const p of payments || []) {
    pushRrr(p?.rrr ?? p?.remita_rrr ?? p?.remitaRrr)
  }
  for (const a of assignments || []) {
    pushRrr(a?.rrr ?? a?.remita_rrr ?? a?.latest_rrr)
  }
  return {
    rrrs: ordered,
    latestRrr: ordered.length > 0 ? ordered[ordered.length - 1] : null,
    hasRrr: ordered.length > 0,
  }
}
