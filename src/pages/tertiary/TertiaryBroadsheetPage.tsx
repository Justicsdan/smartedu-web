import React, { useEffect, useMemo, useState } from 'react'
import { Printer, Search } from 'lucide-react'
import { dbProxy } from '../../lib/dbProxy'
import { scopeCourses, scopeProfiles } from '../../lib/officeScope'
import { useAuth } from '../../contexts/AuthContext'
import { computeProgrammeResult, type ProgrammeType } from '../../utils/tertiaryGrading'

interface Props {
  schoolId?: string
  schoolName?: string
}

interface StudentRow {
  id: string
  first_name: string
  middle_name?: string | null
  last_name: string
  admission_no?: string | null
  programme_type?: string | null
}

interface UniProfileRow {
  id: string
  student_id: string
  programme_id?: string | null
  matric_number?: string | null
  faculty?: string | null
  department?: string | null
  current_level?: number | null
  programme_type?: string | null
}

interface ProgrammeRow {
  id: string
  name: string
  code?: string | null
  award_type?: string | null
}

interface CourseRow {
  id: string
  course_code?: string | null
  course_title?: string | null
  credit_units?: number | null
  level?: number | null
  semester?: string | null
  semester_id?: string | null
  session?: string | null
  session_id?: string | null
}

interface ResultRow {
  id: string
  student_id: string
  course_id: string
  score?: number | null
  total_score?: number | null
  grade?: string | null
  grade_point?: number | null
  quality_points?: number | null
  programme_type?: string | null
  session?: string | null
  session_id?: string | null
  semester?: string | null
  semester_id?: string | null
}

function toArray<T>(val: unknown): T[] {
  if (Array.isArray(val)) return val as T[]
  if (val && typeof val === 'object') {
    const record = val as Record<string, unknown>
    if (Array.isArray(record.data)) return record.data as T[]
    if (Array.isArray(record.rows)) return record.rows as T[]
  }
  return []
}

function normalizeToken(val?: string | null): string {
  return typeof val === 'string' ? val.trim() : ''
}

function getCourseCode(c: CourseRow | undefined): string {
  return normalizeToken(c?.course_code) || 'COURSE'
}

function getCourseTitle(c: CourseRow | undefined): string {
  return normalizeToken(c?.course_title)
}

function getCreditUnits(c: CourseRow | undefined): number {
  const raw = c?.credit_units ?? 2
  const num = Number(raw)
  return Number.isFinite(num) && num > 0 ? num : 2
}

function resolveSemesterLabel(
  row: { semester?: string | null; semester_id?: string | null },
  semesterNameById?: Map<string, string>
): string {
  const direct = normalizeToken(row.semester)
  if (direct) return direct
  const sid = normalizeToken(row.semester_id)
  if (sid && semesterNameById?.has(sid)) return semesterNameById.get(sid)!
  return sid
}

function resolveSessionLabel(
  row: { session?: string | null; session_id?: string | null; semester_id?: string | null },
  semesterSessionById?: Map<string, string>
): string {
  const direct = normalizeToken(row.session) || normalizeToken(row.session_id)
  if (direct) return direct
  const sid = normalizeToken(row.semester_id)
  return sid && semesterSessionById?.has(sid) ? semesterSessionById.get(sid)! : ''
}

function getScoreValue(r: ResultRow): number | null {
  const raw = r.total_score ?? r.score
  if (raw === null || raw === undefined || raw === '') return null
  const num = Number(raw)
  return Number.isFinite(num) ? num : null
}

function scoreToGradeAndPoint(score: number): { grade: string; point: number } {
  if (score >= 70) return { grade: 'A', point: 5 }
  if (score >= 60) return { grade: 'B', point: 4 }
  if (score >= 50) return { grade: 'C', point: 3 }
  if (score >= 45) return { grade: 'D', point: 2 }
  if (score >= 40) return { grade: 'E', point: 1 }
  return { grade: 'F', point: 0 }
}

