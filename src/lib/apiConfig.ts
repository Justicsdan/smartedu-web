const SUPABASE_URL = (import.meta as any).env.VITE_SUPABASE_URL || 'https://tcjsmkhmfjigutfhjtem.supabase.co'
const ANON_KEY = (import.meta as any).env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_zWDvjhEldcV8eutnlRypGA_LGpOUhkg'
const BACKEND_URL = String((import.meta as any).env.VITE_BACKEND_URL || ((import.meta as any).env.DEV ? 'http://localhost:4000' : '')).replace(/\/$/, '')

export const apiConfig = {
  baseUrl: SUPABASE_URL,
  supabaseUrl: SUPABASE_URL,
  backendUrl: BACKEND_URL,
  useBackend: Boolean(BACKEND_URL),
  anonKey: ANON_KEY,
  authUrl: BACKEND_URL ? BACKEND_URL + '/auth' : SUPABASE_URL + '/functions/v1/auth',
  proxyUrl: BACKEND_URL ? BACKEND_URL + '/db-proxy' : SUPABASE_URL + '/functions/v1/db-proxy',
  chatUrl: BACKEND_URL ? BACKEND_URL + '/chat-ai' : SUPABASE_URL + '/functions/v1/chat-ai',
  schoolLookupUrl: (code: string) => BACKEND_URL
    ? BACKEND_URL + '/public/schools/' + encodeURIComponent(code)
    : SUPABASE_URL + '/rest/v1/schools?select=id,school_code,name,logo_url,motto,location,address,official_phone,whatsapp,school_type,is_active,primary_color,secondary_color,accent_color&school_code=eq.' + encodeURIComponent(code) + '&limit=1',
  storageUploadUrl: (bucket: string, path: string) => BACKEND_URL
    ? BACKEND_URL + '/storage/upload/' + bucket + '/' + path
    : SUPABASE_URL + '/storage/v1/object/' + bucket + '/' + path,
  storagePublicUrl: (bucket: string, path: string) => BACKEND_URL
    ? BACKEND_URL + '/storage/public/' + bucket + '/' + path
    : SUPABASE_URL + '/storage/v1/object/public/' + bucket + '/' + path,
}
