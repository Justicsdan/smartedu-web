import { mkdir, readFile, writeFile } from 'fs/promises';
import nodePath from 'path';
import { env } from '../../config/env';
import { AppError, badRequest, forbidden } from '../../lib/errors';
import { JwtPayload } from '../../lib/jwt';

const IMAGE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
};
const LESSON_TYPES: Record<string, string[]> = {
  pdf: ['application/pdf'],
  doc: ['application/msword', 'application/octet-stream'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/octet-stream'],
};

function cleanPath(path: string): string {
  const decoded = decodeURIComponent(path || '').replace(/^\/+/, '');
  const parts = decoded.split('/');
  if (!decoded || parts.some((part) => !part || part === '.' || part === '..' || !/^[A-Za-z0-9._-]+$/.test(part))) {
    throw badRequest('Invalid storage path');
  }
  return decoded;
}
function extension(path: string): string {
  return (path.split('.').pop() || '').toLowerCase();
}
function requireRole(payload: JwtPayload, roles: string[]): void {
  if (typeof payload.role !== 'string' || !roles.includes(payload.role)) {
    throw forbidden('Upload not allowed for this role');
  }
}

export async function uploadStorageFile(input: {
  bucket: string; path: string; body: Buffer; contentType: string; payload: JwtPayload;
}): Promise<{ bucket: string; path: string; publicUrl: string }> {
  const path = cleanPath(input.path);
  const ext = extension(path);
  const contentType = (input.contentType || '').split(';')[0].trim().toLowerCase();
  if (!input.body.length) throw badRequest('File body is required');
  if (input.body.length > 10 * 1024 * 1024) throw badRequest('File is too large');

  if (input.bucket === 'passports') {
    requireRole(input.payload, ['school_admin', 'super_admin']);
    if (!path.startsWith('students/') && !path.startsWith('teachers/')) throw badRequest('Invalid passport path');
    if (!IMAGE_TYPES[ext] || IMAGE_TYPES[ext] !== contentType) throw badRequest('Invalid passport file type');
  } else if (input.bucket === 'lesson-plans') {
    requireRole(input.payload, ['teacher', 'school_admin', 'super_admin']);
    const parts = path.split('/');
    if (parts.length !== 3) throw badRequest('Invalid lesson plan path');
    if (input.payload.role !== 'super_admin' && String(input.payload.school_id || '') !== parts[0]) {
      throw forbidden('school_id does not match session school');
    }
    if (input.payload.role === 'teacher' && String(input.payload.sub || '') !== parts[1]) {
      throw forbidden('teacher_id does not match session user');
    }
    if (!LESSON_TYPES[ext] || !LESSON_TYPES[ext].includes(contentType)) throw badRequest('Invalid lesson plan file type');
  } else {
    throw forbidden('Bucket upload not allowed');
  }

  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  if (env.storageDriver === 'local') {
    const target = localFilePath(input.bucket, path);
    await mkdir(nodePath.dirname(target), { recursive: true });
    await writeFile(target, input.body);
    const base = env.publicBackendUrl || 'http://localhost:' + env.port;
    return {
      bucket: input.bucket,
      path,
      publicUrl: base + '/storage/public/' + input.bucket + '/' + encodedPath,
    };
  }
  const response = await fetch(env.supabaseUrl + '/storage/v1/object/' + input.bucket + '/' + encodedPath, {
    method: 'POST',
    headers: {
      apikey: env.supabaseServiceRoleKey,
      Authorization: 'Bearer ' + env.supabaseServiceRoleKey,
      'Content-Type': contentType,
      'x-upsert': 'true',
    },
    body: input.body,
  });
  const text = await response.text();
  if (!response.ok) {
    throw new AppError(response.status, 'STORAGE_UPLOAD_FAILED', 'Upload failed (' + response.status + '): ' + text.slice(0, 300));
  }
  return {
    bucket: input.bucket,
    path,
    publicUrl: env.supabaseUrl + '/storage/v1/object/public/' + input.bucket + '/' + encodedPath,
  };
}


const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
  pdf: 'application/pdf', doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

function localFilePath(bucket: string, storagePath: string): string {
  if (!['passports', 'lesson-plans', 'school-logos'].includes(bucket)) {
    throw forbidden('Bucket not allowed');
  }
  const clean = cleanPath(storagePath);
  const root = nodePath.resolve(__dirname, '../../../', env.storageLocalDir);
  const target = nodePath.resolve(root, bucket, clean);
  if (!target.startsWith(root + nodePath.sep)) throw badRequest('Invalid storage path');
  return target;
}

export async function readLocalStorageFile(bucket: string, storagePath: string): Promise<{ body: Buffer; contentType: string }> {
  const target = localFilePath(bucket, storagePath);
  const body = await readFile(target);
  return { body, contentType: CONTENT_TYPES[extension(storagePath)] || 'application/octet-stream' };
}
