'use client';

import Link from 'next/link';
import { useId, useState, useTransition } from 'react';
import { requestHouse } from '@/app/houses/actions';
import { btn, card, inputClass } from '@/components/ui';
import { IconCheck } from '@/components/shell/icons';

const NAME_MAX = 60;

function shareMessage(house: string, url: string) {
  return `Hi, I use Sonant to write to briefs from music houses. I would love to write for ${house} there too. It is free for houses to set up: ${url}`;
}

/**
 * "Which house should be here?" A composer names one, and we count it. Then
 * they can send a link to someone they know there.
 */
export default function HouseRequestBox({
  signedIn,
  suggestions,
  requested,
}: {
  signedIn: boolean;
  /** Names at least two composers asked for. */
  suggestions: string[];
  /** What this composer already asked for. */
  requested: string[];
}) {
  const listId = useId();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ name: string; shareUrl: string } | null>(null);
  const [mine, setMine] = useState(requested);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await requestHouse(name);
      if (res.error || !res.shareUrl || !res.name) return setError(res.error ?? 'Could not save that.');
      setDone({ name: res.name, shareUrl: res.shareUrl });
      setMine((m) => (m.some((x) => x.toLowerCase() === res.name!.toLowerCase()) ? m : [res.name!, ...m]));
      setName('');
      setCopied(false);
    });
  }

  async function copy() {
    if (!done) return;
    try {
      await navigator.clipboard.writeText(shareMessage(done.name, done.shareUrl));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className={`${card} p-5 md:p-7`}>
      <h2 className="text-[20px] font-semibold tracking-[-0.02em]">Which house should be here?</h2>
      <p className="mt-1.5 text-[14px] text-[var(--text-muted)] leading-relaxed max-w-xl">
        Name a music house or library you want to write for. We count every request and take the list to them.
      </p>

      {signedIn ? (
        <form onSubmit={submit} className="mt-5 flex flex-col sm:flex-row gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, NAME_MAX))}
            list={suggestions.length ? listId : undefined}
            placeholder="House or library name"
            aria-label="House or library name"
            autoComplete="off"
            className={`${inputClass} sm:flex-1`}
          />
          {suggestions.length > 0 && (
            <datalist id={listId}>
              {suggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          )}
          <button type="submit" disabled={pending || name.trim().length < 2} className={btn('primary', 'md', 'shrink-0')}>
            {pending ? 'Sending…' : 'Request it'}
          </button>
        </form>
      ) : (
        <Link href="/signup?redirect=/houses" className={btn('primary', 'md', 'mt-5')}>
          Sign up to request a house
        </Link>
      )}
      {error && <p className="mt-2 text-[13px] text-[var(--signal)]">{error}</p>}

      {done && (
        <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
          <p className="text-[14px] font-medium flex items-center gap-2">
            <span className="text-[var(--positive)]">
              <IconCheck size={14} />
            </span>
            Counted. Thanks for asking for {done.name}.
          </p>
          <p className="mt-1.5 text-[13px] text-[var(--text-muted)] leading-relaxed">
            Know someone there? A note from a composer they know goes further than one from us. Send them this:
          </p>
          <p className="mt-3 text-[13px] leading-relaxed text-[var(--text-secondary)] rounded-lg bg-[var(--bg-input)] border border-[var(--border-card)] px-3.5 py-3 break-words">
            {shareMessage(done.name, done.shareUrl)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={copy} className={btn('secondary', 'sm')}>
              {copied ? 'Copied' : 'Copy message'}
            </button>
            <a
              href={`mailto:?subject=${encodeURIComponent(`Sonant for ${done.name}`)}&body=${encodeURIComponent(shareMessage(done.name, done.shareUrl))}`}
              className={btn('ghost', 'sm')}
            >
              Write an email
            </a>
          </div>
        </div>
      )}

      {mine.length > 0 && (
        <p className="mt-5 text-[13px] text-[var(--text-dim)]">
          You asked for: <span className="text-[var(--text-secondary)]">{mine.join(', ')}</span>
        </p>
      )}
    </section>
  );
}
