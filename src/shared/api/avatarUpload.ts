export interface AvatarUploadCredential {
  objectKey: string
  uploadUrl: string
  headers?: Record<string, string>
}

export async function uploadAvatarFlow(
  file: File,
  createCredential: (input: {
    mediaType: string
    sizeBytes: number
  }) => Promise<AvatarUploadCredential>,
  confirm: (objectKey: string) => Promise<{ avatarUrl: string }>,
): Promise<string> {
  const credential = await createCredential({
    mediaType: file.type || 'image/png',
    sizeBytes: file.size,
  })

  const uploadRes = await fetch(credential.uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': file.type || 'image/png',
      ...credential.headers,
    },
    body: file,
  })
  if (!uploadRes.ok) {
    throw new Error(`头像上传失败 (${uploadRes.status})`)
  }

  const confirmed = await confirm(credential.objectKey)
  return confirmed.avatarUrl
}
