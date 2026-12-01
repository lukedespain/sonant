'use client';

import { putToSignedUrl } from '@/lib/upload-client';

/** Uploads an NDA PDF through one of the NDA endpoints and returns where it landed. */
export async function uploadNdaPdf(endpoint: string, file: File): Promise<string> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'upload-url', fileName: file.name, fileSize: file.size }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; path?: string; signedUrl?: string };
  if (!res.ok || !data.path || !data.signedUrl) throw new Error(data.error ?? 'Could not start the upload.');
  await putToSignedUrl(data.signedUrl, file, 'application/pdf');
  return data.path;
}
