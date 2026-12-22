import { query } from '../../db/pool';
import { AppError, badRequest, tooManyRequests, unauthorized } from '../../lib/errors';
import { signJwt } from '../../lib/jwt';

export type LoginRole = 'student' | 'teacher' | 'school_admin' | 'super_admin' | 'staff';

export interface LoginInput {
  role: unknown;
  username: unknown;
  password: unknown;
}

export interface LoginResult {
  token: string;
  user: Record<string, unknown>;
}

const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 900;
const TOKEN_EXPIRES_IN_SECONDS = 86400;

const STUDENT_SELECT =
  'id, school_id, first_name, last_name, middle_name, class_id, admission_no, passport_url, gender, date_of_birth, school_level, is_active';

const TEACHER_SELECT =
  'id, school_id, first_name, last_name, staff_id, passport_url, gender, email, phone, department, qualification, is_active, home_address, office, department_id, faculty_id';

const SCHOOL_SELECT =
  'id, school_code, name, logo_url, motto, location, address, official_phone, official_email, website, principal_signature_url, school_stamp_url, whatsapp, school_type, is_active, subscription_plan, subscription_status';

const SUPER_ADMIN_SELECT = 'id, username, name, is_active';

type LoginTable = 'students' | 'teachers' | 'schools' | 'super_admins';

async function checkRateLimit(key: string): Promise<void> {
  const result = await query<{ attempts: number; locked_until: string | null }>(
    'select attempts, locked_until from public.login_rate_limits where rate_key = $1 limit 1',
    [key],
  );

  const row = result.rows[0];
  if (!row) {
    return;
  }

  if (row.locked_until) {
    const now = Date.now();
    const lockEnd = new Date(row.locked_until).getTime();
    if (now < lockEnd) {
      const remainingSeconds = Math.ceil((lockEnd - now) / 1000);
      throw tooManyRequests(
        `Account temporarily locked. Try again in ${Math.ceil(remainingSeconds / 60)} minutes.`,
      );
    }

    await query(
      'update public.login_rate_limits set attempts = 0, locked_until = null, updated_at = now() where rate_key = $1',
      [key],
    );
    return;
  }

  if (row.attempts >= MAX_ATTEMPTS) {
    await query(
      'update public.login_rate_limits set locked_until = now() + ($2::int * interval \'1 second\'), updated_at = now() where rate_key = $1',
      [key, LOCKOUT_SECONDS],
    );
    throw tooManyRequests(
      `Account temporarily locked. Try again in ${Math.ceil(LOCKOUT_SECONDS / 60)} minutes.`,
    );
  }
}

async function recordFailedAttempt(key: string): Promise<void> {
  const result = await query<{ attempts: number }>(
    'select attempts from public.login_rate_limits where rate_key = $1 limit 1',
    [key],
  );

  const existing = result.rows[0];

  if (existing) {
    const newAttempts = (existing.attempts || 0) + 1;
    if (newAttempts >= MAX_ATTEMPTS) {
      await query(
        'update public.login_rate_limits set attempts = $2, locked_until = now() + ($3::int * interval \'1 second\'), updated_at = now() where rate_key = $1',
        [key, newAttempts, LOCKOUT_SECONDS],
      );
    } else {
      await query(
        'update public.login_rate_limits set attempts = $2, updated_at = now() where rate_key = $1',
        [key, newAttempts],
      );
    }
    return;
  }

  await query(
    'insert into public.login_rate_limits (rate_key, attempts, updated_at) values ($1, 1, now())',
    [key],
  );
}

async function resetRateLimit(key: string): Promise<void> {
  await query('delete from public.login_rate_limits where rate_key = $1', [key]);
}

async function updateLastLogin(table: LoginTable, id: string): Promise<void> {
  const sqlByTable: Record<LoginTable, string> = {
    students: 'update public.students set last_login = now() where id = $1',
    teachers: 'update public.teachers set last_login = now() where id = $1',
    schools: 'update public.schools set last_login = now() where id = $1',
    super_admins: 'update public.super_admins set last_login = now() where id = $1',
  };

  await query(sqlByTable[table], [id]);
}

function parseLoginInput(input: LoginInput): { role: LoginRole; username: string; password: string } {
  if (typeof input.role !== 'string' || typeof input.username !== 'string' || typeof input.password !== 'string') {
    throw badRequest('role, username, and password are required');
  }

  const role = input.role.trim();
  const username = input.username.trim();
  const password = input.password;

  if (!role || !username || !password) {
    throw badRequest('role, username, and password are required');
  }

  if (role !== 'student' && role !== 'teacher' && role !== 'school_admin' && role !== 'super_admin' && role !== 'staff') {
    throw badRequest(`Unknown role: ${role}`);
  }

  return { role, username, password };
}

