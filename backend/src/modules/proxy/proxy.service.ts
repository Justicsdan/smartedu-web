import { query } from '../../db/pool';
import { AppError, badRequest, forbidden } from '../../lib/errors';
import { JwtPayload } from '../../lib/jwt';

type Action = 'select' | 'insert' | 'update' | 'upsert' | 'delete' | 'rpc';
type Role = 'super_admin' | 'school_admin' | 'teacher' | 'student';
type Row = Record<string, unknown>;

interface Filter { column: string; op: string; value: unknown; }
export interface ProxyRequest {
  action: Action;
  table?: string;
  rpcName?: string;
  select?: string;
  filters?: Filter[];
  order?: { column: string; ascending?: boolean };
  limit?: number;
  range?: [number, number];
  single?: boolean | 'maybe';
  data?: unknown;
  rpcParams?: Record<string, unknown>;
  onConflict?: string;
}
export interface ProxyResult { status: number; data: unknown; }

const TABLE_COLUMNS: Record<string, string[]> = {
  academic_sessions: 'id,school_id,name,is_current,created_at,updated_at'.split(','),
  ace_pace_scores: 'id,school_id,student_id,subject_id,session_id,term_id,pace_no,pt_score,grade,recorded_by,created_at,updated_at'.split(','),
  ace_term_reports: 'id,school_id,student_id,class_id,session_id,term_id,day_in_term,teacher_comment,reading_progress,hacs_score,nce_score,total_score,is_published,published_at,published_by,created_at,updated_at,days_absent,reading_wpm,reading_composite,paces_completed,paces_avg,paces_total,principal_comment,supervisor_comment,reading_comprehension,habits_traits,alphabet_progress'.split(','),
  announcements: 'id,school_id,author_id,author_type,title,content,target_audience,class_id,attachment_url,is_pinned,is_published,published_at,expires_at,created_at,updated_at'.split(','),
  assignment_submissions: 'id,school_id,assignment_id,student_id,submission_text,attachment_url,score,grade,teacher_remark,submitted_at,graded_at,created_at,updated_at'.split(','),
  assignments: 'id,school_id,teacher_id,subject_id,class_id,session_id,term_id,title,description,due_date,total_marks,attachment_url,is_published,created_at,updated_at'.split(','),
  attendance: 'id,school_id,student_id,class_id,session_id,term_id,date,status,remark,recorded_by,created_at,updated_at'.split(','),
  audit_logs: 'id,school_id,user_id,user_type,action,table_name,record_id,old_data,new_data,ip_address,created_at'.split(','),
  cbt_attempts: 'id,school_id,exam_id,student_id,attempt_number,answers,score,total_marks,time_started,time_submitted,is_submitted,ip_address,created_at,updated_at'.split(','),
  cbt_exams: 'id,school_id,title,subject_id,class_id,duration_minutes,total_questions,pass_mark,is_active,start_time,end_time,instructions,shuffle_questions,show_result_immediately,allow_retake,max_attempts,created_by,created_at,updated_at,is_proctored,course_id'.split(','),
  cbt_questions: 'id,school_id,exam_id,question_text,option_a,option_b,option_c,option_d,correct_option,explanation,marks,question_order,image_url,created_at,updated_at,time_allocation,question_type,correct_answer,accepted_answers,case_sensitive'.split(','),
  class_subjects: 'id,school_id,class_id,subject_id,is_compulsory,created_at,updated_at,teacher_id'.split(','),
  classes: 'id,school_id,name,section,student_count,class_teacher_id,class_level,created_at,updated_at,tier,assessment_types,next_class_id,curriculum'.split(','),
  complaints: 'id,school_id,student_id,subject,category,description,status,priority,attachment_url,resolved_by,resolution_note,created_at,updated_at'.split(','),
  fee_assignments: 'id,school_id,student_id,fee_type_id,session_id,term_id,amount_owed,amount_paid,status,due_date,assigned_by,assigned_at,updated_at'.split(','),
  fee_payments: 'id,school_id,student_id,fee_type_id,session_id,term_id,amount_paid,payment_method,payment_date,receipt_no,reference_no,recorded_by,remark,created_at,updated_at,fee_assignment_id'.split(','),
  fee_types: 'id,school_id,name,amount,description,is_active,is_compulsory,frequency,currency_code,created_at,updated_at'.split(','),
  higher_institution_settings: 'id,school_id,grading_scale,program_type,certification_name,max_level,custom_grades,created_at,updated_at'.split(','),
  lesson_plans: 'id,school_id,teacher_id,subject_id,class_id,session_id,term_id,week_number,title,objectives,activities,materials,assessment,notes,status,admin_comment,reviewed_by,reviewed_at,attachment_url,submitted_at,created_at,updated_at'.split(','),
  live_classes: 'id,school_id,teacher_id,class_id,subject_id,room_name,status,started_at,ended_at,scheduled_at,audience,course_id,duration_minutes,join_url,instructions'.split(','),
  school_settings: 'id,school_id,exam_template,current_session,current_term,grading_system,assessment_types,subject_max_score,show_position,show_grade_only,date_format,timezone,locale,currency_code,currency_symbol,principal_name,result_orientation,result_paper_size,logo_position,show_student_passport_on_result,show_school_stamp,show_barcode,result_header_text,result_footer_text,show_teacher_comment,show_principal_comment,show_conduct,show_attendance_summary,show_grading_key,show_cumulative,auto_compute_positions,pass_mark,promote_threshold,primary_color,secondary_color,accent_color,text_color,header_bg_color,header_text_color,font_family,result_watermark_text,created_at,updated_at,grading_system_jss,grading_system_primary,assessment_types_jss,assessment_types_primary,grading_standard,behavioral_labels,curriculum_mode'.split(','),
  schools: 'id,name,location,logo_url,motto,address,official_phone,official_email,website,principal_signature_url,school_stamp_url,whatsapp,school_type,is_active,deactivated_at,inactive_reason,subscription_plan,subscription_status,trial_ends_at,subscription_expires_at,max_students,max_teachers,admin_username,admin_password,last_login,created_at,updated_at,school_code,primary_color,secondary_color,accent_color'.split(','),
  score_locks: 'id,school_id,class_id,session_id,term_id,is_locked,locked_by,locked_at,created_at,updated_at'.split(','),
  scores: 'id,school_id,student_id,class_id,subject_id,session_id,term_id,scores_json,total,grade,position,position_out_of,recorded_by,updated_by,created_at,updated_at'.split(','),
  student_behavioural_ratings: 'id,school_id,student_id,class_id,session_id,term_id,punctuality,relationship_with_others,attendance_in_class,games_sports,attentiveness_in_class,handling_tools_lab_workshops,carrying_out_assignments,participation_in_school_activities,neatness,honesty,self_control,recorded_by,created_at,updated_at'.split(','),
  student_term_summaries: 'id,school_id,student_id,class_id,session_id,term_id,total_score,subjects_taken,average_score,grade,position,position_out_of,days_present,days_absent,is_published,published_at,published_by,created_at,updated_at'.split(','),
  students: 'id,school_id,class_id,auth_user_id,admission_no,first_name,last_name,middle_name,gender,date_of_birth,school_level,admission_session,admission_mode,class_admission_year,sport_team,club_society,passport_url,parent_phone,parent_name,parent_email,parent_occupation,home_address,pin,password,is_active,graduation_status,last_login,created_at,updated_at,programme_type'.split(','),
  subjects: 'id,school_id,name,code,is_elective,description,created_at,updated_at'.split(','),
  super_admins: 'id,auth_user_id,username,password,name,is_active,last_login,created_at,updated_at'.split(','),
  teachers: 'id,school_id,auth_user_id,first_name,last_name,gender,email,phone,staff_id,username,password,home_address,department,qualification,passport_url,is_active,last_login,created_at,updated_at,department_id,office,faculty_id'.split(','),
  term_comments: 'id,school_id,student_id,session_id,term_id,class_id,teacher_comment,principal_comment,conduct,attitude,interest,attendance_remark,created_at,updated_at'.split(','),
  terms: 'id,school_id,session_id,name,is_current,term_start_date,term_end_date,created_at,updated_at'.split(','),
  uni_course_lecturers: 'id,school_id,course_id,lecturer_id,semester_id,assigned_at'.split(','),
  uni_courses: 'id,school_id,course_code,course_title,credit_units,level,semester_type,created_at,programme_type,programme_id,lecturer_id,department_id'.split(','),
  uni_departments: 'id,school_id,faculty_id,name,created_at'.split(','),
  uni_enrollments: 'id,school_id,student_id,course_id,session_id,semester_id,status,created_at'.split(','),
  uni_faculties: 'id,school_id,name,created_at'.split(','),
  uni_fee_invoices: 'id,school_id,student_id,semester_id,title,amount,amount_paid,currency,due_date,status,created_at,updated_at'.split(','),
  uni_fee_payments: 'id,school_id,invoice_id,student_id,provider,rrr,amount,status,submitted_at,verified_at,note'.split(','),
  uni_payment_methods: 'id,school_id,code,label,reference_label,reference_hint,reference_pattern,instructions,is_enabled,sort_order,created_at'.split(','),
  uni_profiles: 'id,school_id,student_id,matric_number,faculty,department,current_level,created_at,programme_type,programme_id,entry_mode,department_id'.split(','),
  uni_programmes: 'id,school_id,name,code,award_type,duration_years,max_level,is_active,created_at,updated_at,calendar_type,credit_system,repeat_policy,grading,classification,assessment_weights,department_id,min_credit_units,max_credit_units'.split(','),
  uni_results: 'id,school_id,student_id,course_id,enrollment_id,session_id,semester_id,ca_score,exam_score,total_score,grade,grade_point,quality_points,remark,created_at,recorded_by,is_published,published_at,updated_at,programme_type,assessment_source'.split(','),
  uni_office_records: 'id,school_id,office,student_name,reference,details,amount,status,meta,created_by,created_at,updated_at'.split(','),
  uni_semesters: 'id,school_id,name,session_name,semester_type,is_current,start_date,end_date,created_at,updated_at,registration_open'.split(','),
};

