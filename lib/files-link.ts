/** Services whose links stop working after a few days or weeks. */
const TEMPORARY: { name: string; test: (host: string, path: string) => boolean }[] = [
  // Dropbox Transfer only. A shared Dropbox file or folder link stays up.
  { name: 'Dropbox Transfer', test: (host, path) => on(host, 'dropbox.com') && /^\/(t|transfer)\//i.test(path) },
  { name: 'WeTransfer', test: (host) => on(host, 'wetransfer.com') || on(host, 'we.tl') },
  { name: 'Smash', test: (host) => on(host, 'fromsmash.com') },
  { name: 'SwissTransfer', test: (host) => on(host, 'swisstransfer.com') },
  { name: 'TransferNow', test: (host) => on(host, 'transfernow.net') },
  { name: 'Filemail', test: (host) => on(host, 'filemail.com') },
];

function on(host: string, domain: string) {
  return host === domain || host.endsWith(`.${domain}`);
}

/** Why a files link will not last, in words for the composer, or null when it is fine. */
export function temporaryLinkProblem(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  const hit = TEMPORARY.find((t) => t.test(url.hostname.toLowerCase(), url.pathname));
  if (!hit) return null;
  const instead = hit.name === 'Dropbox Transfer' ? 'DISCO, Google Drive, or a normal Dropbox folder link' : 'DISCO, Google Drive, or Dropbox';
  return `${hit.name} links expire, and the files go with them. Use ${instead} instead.`;
}