export async function login(input: LoginInput): Promise<LoginResult> {
  const { role, username, password } = parseLoginInput(input);
  const rateKey = `login_${role}:${username}`;

  await checkRateLimit(rateKey);

  let user: Record<string, unknown> | null = null;
  let jwtSchoolId = '';
  let jwtUserId = '';
  let loginTable: LoginTable | null = null;
  let loginId = '';
  let actualRole: string = role;
  let staffCheckedTeacher = false;

  try {
    if (role === 'staff') {
      staffCheckedTeacher = true;
      const [school, direct] = await Promise.all([
        query(`select ${SCHOOL_SELECT} from public.schools where id = (select id from public.login_school_admin($1, $2) limit 1) limit 1`, [username, password]),
        query(`select ${TEACHER_SELECT} from public.teachers where username = $1 and password = $2 and is_active is distinct from false limit 1`, [username, password]),
      ]);
      user = school.rows[0] ?? null;
      if (user) { actualRole = 'school_admin'; jwtSchoolId = String(user.id ?? ''); jwtUserId = String(user.id ?? ''); loginTable = 'schools'; loginId = jwtUserId; }
      else if (direct.rows[0]) { user = direct.rows[0]; actualRole = 'teacher'; jwtSchoolId = String(user.school_id ?? ''); jwtUserId = String(user.id ?? ''); loginTable = 'teachers'; loginId = jwtUserId; }
    }

    if (role === 'student') {
      const result = await query(
        `select s.id, s.school_id, s.first_name, s.last_name, s.middle_name, s.class_id, s.admission_no, up.matric_number, s.passport_url, s.gender, s.date_of_birth, s.school_level, s.is_active from public.students s join public.schools sc on sc.id = s.school_id left join public.uni_profiles up on up.student_id = s.id and up.school_id = s.school_id where s.is_active = true and ((sc.school_type in ('university','polytechnic','college_of_education','monotechnic','nursing_school','ieic') and lower(up.matric_number) = lower($1) and s.password = $2) or (sc.school_type not in ('university','polytechnic','college_of_education','monotechnic','nursing_school','ieic') and s.admission_no = $1 and s.pin = $2)) limit 1`,
        [username, password],
      );
      user = result.rows[0] ?? null;
      if (!user) {
        throw unauthorized('Invalid matric/admission number or password/PIN');
      }
      jwtSchoolId = String(user.school_id ?? '');
      jwtUserId = String(user.id ?? '');
      loginTable = 'students';
      loginId = jwtUserId;
    }

    if (role === 'teacher' || (role === 'staff' && !user && !staffCheckedTeacher)) {
      const direct = await query(
        `select ${TEACHER_SELECT} from public.teachers where username = $1 and password = $2 and is_active is distinct from false limit 1`,
        [username, password],
      );
      user = direct.rows[0] ?? null;

      if (!user) {
        const profile = await query(
          `select ${TEACHER_SELECT} from public.teachers where id = (select id from public.login_teacher($1, $2) limit 1) limit 1`,
          [username, password],
        );
        user = profile.rows[0] ?? null;
      }

      if (!user) {
        throw unauthorized('Invalid username or password');
      }
      jwtSchoolId = String(user.school_id ?? '');
      jwtUserId = String(user.id ?? '');
      actualRole = 'teacher';
      loginTable = 'teachers';
      loginId = jwtUserId;
    }

    if (role === 'school_admin') {
      const school = await query(
        `select ${SCHOOL_SELECT} from public.schools where id = (select id from public.login_school_admin($1, $2) limit 1) limit 1`,
        [username, password],
      );
      user = school.rows[0] ?? null;
      if (!user) {
        throw unauthorized('Invalid username or password');
      }
      jwtSchoolId = String(user.id ?? '');
      jwtUserId = String(user.id ?? '');
      loginTable = 'schools';
      loginId = jwtUserId;
    }

    if (role === 'super_admin') {
      const rpc = await query<{ id: string }>(
        'select id from public.login_super_admin($1, $2) limit 1',
        [username, password],
      );
      const superAdminId = rpc.rows[0]?.id;
      if (!superAdminId) {
        throw unauthorized('Invalid username or password');
      }

      const profile = await query(
        `select ${SUPER_ADMIN_SELECT} from public.super_admins where id = $1 limit 1`,
        [superAdminId],
      );
      user = profile.rows[0] ?? null;
      if (!user) {
        throw new AppError(500, 'PROFILE_FETCH_FAILED', 'Profile fetch failed');
      }
      jwtSchoolId = '';
      jwtUserId = String(user.id ?? '');
      loginTable = 'super_admins';
      loginId = jwtUserId;
    }
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 401) {
      await recordFailedAttempt(rateKey);
    }
    throw error;
  }

  if (!user || !loginTable || !loginId || !jwtUserId) {
    throw unauthorized('Invalid username or password');
  }

  void Promise.allSettled([updateLastLogin(loginTable, loginId), resetRateLimit(rateKey)]);

  const token = signJwt(
    {
      sub: jwtUserId,
      role: actualRole,
      school_id: jwtSchoolId,
    },
    TOKEN_EXPIRES_IN_SECONDS,
  );

  return { token, user: { ...user, role: actualRole } };
}
