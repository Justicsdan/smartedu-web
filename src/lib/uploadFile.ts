import { apiConfig } from './apiConfig'

export async function uploadToBucket(bucket: string, storagePath: string, file: File): Promise<string> {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase()
  const mimeMap: Record<string, string> = {
    jpg: 'jpeg', jpeg: 'jpeg', png: 'png', gif: 'gif', webp: 'webp', pdf: 'pdf',
  }
  const contentType = file.type || (ext === 'pdf' ? 'application/pdf' : 'image/' + (mimeMap[ext] || 'jpeg'))

  const res = await fetch(apiConfig.storageUploadUrl(bucket, storagePath), {
    method: 'POST',
    headers: {
      apikey: apiConfig.anonKey,
      Authorization: 'Bearer ' + apiConfig.anonKey,
      'x-auth-token': localStorage.getItem('smartedu_token') || '',
      'Content-Type': contentType,
      'x-upsert': 'true',
    },
    body: file,
  })

  if (!res.ok) {
    const body = await res.text()
    throw new Error('Upload failed (' + res.status + '): ' + body)
  }

  const data = await res.json().catch(() => null)
  return data?.publicUrl || data?.public_url || apiConfig.storagePublicUrl(bucket, storagePath)
}