const SCHOOL_SCOPED = new Set(['uni_semesters','uni_courses','uni_enrollments','uni_course_lecturers','uni_results','uni_profiles','higher_institution_settings','uni_programmes','uni_faculties','uni_departments','uni_fee_invoices','uni_fee_payments','uni_payment_methods','live_classes','students','teachers','classes','subjects','class_subjects','lesson_plans','scores','assignments','attendance','student_term_summaries','term_comments','student_behavioural_ratings','academic_sessions','terms','school_settings','audit_logs','announcements','complaints','assignment_submissions','score_locks','fee_types','fee_payments','fee_assignments','cbt_exams','cbt_questions','cbt_attempts','ace_pace_scores','ace_term_reports','uni_office_records']);
const STUDENT_OWNED = new Set(['fee_payments','uni_fee_invoices','uni_fee_payments','uni_enrollments','uni_results','uni_profiles','scores','student_term_summaries','term_comments','student_behavioural_ratings','attendance','cbt_attempts','ace_pace_scores','ace_term_reports','fee_assignments','complaints','assignment_submissions']);

const WHITELIST: Record<Role, Record<string, Action[]>> = {
  super_admin: {
    schools: ['select','insert','update','delete'], super_admins: ['select','insert','update'],
    students: ['select','insert','update','delete'], teachers: ['select','insert','update','delete'],
    classes: ['select','insert','update','delete'], subjects: ['select','insert','update','delete'],
    class_subjects: ['select','insert','update','delete'], scores: ['select','insert','update','delete'],
    assignments: ['select','insert','update','delete'], attendance: ['select','insert','update','delete'],
    student_term_summaries: ['select','insert','update','delete'], term_comments: ['select','insert','update'],
    student_behavioural_ratings: ['select','insert','update'], academic_sessions: ['select','insert','update','delete'],
    terms: ['select','insert','update','delete'], school_settings: ['select','insert','update'],
    audit_logs: ['select','insert'], fee_types: ['select','insert','update','delete'],
    fee_payments: ['select','insert','update'], fee_assignments: ['select','insert','update','delete'],
    ace_pace_scores: ['select','insert','update','delete'], ace_term_reports: ['select','insert','update','delete'],
    announcements: ['select','insert','update','delete'], assignment_submissions: ['select','insert','update','delete'],
    lesson_plans: ['select','insert','update','delete'],
  },
  school_admin: {
    uni_semesters: ['select','insert','update','delete'], uni_courses: ['select','insert','update','delete'],
    uni_enrollments: ['select','insert','update','delete'], uni_course_lecturers: ['select','insert','update','delete'],
    uni_results: ['select','insert','update','delete'], uni_profiles: ['select','insert','update','delete'],
    higher_institution_settings: ['select','insert','update'], uni_programmes: ['select','insert','update','delete'],
    uni_faculties: ['select','insert','update','delete'], uni_departments: ['select','insert','update','delete'],
    uni_fee_invoices: ['select','delete'], uni_payment_methods: ['select','insert','update','delete'],
    uni_fee_payments: ['select'], live_classes: ['select','insert','update','delete'],
    schools: ['select','update'], students: ['select','insert','update'], teachers: ['select','insert','update'],
    classes: ['select','insert','update'], subjects: ['select','insert','update'],
    class_subjects: ['select','insert','update','delete'], scores: ['select','insert','update','delete'],
    assignments: ['select','insert','update','delete'], attendance: ['select','insert','update'],
    student_term_summaries: ['select','insert','update','delete'], term_comments: ['select','insert','update'],
    student_behavioural_ratings: ['select','insert','update'], academic_sessions: ['select','insert','update'],
    terms: ['select','insert','update','delete'], school_settings: ['select','insert','update'],
    audit_logs: ['select','insert'], fee_types: ['select','insert','update','delete'],
    fee_payments: ['select','insert','update'], fee_assignments: ['select','insert','update','delete'],
    announcements: ['select','insert','update','delete'], complaints: ['select','insert','update'],
    score_locks: ['select','insert','update'], cbt_exams: ['select','insert','update','delete'],
    ace_pace_scores: ['select','insert','update','delete'], ace_term_reports: ['select','insert','update','delete'],
    cbt_questions: ['select','insert','update','delete'], cbt_attempts: ['select','insert','update','delete'],
    lesson_plans: ['select','insert','update','delete'], uni_office_records: ['select','insert','update','delete'],
  },
  teacher: {
    uni_courses: ['select'], uni_semesters: ['select'], uni_programmes: ['select'],
    live_classes: ['select','insert','update','delete'], students: ['select'], classes: ['select'],
    subjects: ['select'], class_subjects: ['select'], schools: ['select','update'],
    scores: ['select','insert','update'], assignments: ['select','insert','update','delete'],
    attendance: ['select','insert','update'], student_term_summaries: ['select','insert','update','delete'],
    term_comments: ['select','insert','update'], student_behavioural_ratings: ['select','insert'],
    academic_sessions: ['select'], terms: ['select'], school_settings: ['select'],
    cbt_exams: ['select','insert','update','delete'], cbt_questions: ['select','insert','update','delete'],
    cbt_attempts: ['select','insert','delete'], score_locks: ['select'], fee_payments: ['select'],
    fee_assignments: ['select'], fee_types: ['select'], complaints: ['select','insert'],
    assignment_submissions: ['select','insert'], ace_pace_scores: ['select','insert','update'],
    ace_term_reports: ['select','insert','update'], lesson_plans: ['select','insert','update','delete'],
    uni_course_lecturers: ['select'], uni_enrollments: ['select'], uni_profiles: ['select'],
    uni_results: ['select','insert','update'], uni_departments: ['select'], uni_faculties: ['select'],
    announcements: ['select','insert','update'], teachers: ['select'],
    uni_fee_invoices: ['select','insert','update'], uni_fee_payments: ['select','insert','update'],
    uni_office_records: ['select','insert','update'], higher_institution_settings: ['select'],
  },
  student: {
    uni_fee_invoices: ['select'], uni_payment_methods: ['select'], uni_fee_payments: ['select'],
    uni_semesters: ['select'], uni_courses: ['select'], uni_programmes: ['select'],
    uni_enrollments: ['select'], uni_results: ['select'], uni_profiles: ['select'],
    live_classes: ['select'], classes: ['select'], subjects: ['select'], class_subjects: ['select'],
    schools: ['select','update'], students: ['select'], teachers: ['select'], scores: ['select'],
    assignments: ['select'], attendance: ['select'],
    student_term_summaries: ['select','insert','update','delete'], term_comments: ['select','insert','update'],
    student_behavioural_ratings: ['select','insert'], academic_sessions: ['select'], terms: ['select'],
    school_settings: ['select'], cbt_exams: ['select','insert','update','delete'],
    cbt_questions: ['select','insert','update','delete'], cbt_attempts: ['select','insert','delete'],
    score_locks: ['select'], fee_payments: ['select'], fee_assignments: ['select'], fee_types: ['select'],
    complaints: ['select','insert'], assignment_submissions: ['select','insert'],
    ace_pace_scores: ['select'], ace_term_reports: ['select'], announcements: ['select'],
    higher_institution_settings: ['select'],
  },
};

