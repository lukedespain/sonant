/**
 * Where a signup came from, for links we post elsewhere: sonant.ac/?from=tpe.
 * The first visit with ?from= sets a cookie for 30 days; signing up copies it
 * onto the account as user_metadata.signup_source. Separate from ?ref=, which
 * is a composer's referral code.
 */
export const SOURCE_COOKIE = 'sonant_from';
export const SOURCE_MAX_AGE = 60 * 60 * 24 * 30;

/** A short lowercase tag like "tpe" or "members-club", or null. */
export function cleanSource(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const v = raw.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{1,23}$/.test(v) ? v : null;
}
