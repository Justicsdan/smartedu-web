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
      apikey: apiConfig.anonKey, Authorization: 'Bearer ' + apiConfig.anonKey,
      'Content-Type': contentType,
      'x-upsert': 'true',
    },
    body: file,
  })

  if (!res.ok) {
    const body = await res.text()
    throw new Error('Upload failed (' + res.status + '): ' + body)
  }

  return apiConfig.storagePublicUrl(bucket, storagePath)
}