const RPC_WHITELIST: Record<Role, string[]> = {
  school_admin: ['compute_term_summaries','get_student_credentials','get_teacher_credentials','create_fee_invoices','review_fee_payment','record_fee_payment'],
  super_admin: ['compute_term_summaries'],
  teacher: [],
  student: ['get_cbt_questions','score_cbt_attempt','register_courses','submit_fee_payment','change_student_pin'],
};

const RPC_ARGS: Record<string, string[]> = {
  compute_term_summaries: ['p_school_id','p_class_id','p_session_id','p_term_id'],
  get_student_credentials: ['p_school_id'],
  get_teacher_credentials: ['p_school_id'],
  create_fee_invoices: ['p_school_id','p_title','p_amount','p_semester_id','p_due_date','p_programme_id','p_department_id','p_level'],
  review_fee_payment: ['p_school_id','p_payment_id','p_action','p_amount','p_note'],
  record_fee_payment: ['p_school_id','p_invoice_id','p_method','p_reference','p_amount','p_note'],
  register_courses: ['p_school_id','p_student_id','p_semester_id','p_course_ids'],
  submit_fee_payment: ['p_school_id','p_student_id','p_invoice_id','p_rrr','p_amount','p_provider'],
  change_student_pin: ['student_id_param','old_pin','new_pin'],
};
const RPC_TABLE = new Set(['get_student_credentials','get_teacher_credentials']);
const RPC_CREDENTIAL = new Set(['get_student_credentials','get_teacher_credentials']);

