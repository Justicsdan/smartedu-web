export function scopeCourses(user: any, courses: any[], departments: any[] = []) {
  if (user?.office === 'hod') {
    if (!user.department_id) return []
    return courses.filter((c) => c.department_id === user.department_id)
  }
  if (user?.office === 'dean') {
    if (!user.faculty_id) return []
    const deptIds = new Set(departments.filter((d) => d.faculty_id === user.faculty_id).map((d) => d.id))
    return courses.filter((c) => deptIds.has(c.department_id))
  }
  return courses
}
export function scopeProfiles(user: any, profiles: any[], departments: any[] = []) {
  if (user?.office === 'hod') {
    if (!user.department_id) return []
    return profiles.filter((p) => p.department_id === user.department_id)
  }
  if (user?.office === 'dean') {
    if (!user.faculty_id) return []
    const deptIds = new Set(departments.filter((d) => d.faculty_id === user.faculty_id).map((d) => d.id))
    return profiles.filter((p) => deptIds.has(p.department_id))
  }
  return profiles
}
