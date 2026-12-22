import { apiConfig } from '../../lib/apiConfig'
import { useState, useEffect, useMemo } from "react"
import { dbProxy } from '../../lib/dbProxy'
import {
  UserPlus, X, Camera, User, GraduationCap as ClassIcon,
  Users, Info, Loader2,
} from 'lucide-react'

interface SchoolClass {
  id: string
  name: string
  section: string | null
  tier: string | null
}

const ANON_KEY = apiConfig.anonKey

const Field = ({
    label, value, onChange, placeholder, type = 'text', maxRows, required, suggestions, listId,
  }: {
    label: string
    value: string
    onChange: (v: string) => void
    placeholder?: string
    type?: string
    maxRows?: number
    required?: boolean
    suggestions?: string[]
    listId?: string
  }) => (
    <div>
      <label className="text-sm text-gray-600 font-medium">
        {label}{required && <span className="text-red-500"> *</span>}
      </label>
      {maxRows ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={maxRows}
          placeholder={placeholder}
          className="mt-1 w-full px-3 py-2.5 rounded-lg border border-gray-200 bg-white text-sm text-gray-900 focus:border-[#1A237E] focus:border-2 outline-none"
        />
      ) : (
        <>
          <input
            type={type}
            value={value}
            list={suggestions && suggestions.length ? listId : undefined}
            autoComplete="off"
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="mt-1 w-full h-11 px-3 py-2.5 rounded-lg border border-gray-200 bg-white text-sm text-gray-900 focus:border-[#1A237E] focus:border-2 outline-none"
          />
          {suggestions && suggestions.length ? (
            <datalist id={listId}>
              {suggestions.map((item) => <option key={item} value={item} />)}
            </datalist>
          ) : null}
        </>
      )}
    </div>
  )

const frequentValues = (rows: any[], key: string, limit = 30) => {
  const counts = new Map<string, { value: string; count: number; recent: number }>()
  rows.forEach((row, index) => {
    const value = String(row?.[key] || '').trim()
    if (!value) return
    const norm = value.toLowerCase()
    const old = counts.get(norm)
    if (old) old.count += 1
    else counts.set(norm, { value, count: 1, recent: index })
  })
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.recent - b.recent)
    .slice(0, limit)
    .map((x) => x.value)
}

const normalizeText = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ')
const normalizePhone = (value: string) => value.replace(/\D/g, '').replace(/^234/, '0')

const SectionHeader = ({
    title, icon: Icon, bg, color,
  }: {
    title: string
    icon: any
    bg: string
    color: string
  }) => (
    <div className="flex items-center gap-2.5 mb-3">
      <div className={'w-8 h-8 rounded-lg flex items-center justify-center ' + bg}>
        <Icon size={16} className={color} />
      </div>
      <h3 className="text-sm font-bold text-gray-700">{title}</h3>
    </div>
  )