function ident(value: string): string { return '"' + value.replace(/"/g, '""') + '"'; }
function isRecord(value: unknown): value is Row { return Boolean(value) && typeof value === 'object' && !Array.isArray(value); }
function roleOf(payload: JwtPayload): Role {
  const role = String(payload.role ?? '');
  if (role !== 'super_admin' && role !== 'school_admin' && role !== 'teacher' && role !== 'student') throw forbidden('Unknown role: ' + role);
  return role;
}
function stripSensitive(data: unknown): unknown {
  if (data instanceof Date) return data.toISOString();
  if (Array.isArray(data)) return data.map(stripSensitive);
  if (isRecord(data)) {
    const out: Row = {};
    for (const [key, value] of Object.entries(data)) {
      if (key === 'pin' || key === 'password' || key === 'admin_password') continue;
      out[key] = stripSensitive(value);
    }
    return out;
  }
  return data;
}
function columnsOf(table: string): string[] {
  const cols = TABLE_COLUMNS[table];
  if (!cols) throw badRequest('Unknown table: ' + table);
  return cols;
}
function assertColumn(table: string, column: string): void {
  if (!columnsOf(table).includes(column)) throw badRequest('Unknown column ' + column + ' on ' + table);
}
function splitTopLevel(value: string): string[] {
  const parts: string[] = []; let depth = 0; let start = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === '(') depth++;
    if (value[i] === ')') depth--;
    if (value[i] === ',' && depth === 0) { parts.push(value.slice(start, i).trim()); start = i + 1; }
  }
  parts.push(value.slice(start).trim());
  return parts.filter(Boolean);
}
function selectSql(table: string, select?: string): string {
  const raw = (select ?? '*').trim();
  if (!raw || raw === '*') return '*';
  return splitTopLevel(raw).map((part) => {
    if (part === '*') return '*';
    const embedded = part.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\(\s*([^)]*)\)$/);
    if (embedded) {
      const [, alias, fk, inner] = embedded;
      if (table !== 'scores' || fk !== 'subject_id') throw badRequest('Unsupported embedded select: ' + part);
      const innerCols = splitTopLevel(inner);
      innerCols.forEach((col) => assertColumn('subjects', col));
      const pairs = innerCols.map((col) => "'" + col + "', s." + ident(col)).join(', ');
      return '(select jsonb_build_object(' + pairs + ') from public.subjects s where s.id = ' + ident(table) + '.' + ident(fk) + ') as ' + ident(alias);
    }
    const aliasMatch = part.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*([a-zA-Z_][a-zA-Z0-9_]*)$/);
    if (aliasMatch) { assertColumn(table, aliasMatch[2]); return ident(aliasMatch[2]) + ' as ' + ident(aliasMatch[1]); }
    assertColumn(table, part);
    return ident(part);
  }).join(', ');
}
function autoFilters(payload: JwtPayload, role: Role, table: string): Filter[] {
  const filters: Filter[] = [];
  const schoolId = String(payload.school_id ?? '');
  const sub = String(payload.sub ?? '');
  if (role === 'super_admin') return filters;
  if (schoolId) {
    if (table === 'schools') filters.push({ column: 'id', op: 'eq', value: schoolId });
    else if (SCHOOL_SCOPED.has(table)) filters.push({ column: 'school_id', op: 'eq', value: schoolId });
  }
  if (role === 'student') {
    if (table === 'students') filters.push({ column: 'id', op: 'eq', value: sub });
    else if (STUDENT_OWNED.has(table)) filters.push({ column: 'student_id', op: 'eq', value: sub });
    if (table === 'uni_results') filters.push({ column: 'is_published', op: 'eq', value: true });
  }
  return filters;
}
function whereSql(table: string, filters: Filter[], params: unknown[]): string {
  if (!filters.length) return '';
  const clauses = filters.map((filter) => {
    assertColumn(table, filter.column);
    const col = ident(filter.column);
    const push = (value: unknown) => { params.push(value); return '$' + params.length; };
    switch (filter.op) {
      case 'eq': return filter.value === null ? col + ' is null' : col + ' = ' + push(filter.value);
      case 'neq': return filter.value === null ? col + ' is not null' : col + ' is distinct from ' + push(filter.value);
      case 'gt': return col + ' > ' + push(filter.value);
      case 'gte': return col + ' >= ' + push(filter.value);
      case 'lt': return col + ' < ' + push(filter.value);
      case 'lte': return col + ' <= ' + push(filter.value);
      case 'in': {
        if (!Array.isArray(filter.value)) throw badRequest('in filter value must be an array');
        if (!filter.value.length) return 'false';
        return col + ' in (' + filter.value.map(push).join(', ') + ')';
      }
      case 'not_in': {
        if (!Array.isArray(filter.value)) throw badRequest('not_in filter value must be an array');
        if (!filter.value.length) return 'true';
        return col + ' not in (' + filter.value.map(push).join(', ') + ')';
      }
      case 'is': return filter.value === null ? col + ' is null' : col + ' is ' + push(filter.value);
      case 'is_not': return filter.value === null ? col + ' is not null' : col + ' is not ' + push(filter.value);
      case 'like': return col + ' like ' + push(filter.value);
      case 'ilike': return col + ' ilike ' + push(filter.value);
      case 'not_like': return col + ' not like ' + push(filter.value);
      case 'not_ilike': return col + ' not ilike ' + push(filter.value);
      default: throw badRequest('Unknown filter operator: ' + filter.op);
    }
  });
  return ' where ' + clauses.join(' and ');
}
function shapeRows(rows: Row[], single?: boolean | 'maybe'): unknown {
  const clean = stripSensitive(rows) as Row[];
  if (single === true) {
    if (clean.length !== 1) throw badRequest('JSON object requested, multiple (or no) rows returned');
    return clean[0];
  }
  if (single === 'maybe') {
    if (clean.length > 1) throw badRequest('JSON object requested, multiple rows returned');
    return clean[0] ?? null;
  }
  return clean;
}
function normalizeRows(data: unknown): Row[] {
  if (Array.isArray(data)) {
    if (!data.length) throw badRequest('Data array must not be empty');
    if (!data.every(isRecord)) throw badRequest('Data rows must be objects');
    return data.map((row) => ({ ...row }));
  }
  if (isRecord(data)) return [{ ...data }];
  throw badRequest('Data must be an object or array of objects');
}
function forceScope(payload: JwtPayload, role: Role, table: string, rows: Row[]): void {
  const schoolId = String(payload.school_id ?? '');
  const sub = String(payload.sub ?? '');
  for (const row of rows) {
    if (role !== 'super_admin' && schoolId && SCHOOL_SCOPED.has(table) && columnsOf(table).includes('school_id')) {
      if (row.school_id !== undefined && row.school_id !== null && String(row.school_id) !== schoolId) throw forbidden('school_id does not match session school');
      row.school_id = schoolId;
    }
    if (role === 'student' && STUDENT_OWNED.has(table) && columnsOf(table).includes('student_id')) {
      if (row.student_id !== undefined && row.student_id !== null && String(row.student_id) !== sub) throw forbidden('student_id does not match session student');
      row.student_id = sub;
    }
  }
}
function assertRowColumns(table: string, rows: Row[]): string[] {
  const cols = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
  if (!cols.length) throw badRequest('Data must contain at least one column');
  cols.forEach((col) => assertColumn(table, col));
  return cols;
}
async function runRpc(payload: JwtPayload, role: Role, body: ProxyRequest): Promise<ProxyResult> {
  const rpcName = body.rpcName ?? '';
  const schoolId = String(payload.school_id ?? '');
  const sub = String(payload.sub ?? '');
  let allowed = RPC_WHITELIST[role].includes(rpcName);
  if (!allowed && role === 'teacher' && RPC_CREDENTIAL.has(rpcName) && schoolId && sub) {
    const officeResult = await query<{ office: string | null }>('select office from public.teachers where id = $1 and school_id = $2 and is_active is distinct from false limit 1', [sub, schoolId]);
    const office = String(officeResult.rows[0]?.office ?? '');
    allowed = rpcName === 'get_teacher_credentials' ? office === 'ict_officer' : ['ict_officer','admission_officer','records_officer'].includes(office);
  }
  if (!allowed) throw forbidden('RPC not allowed for this role');
  const args = RPC_ARGS[rpcName];
  if (!args) throw badRequest('function public.' + rpcName + ' does not exist');
  const paramsIn: Row = { ...(body.rpcParams ?? {}) };
  if (rpcName === 'change_student_pin') {
    paramsIn.student_id_param = sub;
    paramsIn.old_pin = paramsIn.old_pin ?? paramsIn.p_old_pin;
    paramsIn.new_pin = paramsIn.new_pin ?? paramsIn.p_new_pin;
  }
  if (['register_courses','submit_fee_payment'].includes(rpcName)) {
    if (role !== 'student' || !schoolId) throw forbidden('Not allowed');
    paramsIn.p_student_id = sub; paramsIn.p_school_id = schoolId;
  }
  if (['create_fee_invoices','review_fee_payment','record_fee_payment'].includes(rpcName)) {
    if (role !== 'school_admin' || !schoolId) throw forbidden('Not allowed');
    paramsIn.p_school_id = schoolId;
  }
  if (rpcName === 'compute_term_summaries' && role === 'school_admin') {
    if (!schoolId) throw forbidden('Not allowed');
    paramsIn.p_school_id = schoolId;
  }
  if (RPC_CREDENTIAL.has(rpcName)) {
    if (!schoolId) throw forbidden('No school on this session');
    paramsIn.p_school_id = schoolId;
  }
  const values = args.map((arg) => paramsIn[arg] ?? null);
  const placeholders = args.map((arg, index) => arg + ' := $' + (index + 1)).join(', ');
  const result = await query('select * from public.' + ident(rpcName) + '(' + placeholders + ')', values);
  if (RPC_TABLE.has(rpcName)) return { status: 200, data: result.rows };
  const first = result.rows[0] as Row | undefined;
  const value = first ? first[rpcName] ?? Object.values(first)[0] ?? null : null;
  if (rpcName === 'change_student_pin') {
    return { status: 200, data: value === true ? { success: true } : { success: false, message: 'PIN change failed' } };
  }
  return { status: 200, data: stripSensitive(value) };
}

