const COUNTRY_TZ: Record<string, string> = {
  nigeria: 'Africa/Lagos', ghana: 'Africa/Accra', kenya: 'Africa/Nairobi',
  'south africa': 'Africa/Johannesburg', egypt: 'Africa/Cairo', ethiopia: 'Africa/Addis_Ababa',
  tanzania: 'Africa/Dar_es_Salaam', uganda: 'Africa/Kampala', cameroon: 'Africa/Douala',
  'ivory coast': 'Africa/Abidjan', "cote d'ivoire": 'Africa/Abidjan', senegal: 'Africa/Dakar',
  zambia: 'Africa/Lusaka', zimbabwe: 'Africa/Harare', rwanda: 'Africa/Kigali',
  'united kingdom': 'Europe/London', uk: 'Europe/London', england: 'Europe/London',
  'united states': 'America/New_York', usa: 'America/New_York', canada: 'America/Toronto',
  india: 'Asia/Kolkata', pakistan: 'Asia/Karachi', bangladesh: 'Asia/Dhaka',
  'united arab emirates': 'Asia/Dubai', uae: 'Asia/Dubai', 'saudi arabia': 'Asia/Riyadh',
  china: 'Asia/Shanghai', australia: 'Australia/Sydney', germany: 'Europe/Berlin',
  france: 'Europe/Paris', ireland: 'Europe/Dublin',
}
export function detectSchoolTimeZone(location?: string | null, settingTz?: string | null) {
  const tz = String(settingTz || '').trim()
  if (tz && tz !== 'UTC') {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: tz })
      const entry = Object.entries(COUNTRY_TZ).find(([, v]) => v === tz)
      return { timeZone: tz, country: entry ? entry[0].replace(/\b\w/g, c => c.toUpperCase()) : '', source: 'school settings' }
    } catch {}
  }
  const loc = String(location || '').toLowerCase()
  for (const country of Object.keys(COUNTRY_TZ)) {
    if (loc.includes(country)) return { timeZone: COUNTRY_TZ[country], country: country.replace(/\b\w/g, c => c.toUpperCase()), source: 'school country' }
  }
  return { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Lagos', country: '', source: 'device' }
}
export function formatSchoolTime(iso: string | Date, timeZone: string) {
  return new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit', hour12: true, timeZone }).format(new Date(iso))
}
export function schoolToday(timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date())
}

export function detectDeviceTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || ''
}