export default function AddStudentModal({
  classes,
  schoolId,
  onClose,
  onSaved,
}: {
  classes: SchoolClass[]
  schoolId: string
  onClose: () => void
  onSaved: () => void
}) {
  const [passportUrl, setPassportUrl] = useState('')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<any[]>([])
  const [smartNote, setSmartNote] = useState('')
  const [admissionTouched, setAdmissionTouched] = useState(false)

  const [form, setForm] = useState({
    admission_no: '',
    first_name: '',
    last_name: '',
    middle_name: '',
    gender: '',
    date_of_birth: '',
    class_id: '',
    parent_name: '',
    parent_phone: '',
    parent_email: '',
    parent_occupation: '',
    home_address: '',
  })

  const setField = (key: string, value: string) => {
    if (key === 'admission_no') setAdmissionTouched(true)
    setForm((prev) => {
      const next = { ...prev, [key]: value }
      let match: any = null
      if (key === 'parent_phone' && normalizePhone(value).length >= 7) {
        match = history.find((row) => normalizePhone(String(row.parent_phone || '')) === normalizePhone(value))
      }
      if (key === 'parent_name' && normalizeText(value).length >= 5) {
        match = history.find((row) => normalizeText(String(row.parent_name || '')) === normalizeText(value))
      }
      if (match) {
        if (!next.parent_name) next.parent_name = match.parent_name || ''
        if (!next.parent_phone) next.parent_phone = match.parent_phone || ''
        if (!next.parent_email) next.parent_email = match.parent_email || ''
        if (!next.parent_occupation) next.parent_occupation = match.parent_occupation || ''
        if (!next.home_address) next.home_address = match.home_address || ''
        if (!next.last_name && match.last_name) next.last_name = match.last_name
        setTimeout(() => setSmartNote('Parent recognized from an earlier student record. Empty family details have been filled for you. Please confirm them.'), 0)
      }
      return next
    })
    setError(null)
  }

  useEffect(() => {
    let alive = true
    ;(async () => {
      const columns = 'first_name,last_name,middle_name,admission_no,class_id,parent_name,parent_phone,parent_email,parent_occupation,home_address,created_at'
      let res: any = await dbProxy.from('students').select(columns).eq('school_id', schoolId).order('created_at', { ascending: false }).limit(1000)
      if (res.error) {
        res = await dbProxy.from('students').select(columns.replace(',created_at', '')).eq('school_id', schoolId).limit(1000)
      }
      if (alive && !res.error) setHistory(res.data || [])
    })()
    return () => { alive = false }
  }, [schoolId])

  const suggestions = useMemo(() => ({
    first_name: frequentValues(history, 'first_name'),
    last_name: frequentValues(history, 'last_name'),
    middle_name: frequentValues(history, 'middle_name'),
    parent_name: frequentValues(history, 'parent_name'),
    parent_phone: frequentValues(history, 'parent_phone'),
    parent_email: frequentValues(history, 'parent_email'),
    parent_occupation: frequentValues(history, 'parent_occupation'),
  }), [history])

  const nextAdmissionNo = useMemo(() => {
    const parsed = history
      .map((row) => String(row.admission_no || '').trim().match(/^(.*?)(\d+)$/))
      .filter(Boolean) as RegExpMatchArray[]
    if (!parsed.length) return ''
    const prefix = parsed[0][1]
    const same = parsed.filter((m) => m[1] === prefix)
    const width = Math.max(...same.map((m) => m[2].length))
    const highest = Math.max(...same.map((m) => Number(m[2])))
    const candidate = prefix + String(highest + 1).padStart(width, '0')
    return history.some((row) => normalizeText(String(row.admission_no || '')) === normalizeText(candidate)) ? '' : candidate
  }, [history])

  useEffect(() => {
    if (!admissionTouched && !form.admission_no && nextAdmissionNo) {
      setForm((prev) => prev.admission_no ? prev : { ...prev, admission_no: nextAdmissionNo })
      setSmartNote('Admission number suggested from the school numbering pattern. You can change it.')
    }
  }, [nextAdmissionNo, admissionTouched, form.admission_no])

  const suggestedClass = useMemo(() => {
    const recent = history.slice(0, 80).filter((row) => row.class_id)
    if (!recent.length) return null
    const topId = frequentValues(recent, 'class_id', 1)[0]
    return classes.find((c) => c.id === topId) || null
  }, [history, classes])

  const duplicateAdmission = !!form.admission_no.trim() && history.some((row) =>
    normalizeText(String(row.admission_no || '')) === normalizeText(form.admission_no))
  const possibleDuplicate = !!form.first_name.trim() && !!form.last_name.trim() && history.some((row) =>
    normalizeText(String(row.first_name || '')) === normalizeText(form.first_name) &&
    normalizeText(String(row.last_name || '')) === normalizeText(form.last_name))

  const generatePin = () => String(Math.floor(1000 + Math.random() * 9000))
  const generatePassword = () => 'Stud@' + String(Math.floor(Math.random() * 1000000)).padStart(6, '0') + '!'
  const isTertiary = typeof window !== 'undefined' && window.location.pathname.startsWith('/dashboard/tertiary')

  const pickAndUploadPassport = async () => {
    if (uploading) return
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return
      setUploading(true)
      setError(null)
      try {
        const tempId = 'temp-' + Date.now()
        const ext = (file.name.split('.').pop() || 'jpg').toLowerCase()
        const timestamp = Date.now()
        const storagePath = 'students/' + tempId + '/' + timestamp + '.' + ext
        const mimeMap: Record<string, string> = {
          jpg: 'jpeg', jpeg: 'jpeg', png: 'png', gif: 'gif', webp: 'webp',
        }
        const mime = mimeMap[ext] || 'jpeg'

        const uploadUrl = apiConfig.storageUploadUrl('passports', storagePath)
        const res = await fetch(uploadUrl, {
          method: 'POST',
          headers: {
            apikey: ANON_KEY, Authorization: 'Bearer ' + ANON_KEY, 'x-auth-token': localStorage.getItem('smartedu_token') || '',
            'Content-Type': 'image/' + mime,
            'x-upsert': 'true',
          },
          body: file,
        })

        if (!res.ok) {
          const body = await res.text()
          throw new Error('Upload failed (' + res.status + '): ' + body)
        }

        const publicUrl = apiConfig.storagePublicUrl('passports', storagePath)
        setPassportUrl(publicUrl)
      } catch (e: any) {
        setError('Upload failed: ' + e.message)
      } finally {
        setUploading(false)
      }
    }
    input.click()
  }

  const save = async () => {
    if (saving) return

    if (!form.admission_no.trim()) { setError('Admission No is required'); return }
    if (!form.first_name.trim()) { setError('First Name is required'); return }
    if (!form.last_name.trim()) { setError('Last Name is required'); return }
    if (duplicateAdmission) { setError('This admission number already exists in this school'); return }

    setSaving(true)
    setError(null)
    try {
      const data: Record<string, any> = {
        school_id: schoolId,
        admission_no: form.admission_no.trim(),
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        middle_name: form.middle_name.trim() || null,
        gender: form.gender ? form.gender.toLowerCase() : null,
        date_of_birth: form.date_of_birth || null,
        class_id: form.class_id || null,
        parent_name: form.parent_name.trim() || null,
        parent_phone: form.parent_phone.trim() || null,
        parent_email: form.parent_email.trim() || null,
        parent_occupation: form.parent_occupation.trim() || null,
        home_address: form.home_address.trim() || null,
        passport_url: passportUrl || null,
        pin: isTertiary ? null : generatePin(),
        password: isTertiary ? generatePassword() : null,
        is_active: true,
        graduation_status: 'active',
      }

      const { data: inserted, error: err } = await dbProxy
        .from('students')
        .insert(data)
      if (err) throw err

      onSaved()
    } catch (e: any) {
      setError('Save failed: ' + e.message)
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-2xl max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6 pb-4">
          <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-4" />
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-50 flex items-center justify-center">
              <UserPlus size={22} className="text-[#1A237E]" />
            </div>
            <div className="flex-1">
              <h2 className="text-lg font-bold text-gray-900 tracking-tight">Add New Student</h2>
              <p className="text-[13px] text-gray-400">{isTertiary ? 'Password auto-generated on save' : 'PIN auto-generated on save'}</p>
            </div>
            <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600">
              <X size={22} />
            </button>
          </div>
        </div>

        <div className="border-t border-gray-200" />

        <div className="flex-1 overflow-y-auto p-6 pt-5">
          <div className="flex flex-col items-center mb-2">
            <div className="relative">
              <div className="w-[90px] h-[90px] rounded-full border-2 border-indigo-200 bg-gray-100 overflow-hidden flex items-center justify-center">
                {passportUrl ? (
                  <img
                    src={passportUrl + '?width=120&height=120'}
                    alt=""
                    className="w-full h-full object-cover"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                  />
                ) : (
                  <User size={36} className="text-gray-400" />
                )}
              </div>
              <button
                onClick={pickAndUploadPassport}
                disabled={uploading}
                className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#1A237E] border-2 border-white flex items-center justify-center disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 size={14} className="text-white animate-spin" />
                ) : (
                  <Camera size={14} className="text-white" />
                )}
              </button>
            </div>
            <button
              onClick={pickAndUploadPassport}
              disabled={uploading}
              className="mt-1 text-[12px] font-semibold text-[#1A237E] disabled:opacity-50"
            >
              {uploading ? 'Uploading...' : 'Upload Photo'}
            </button>
          </div>

          <div className="mt-4">
            <SectionHeader title="Personal Information" icon={User} bg="bg-blue-50" color="text-[#1A237E]" />
            <div className="grid grid-cols-2 gap-3 mb-3">
              <Field label="First Name" value={form.first_name} onChange={(v) => setField('first_name', v)} required suggestions={suggestions.first_name} listId="student-first-names" />
              <Field label="Last Name" value={form.last_name} onChange={(v) => setField('last_name', v)} required suggestions={suggestions.last_name} listId="student-last-names" />
            </div>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <Field label="Middle Name" value={form.middle_name} onChange={(v) => setField('middle_name', v)} suggestions={suggestions.middle_name} listId="student-middle-names" />
              <div>
                <label className="text-[13px] text-gray-600 font-medium">Gender</label>
                <select
                  value={form.gender}
                  onChange={(e) => setField('gender', e.target.value)}
                  className="mt-1 w-full h-11 px-3 py-2.5 rounded-lg border border-gray-200 bg-white text-sm text-gray-900 focus:border-[#1A237E] focus:border-2 outline-none"
                >
                  <option value="">Select gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <Field label="Date of Birth" type="date" value={form.date_of_birth} onChange={(v) => setField('date_of_birth', v)} />
              <Field label="Admission No" value={form.admission_no} onChange={(v) => setField('admission_no', v)} required placeholder="e.g. ADM001" />
            </div>
          </div>

          <div className="mt-5">
            <SectionHeader title="Class Assignment" icon={ClassIcon} bg="bg-purple-50" color="text-[#7B1FA2]" />
            <label className="text-[13px] text-gray-600 font-medium">Class</label>
            <select
              value={form.class_id}
              onChange={(e) => setField('class_id', e.target.value)}
              className="mt-1 w-full h-11 px-3 py-2.5 rounded-lg border border-gray-200 bg-white text-sm text-gray-900 focus:border-[#1A237E] focus:border-2 outline-none"
            >
              <option value="">Unassigned</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.section ? ' ' + c.section : ''}{c.tier ? ' [' + c.tier + ']' : ''}
                </option>
              ))}
            </select>
            {suggestedClass && form.class_id !== suggestedClass.id && (
              <button type="button" onClick={() => setField('class_id', suggestedClass.id)} className="mt-2 text-xs font-semibold text-purple-700 hover:underline">
                Use suggested class: {suggestedClass.name}{suggestedClass.section ? ' ' + suggestedClass.section : ''}
              </button>
            )}
          </div>

          <div className="mt-5">
            <SectionHeader title="Parent / Guardian" icon={Users} bg="bg-green-50" color="text-[#2E7D32]" />
            <div className="grid grid-cols-2 gap-3 mb-3">
              <Field label="Parent Name" value={form.parent_name} onChange={(v) => setField('parent_name', v)} suggestions={suggestions.parent_name} listId="student-parent-names" />
              <Field label="Parent Phone" value={form.parent_phone} onChange={(v) => setField('parent_phone', v)} suggestions={suggestions.parent_phone} listId="student-parent-phones" />
            </div>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <Field label="Parent Email" type="email" value={form.parent_email} onChange={(v) => setField('parent_email', v)} placeholder="email@example.com" suggestions={suggestions.parent_email} listId="student-parent-emails" />
              <Field label="Parent Occupation" value={form.parent_occupation} onChange={(v) => setField('parent_occupation', v)} suggestions={suggestions.parent_occupation} listId="student-parent-occupations" />
            </div>
          </div>

          <div className="mt-5">
            <SectionHeader title="Other Details" icon={Info} bg="bg-yellow-50" color="text-yellow-800" />
            <Field label="Home Address" value={form.home_address} onChange={(v) => setField('home_address', v)} maxRows={3} />
          </div>

          {smartNote && (
            <div className="mt-4 p-3 rounded-lg bg-blue-50 border border-blue-200 text-sm text-blue-800">
              {smartNote}
            </div>
          )}
          {duplicateAdmission && (
            <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              This admission number already exists in this school.
            </div>
          )}
          {!duplicateAdmission && possibleDuplicate && (
            <div className="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-800">
              A student with this first name and last name already exists. Please confirm this is not the same student.
            </div>
          )}
          {error && (
            <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700">
              {error}
            </div>
          )}
        </div>

        <div className="border-t border-gray-200 p-6 pt-3 flex gap-3">
          <button
            onClick={onClose}
            disabled={saving}
            className="flex-1 h-12 rounded-lg border border-gray-300 text-gray-600 font-semibold text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="flex-1 h-12 rounded-lg bg-[#1A237E] text-white font-semibold text-sm hover:bg-[#283593] disabled:bg-gray-200 disabled:text-gray-400 flex items-center justify-center"
          >
            {saving ? <Loader2 size={20} className="animate-spin" /> : 'Save Student'}
          </button>
        </div>
      </div>
    </div>
  )
}