function computeRowMetrics(
  res: ResultRow,
  score: number,
  units: number,
  schoolType: string,
  programmeType?: string | null
): { grade: string; point: number; qualityPoints: number } {
  try {
    const computed = computeProgrammeResult({
      score,
      creditUnits: units,
      schoolType,
      programmeType: (programmeType || res.programme_type || 'degree') as ProgrammeType,
    })
    const grade = normalizeToken(res.grade) || computed.grade
    const point =
      res.grade_point !== null && res.grade_point !== undefined && Number.isFinite(Number(res.grade_point))
        ? Number(res.grade_point)
        : computed.gradePoint
    const qualityPoints =
      res.quality_points !== null && res.quality_points !== undefined && Number.isFinite(Number(res.quality_points))
        ? Number(res.quality_points)
        : computed.qualityPoints
    return { grade, point, qualityPoints }
  } catch {
    const fallback = scoreToGradeAndPoint(score)
    const point =
      res.grade_point !== null && res.grade_point !== undefined && Number.isFinite(Number(res.grade_point))
        ? Number(res.grade_point)
        : fallback.point
    return { grade: normalizeToken(res.grade) || fallback.grade, point, qualityPoints: point * units }
  }
}

export default function TertiaryBroadsheetPage({ schoolId: propSchoolId, schoolName }: Props) {
  const { user } = useAuth() as { user: any }
  const schoolId = propSchoolId || user?.school_id || user?.schoolId || user?.id || ''

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [students, setStudents] = useState<StudentRow[]>([])
  const [profiles, setProfiles] = useState<UniProfileRow[]>([])
  const [programmes, setProgrammes] = useState<ProgrammeRow[]>([])
  const [courses, setCourses] = useState<CourseRow[]>([])
  const [results, setResults] = useState<ResultRow[]>([])
  const [semesterNameById, setSemesterNameById] = useState<Map<string, string>>(() => new Map())
  const [semesterSessionById, setSemesterSessionById] = useState<Map<string, string>>(() => new Map())
  const [schoolType, setSchoolType] = useState<string>('university')

  const [departmentFilter, setDepartmentFilter] = useState('ALL')
  const [programmeFilter, setProgrammeFilter] = useState('ALL')
  const [levelFilter, setLevelFilter] = useState('ALL')
  const [sessionFilter, setSessionFilter] = useState('ALL')
  const [semesterFilter, setSemesterFilter] = useState('ALL')
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (!schoolId) {
      setLoading(false)
      return
    }
    let active = true

    const loadBroadsheetData = async () => {
      setLoading(true)
      setError('')
      try {
        const [stuRes, profRes, progRes, crsRes, resRows] = await Promise.all([
          dbProxy
            .from('students')
            .select('id, first_name, middle_name, last_name, admission_no, programme_type')
            .eq('school_id', schoolId)
            .order('last_name'),
          dbProxy
            .from('uni_profiles')
            .select('id, student_id, programme_id, matric_number, faculty, department, department_id, current_level, programme_type')
            .eq('school_id', schoolId),
          dbProxy
            .from('uni_programmes')
            .select('id, name, code, award_type')
            .eq('school_id', schoolId)
            .order('name'),
          dbProxy
            .from('uni_courses')
            .select('*')
            .eq('school_id', schoolId)
            .order('course_code'),
          dbProxy
            .from('uni_results')
            .select('*')
            .eq('school_id', schoolId),
        ])

        if (!active) return
        if (stuRes?.error) throw stuRes.error
        if (profRes?.error) throw profRes.error
        if (progRes?.error) throw progRes.error
        if (crsRes?.error) throw crsRes.error
        if (resRows?.error) throw resRows.error

        const safeStudents = toArray<StudentRow>(stuRes?.data)
        const safeProfiles = toArray<UniProfileRow>(profRes?.data)
        const safeProgrammes = toArray<ProgrammeRow>(progRes?.data)
        const safeCourses = toArray<CourseRow>(crsRes?.data).sort((a, b) =>
          getCourseCode(a).localeCompare(getCourseCode(b))
        )
        const safeResults = toArray<ResultRow>(resRows?.data)

        const deptRes: any = await dbProxy.from('uni_departments').select('*').eq('school_id', schoolId)
        const scopedProfiles = scopeProfiles(user, safeProfiles as any[], deptRes.data || [])
        const scopedStudentIds = new Set(scopedProfiles.map((x: any) => x.student_id))
        const isScoped = ['hod','dean'].includes(user?.office || '')
        setStudents(isScoped ? safeStudents.filter((x: any) => scopedStudentIds.has(x.id)) : safeStudents)
        setProfiles(scopedProfiles as any)
        setProgrammes(safeProgrammes)
        setCourses(scopeCourses(user, safeCourses as any[], deptRes.data || []) as any)
        setResults(isScoped ? safeResults.filter((x: any) => scopedStudentIds.has(x.student_id)) : safeResults)

        try {
          const [semRes, schRes] = await Promise.all([
            dbProxy.from('uni_semesters').select('*').eq('school_id', schoolId).order('is_current', { ascending: false }),
            dbProxy.from('schools').select('school_type').eq('id', schoolId),
          ])
          const safeSchools = toArray<Record<string, unknown>>(schRes?.data)
          if (!schRes?.error && safeSchools[0] && active) {
            setSchoolType(String(safeSchools[0].school_type || 'university'))
          }
          const safeSemesters = toArray<Record<string, unknown>>(semRes?.data)
          if (!semRes?.error && safeSemesters.length > 0 && active) {
            const nameMap = new Map<string, string>()
            const sessMap = new Map<string, string>()
            safeSemesters.forEach((s) => {
              const id = String(s?.id || '').trim()
              const label = String(
                s?.name || s?.title || s?.label || s?.semester_name || s?.semester || s?.id || ''
              ).trim()
              const sess = String(s?.session || s?.academic_session || s?.session_name || '').trim()
              if (id && label) nameMap.set(id, label)
              if (id && sess) sessMap.set(id, sess)
            })
            setSemesterNameById(nameMap)
            setSemesterSessionById(sessMap)
          }
        } catch {
          // Optional table fallback
        }
      } catch (err: any) {
        if (active) setError(err?.message || 'Failed to load result broadsheet data.')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadBroadsheetData()
    return () => {
      active = false
    }
  }, [schoolId])

  const safeStudents = toArray<StudentRow>(students)
  const safeProfiles = toArray<UniProfileRow>(profiles)
  const safeProgrammes = toArray<ProgrammeRow>(programmes)
  const safeCourses = toArray<CourseRow>(courses)
  const safeResults = toArray<ResultRow>(results)

  const profileByStudentId = useMemo(() => {
    const map = new Map<string, UniProfileRow>()
    safeProfiles.forEach((p) => {
      if (p?.student_id) map.set(p.student_id, p)
    })
    return map
  }, [safeProfiles])

  const programmeById = useMemo(() => {
    const map = new Map<string, ProgrammeRow>()
    safeProgrammes.forEach((pr) => {
      if (pr?.id) map.set(pr.id, pr)
    })
    return map
  }, [safeProgrammes])

  const courseById = useMemo(() => {
    const map = new Map<string, CourseRow>()
    safeCourses.forEach((c) => {
      if (c?.id) map.set(c.id, c)
    })
    return map
  }, [safeCourses])

  const departmentOptions = useMemo(() => {
    const set = new Set<string>()
    safeProfiles.forEach((p) => {
      const dept = normalizeToken(p?.department)
      if (dept) set.add(dept)
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [safeProfiles])

  const levelOptions = useMemo(() => {
    const set = new Set<number>()
    safeProfiles.forEach((p) => {
      if (p?.current_level) set.add(Number(p.current_level))
    })
    return Array.from(set).sort((a, b) => a - b)
  }, [safeProfiles])

  const sessionOptions = useMemo(() => {
    const set = new Set<string>()
    safeResults.forEach((r) => {
      const s = resolveSessionLabel(r, semesterSessionById) || resolveSessionLabel(courseById.get(r.course_id) || {}, semesterSessionById)
      if (s) set.add(s)
    })
    safeCourses.forEach((c) => {
      const s = resolveSessionLabel(c, semesterSessionById)
      if (s) set.add(s)
    })
    return Array.from(set).sort((a, b) => b.localeCompare(a))
  }, [safeResults, safeCourses, courseById, semesterSessionById])

  const semesterOptions = useMemo(() => {
    const set = new Set<string>()
    safeResults.forEach((r) => {
      const sem =
        resolveSemesterLabel(r, semesterNameById) ||
        resolveSemesterLabel(courseById.get(r.course_id) || {}, semesterNameById)
      if (sem) set.add(sem)
    })
    safeCourses.forEach((c) => {
      const sem = resolveSemesterLabel(c, semesterNameById)
      if (sem) set.add(sem)
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [safeResults, safeCourses, courseById, semesterNameById])

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase()
    return safeStudents.filter((s) => {
      const prof = profileByStudentId.get(s.id)
      const dept = normalizeToken(prof?.department)

      if (departmentFilter !== 'ALL' && dept !== departmentFilter) return false

      if (programmeFilter !== 'ALL') {
        if (programmeFilter === 'UNASSIGNED') {
          if (prof?.programme_id) return false
        } else if (prof?.programme_id !== programmeFilter) {
          return false
        }
      }

      if (levelFilter !== 'ALL' && Number(prof?.current_level || 0) !== Number(levelFilter)) {
        return false
      }

      if (!q) return true
      const fullName = `${s.first_name || ''} ${s.middle_name || ''} ${s.last_name || ''}`.toLowerCase()
      return (
        fullName.includes(q) ||
        (s.admission_no || '').toLowerCase().includes(q) ||
        (prof?.matric_number || '').toLowerCase().includes(q) ||
        dept.toLowerCase().includes(q)
      )
    })
  }, [safeStudents, profileByStudentId, departmentFilter, programmeFilter, levelFilter, search])

  const filteredStudentIds = useMemo(() => {
    return new Set(filteredStudents.map((s) => s.id))
  }, [filteredStudents])

  const periodFilteredResults = useMemo(() => {
    return safeResults.filter((r) => {
      if (!filteredStudentIds.has(r.student_id) || !r.course_id) return false
      const crs = courseById.get(r.course_id)
      const effectiveSession =
        resolveSessionLabel(r, semesterSessionById) || resolveSessionLabel(crs || {}, semesterSessionById)
      const effectiveSemester =
        resolveSemesterLabel(r, semesterNameById) || resolveSemesterLabel(crs || {}, semesterNameById)

      if (sessionFilter !== 'ALL' && effectiveSession !== sessionFilter) return false
      if (semesterFilter !== 'ALL' && effectiveSemester !== semesterFilter) return false
      return true
    })
  }, [safeResults, filteredStudentIds, courseById, sessionFilter, semesterFilter, semesterSessionById, semesterNameById])

  const visibleCourses = useMemo(() => {
    const courseIdsWithResults = new Set<string>()
    periodFilteredResults.forEach((r) => {
      courseIdsWithResults.add(r.course_id)
    })

    if (courseIdsWithResults.size > 0) {
      return safeCourses.filter((c) => courseIdsWithResults.has(c.id))
    }

    const hasPeriodFilter = sessionFilter !== 'ALL' || semesterFilter !== 'ALL'
    if (hasPeriodFilter) {
      return safeCourses.filter((c) => {
        const cSession = resolveSessionLabel(c, semesterSessionById)
        const cSemester = resolveSemesterLabel(c, semesterNameById)
        if (sessionFilter !== 'ALL' && cSession !== sessionFilter) return false
        if (semesterFilter !== 'ALL' && cSemester !== semesterFilter) return false
        return true
      })
    }

    return safeCourses
  }, [periodFilteredResults, safeCourses, sessionFilter, semesterFilter, semesterSessionById, semesterNameById])

  const studentPeriodResultMap = useMemo(() => {
    const outer = new Map<string, Map<string, ResultRow>>()
    periodFilteredResults.forEach((r) => {
      if (!outer.has(r.student_id)) outer.set(r.student_id, new Map())
      outer.get(r.student_id)!.set(r.course_id, r)
    })
    return outer
  }, [periodFilteredResults])

  const studentCumulativeStatsMap = useMemo(() => {
    const acc = new Map<string, { units: number; weightedPoints: number }>()
    safeResults.forEach((r) => {
      if (!filteredStudentIds.has(r.student_id) || !r.course_id) return
      const score = getScoreValue(r)
      if (score === null) return

      const crs = courseById.get(r.course_id)
      const units = getCreditUnits(crs)
      const prof = profileByStudentId.get(r.student_id)
      const metrics = computeRowMetrics(r, score, units, schoolType, prof?.programme_type)

      const prev = acc.get(r.student_id) || { units: 0, weightedPoints: 0 }
      prev.units += units
      prev.weightedPoints += metrics.qualityPoints
      acc.set(r.student_id, prev)
    })
    return acc
  }, [safeResults, filteredStudentIds, courseById, profileByStudentId, schoolType])

  const broadsheetRows = useMemo(() => {
    return filteredStudents.map((stu) => {
      const prof = profileByStudentId.get(stu.id)
      const prog = prof?.programme_id ? programmeById.get(prof.programme_id) : undefined
      const perCourse = studentPeriodResultMap.get(stu.id) || new Map<string, ResultRow>()

      let totalUnits = 0
      let totalWeightedPoints = 0
      let hasAnyResult = false

      const cells = visibleCourses.map((crs) => {
        const res = perCourse.get(crs.id)
        const score = res ? getScoreValue(res) : null
        const units = getCreditUnits(crs)

        if (score !== null && res) {
          hasAnyResult = true
          const metrics = computeRowMetrics(res, score, units, schoolType, prof?.programme_type)
          totalUnits += units
          totalWeightedPoints += metrics.qualityPoints
          return {
            courseId: crs.id,
            display: `${score} (${metrics.grade})`,
          }
        }

        return {
          courseId: crs.id,
          display: '—',
        }
      })

      const gpa = totalUnits > 0 ? (totalWeightedPoints / totalUnits).toFixed(2) : '—'
      const cumStats = studentCumulativeStatsMap.get(stu.id)
      const cgpa = cumStats && cumStats.units > 0 ? (cumStats.weightedPoints / cumStats.units).toFixed(2) : '—'

      return {
        student: stu,
        profile: prof,
        programmeName: prog ? `${prog.name}${prog.code ? ` (${prog.code})` : ''}` : 'Unassigned',
        cells,
        totalUnits,
        gpa,
        cgpa,
        hasAnyResult,
      }
    })
  }, [
    filteredStudents,
    profileByStudentId,
    programmeById,
    studentPeriodResultMap,
    visibleCourses,
    studentCumulativeStatsMap,
    schoolType,
  ])

  const selectedProgrammeLabel = useMemo(() => {
    if (programmeFilter === 'ALL') return 'All Programmes'
    if (programmeFilter === 'UNASSIGNED') return 'Unassigned Programme'
    const pr = programmeById.get(programmeFilter)
    return pr ? `${pr.name}${pr.code ? ` (${pr.code})` : ''}` : 'Selected Programme'
  }, [programmeFilter, programmeById])

  if (loading) {
    return <div className="p-6 text-sm text-slate-500">Loading result broadsheet…</div>
  }

  if (error) {
    return (
      <div className="p-6 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
        {error}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="hidden print:block p-4 border-b border-slate-300 text-xs text-slate-800 bg-white">
        <div className="text-base font-bold text-slate-900">
          {schoolName || 'Tertiary Institution'} — Result Broadsheet
        </div>
        <div className="mt-1">
          Department: <strong>{departmentFilter === 'ALL' ? 'All Departments' : departmentFilter}</strong> ·
          Programme: <strong>{selectedProgrammeLabel}</strong> ·
          Level: <strong>{levelFilter === 'ALL' ? 'All Levels' : `${levelFilter}L`}</strong> ·
          Session: <strong>{sessionFilter === 'ALL' ? 'All Sessions' : sessionFilter}</strong> ·
          Semester: <strong>{semesterFilter === 'ALL' ? 'All Semesters' : semesterFilter}</strong>
        </div>
        <div className="mt-0.5 text-slate-600">
          Printed: {new Date().toLocaleDateString()} · Students Shown: {broadsheetRows.length} · Courses: {visibleCourses.length}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Result Broadsheet</h2>
          <p className="text-xs text-slate-500">
            Filter student performance by session, semester, department, programme, or level and print a clean sheet.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            aria-label="Filter by session"
            className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Sessions</option>
            {sessionOptions.map((sess) => (
              <option key={sess} value={sess}>
                {sess}
              </option>
            ))}
          </select>

          <select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            aria-label="Filter by semester"
            className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Semesters</option>
            {semesterOptions.map((sem) => (
              <option key={sem} value={sem}>
                {sem}
              </option>
            ))}
          </select>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="Filter by department"
            className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Departments</option>
            {departmentOptions.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <select
            value={programmeFilter}
            onChange={(e) => setProgrammeFilter(e.target.value)}
            aria-label="Filter by programme"
            className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Programmes</option>
            <option value="UNASSIGNED">Unassigned Programme</option>
            {safeProgrammes.map((pr) => (
              <option key={pr.id} value={pr.id}>
                {pr.name}
                {pr.code ? ` (${pr.code})` : ''}
              </option>
            ))}
          </select>

          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            aria-label="Filter by level"
            className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Levels</option>
            {levelOptions.map((lvl) => (
              <option key={lvl} value={String(lvl)}>
                {lvl} Level
              </option>
            ))}
          </select>

          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, matric, dept…"
              className="pl-8 pr-3 py-2 rounded-lg bg-white border border-slate-200 text-xs text-slate-900 placeholder-slate-400 w-48 sm:w-56"
            />
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition"
          >
            <Printer size={14} />
            Print Broadsheet
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto print:border-0 print:rounded-none print:overflow-visible">
        {broadsheetRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No students match the current session, semester, department, programme, or search filters.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs print:text-[10px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                <th className="py-2.5 px-3 font-semibold print:p-1.5">#</th>
                <th className="py-2.5 px-3 font-semibold print:p-1.5">Student</th>
                <th className="py-2.5 px-3 font-semibold print:p-1.5">Matric / ID</th>
                <th className="py-2.5 px-3 font-semibold print:p-1.5">Department</th>
                <th className="py-2.5 px-3 font-semibold print:p-1.5">Programme</th>
                {visibleCourses.map((crs) => (
                  <th
                    key={crs.id}
                    title={`${getCourseCode(crs)} — ${getCourseTitle(crs)}`}
                    className="py-2.5 px-2.5 font-semibold text-center whitespace-nowrap print:p-1"
                  >
                    <div>{getCourseCode(crs)}</div>
                    <div className="text-[10px] font-normal text-slate-500">
                      {getCreditUnits(crs)}U
                    </div>
                  </th>
                ))}
                <th className="py-2.5 px-3 font-semibold text-center whitespace-nowrap print:p-1.5">
                  Units
                </th>
                <th className="py-2.5 px-3 font-semibold text-center whitespace-nowrap print:p-1.5">
                  GPA
                </th>
                <th className="py-2.5 px-3 font-semibold text-center whitespace-nowrap print:p-1.5">
                  CGPA
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {broadsheetRows.map((row, idx) => {
                const fullName = [
                  row.student.last_name,
                  row.student.first_name,
                  row.student.middle_name,
                ]
                  .filter(Boolean)
                  .join(' ')

                return (
                  <tr key={row.student.id} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 text-slate-500 print:p-1.5">{idx + 1}</td>
                    <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap print:p-1.5">
                      {fullName}
                    </td>
                    <td className="py-2 px-3 text-slate-600 whitespace-nowrap print:p-1.5">
                      {row.profile?.matric_number || row.student.admission_no || '—'}
                    </td>
                    <td className="py-2 px-3 text-slate-700 whitespace-nowrap print:p-1.5">
                      {row.profile?.department || '—'}
                    </td>
                    <td className="py-2 px-3 text-slate-700 whitespace-nowrap print:p-1.5">
                      {row.programmeName}
                    </td>
                    {row.cells.map((cell) => (
                      <td
                        key={cell.courseId}
                        className="py-2 px-2.5 text-center text-slate-800 whitespace-nowrap print:p-1"
                      >
                        {cell.display}
                      </td>
                    ))}
                    <td className="py-2 px-3 text-center font-medium text-slate-800 print:p-1.5">
                      {row.hasAnyResult ? row.totalUnits : '—'}
                    </td>
                    <td className="py-2 px-3 text-center font-bold text-slate-900 print:p-1.5">
                      {row.gpa}
                    </td>
                    <td className="py-2 px-3 text-center font-bold text-violet-900 print:p-1.5">
                      {row.cgpa}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