export async function executeProxy(payload: JwtPayload, body: ProxyRequest): Promise<ProxyResult> {
  if (!isRecord(body) || !body.action) throw badRequest('Action is required');
  const role = roleOf(payload);
  if (body.action === 'rpc') return runRpc(payload, role, body);
  const table = body.table ?? '';
  if (!table) throw badRequest('Table is required');
  columnsOf(table);
  const allowed = WHITELIST[role][table];
  const tzData = isRecord(body.data) ? body.data : null;
  const staffTimezoneWrite = role === 'teacher' && table === 'school_settings'
    && (body.action === 'insert' || body.action === 'update') && Boolean(tzData)
    && Object.keys(tzData as Row).every((k) => ['school_id','timezone','locale'].includes(k))
    && typeof (tzData as Row).timezone === 'string' && String((tzData as Row).timezone).length > 0;
  let officeWrite = false;
  if (role === 'teacher' && body.action !== 'select' && ['teachers','students','uni_course_lecturers','schools','school_settings','higher_institution_settings','announcements','uni_semesters','uni_courses'].includes(table)) {
    const r = await query<{ office: string | null }>('select office from public.teachers where id = $1 and school_id = $2 and is_active is distinct from false limit 1', [String(payload.sub ?? ''), String(payload.school_id ?? '')]);
    const office = String(r.rows[0]?.office ?? '');
    const dataKeys = isRecord(body.data) ? Object.keys(body.data) : [];
    const credentialOnly = dataKeys.length > 0 && dataKeys.every((k) => ['username','password','pin'].includes(k));
    if (office === 'ict_officer') officeWrite = (table === 'teachers' && ['insert','update','delete'].includes(body.action)) || (table === 'students' && body.action === 'update' && credentialOnly) || (table === 'uni_course_lecturers' && body.action === 'delete') || (table === 'schools' && body.action === 'update') || (['school_settings','higher_institution_settings'].includes(table) && ['insert','update'].includes(body.action)) || (table === 'announcements' && ['insert','update','delete'].includes(body.action)) || (table === 'uni_semesters' && body.action === 'update') || (table === 'uni_courses' && ['insert','update','delete'].includes(body.action));
    if (['admission_officer','records_officer'].includes(office)) officeWrite = table === 'students' && body.action === 'update' && credentialOnly;
  }
  if ((!allowed || !allowed.includes(body.action)) && !staffTimezoneWrite && !officeWrite) throw forbidden(body.action + ' on ' + table + ' not allowed for ' + role);
  const returning = selectSql(table, body.select);
  const filters = [...(body.filters ?? []), ...(['select','update','delete'].includes(body.action) ? autoFilters(payload, role, table) : [])];

  try {
    if (body.action === 'select') {
      const params: unknown[] = [];
      let sql = 'select ' + returning + ' from public.' + ident(table) + whereSql(table, filters, params);
      if (body.order) {
        assertColumn(table, body.order.column);
        sql += ' order by ' + ident(body.order.column) + (body.order.ascending === false ? ' desc' : ' asc');
      }
      if (body.range) {
        const [from, to] = body.range;
        if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < from) throw badRequest('Invalid range');
        params.push(to - from + 1, from);
        sql += ' limit $' + (params.length - 1) + ' offset $' + params.length;
      } else if (body.limit != null) {
        if (!Number.isInteger(body.limit) || body.limit < 0) throw badRequest('Invalid limit');
        params.push(body.limit);
        sql += ' limit $' + params.length;
      }
      const result = await query(sql, params);
      return { status: 200, data: shapeRows(result.rows as Row[], body.single) };
    }
    if (body.action === 'insert' || body.action === 'upsert') {
      const rows = normalizeRows(body.data);
      forceScope(payload, role, table, rows);
      const cols = assertRowColumns(table, rows);
      const params: unknown[] = [];
      const valuesSql = rows.map((row) => '(' + cols.map((col) => { params.push(row[col] ?? null); return '$' + params.length; }).join(', ') + ')').join(', ');
      let sql = 'insert into public.' + ident(table) + ' (' + cols.map(ident).join(', ') + ') values ' + valuesSql;
      if (body.action === 'upsert') {
        const conflictCols = body.onConflict ? splitTopLevel(body.onConflict) : ['id'];
        conflictCols.forEach((col) => assertColumn(table, col));
        const updateCols = cols.filter((col) => !conflictCols.includes(col));
        sql += ' on conflict (' + conflictCols.map(ident).join(', ') + ')';
        sql += updateCols.length ? ' do update set ' + updateCols.map((col) => ident(col) + ' = excluded.' + ident(col)).join(', ') : ' do nothing';
      }
      sql += ' returning ' + returning;
      const result = await query(sql, params);
      return { status: 201, data: shapeRows(result.rows as Row[], body.single) };
    }
    if (body.action === 'update') {
      const rows = normalizeRows(body.data);
      if (rows.length !== 1) throw badRequest('Update data must be one object');
      forceScope(payload, role, table, rows);
      const cols = assertRowColumns(table, rows);
      const params: unknown[] = [];
      const setSql = cols.map((col) => { params.push(rows[0][col] ?? null); return ident(col) + ' = $' + params.length; }).join(', ');
      const sql = 'update public.' + ident(table) + ' set ' + setSql + whereSql(table, filters, params) + ' returning ' + returning;
      const result = await query(sql, params);
      return { status: 200, data: shapeRows(result.rows as Row[], body.single) };
    }
    if (body.action === 'delete') {
      const params: unknown[] = [];
      const sql = 'delete from public.' + ident(table) + whereSql(table, filters, params) + ' returning ' + returning;
      const result = await query(sql, params);
      return { status: 200, data: shapeRows(result.rows as Row[], body.single) };
    }
    throw badRequest('Unknown action: ' + body.action);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw badRequest(error instanceof Error ? error.message : String(error));
  }
}
