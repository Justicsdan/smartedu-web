const SUPABASE_URL = (import.meta as any).env.VITE_SUPABASE_URL || 'https://tcjsmkhmfjigutfhjtem.supabase.co'
const ANON_KEY = (import.meta as any).env.VITE_SUPABASE_ANON_KEY || ''

export const apiConfig = {
  baseUrl: SUPABASE_URL,
  anonKey: ANON_KEY,
  authUrl: SUPABASE_URL + '/functions/v1/auth',
  storageUploadUrl: (bucket: string, path: string) => SUPABASE_URL + '/storage/v1/object/' + bucket + '/' + path,
  storagePublicUrl: (bucket: string, path: string) => SUPABASE_URL + '/storage/v1/object/public/' + bucket + '/' + path,
}
