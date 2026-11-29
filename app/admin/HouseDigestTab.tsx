'use client';

import { useMemo, useState } from 'react';
import { HOUSE_DIGEST_CLOSING, HOUSE_DIGEST_INTRO, greetingNameFromEmail } from '@/lib/house-digest';
import {
  CATALOG_PARTNER_LIST,
  DEFAULT_CATALOG_PARTNER_ID,
  catalogPartnerById,
} from '@/lib/partners';

const mono = { fontFamily: "var(--brand-mono)" } as const;
const sans = { fontFamily: "var(--brand-sans)" } as const;

export default function HouseDigestTab({ picks = {} }: { picks?: Record<string, string[]> }) {
  const [partnerId, setPartnerId] = useState(DEFAULT_CATALOG_PARTNER_ID);
  const [to, setTo] = useState(
    () => catalogPartnerById(DEFAULT_CATALOG_PARTNER_ID)?.digestContactEmail ?? '',
  );
  const [discoPlaylistUrl, setDiscoPlaylistUrl] = useState('');
  const [intro, setIntro] = useState(HOUSE_DIGEST_INTRO);
  const [tracks, setTracks] = useState(() => (picks[DEFAULT_CATALOG_PARTNER_ID] ?? []).join('\n\n'));
  const [closing, setClosing] = useState(HOUSE_DIGEST_CLOSING);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const partner = useMemo(() => catalogPartnerById(partnerId), [partnerId]);
  const contactName = greetingNameFromEmail(to);
  const greeting = contactName ? `Hi ${contactName}` : '';

  const fieldClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-card)] text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-dimmer)] hover:border-[var(--border-subtle)] focus:border-[var(--signal-line)] focus:outline-none focus:ring-4 focus:ring-[var(--signal-soft)] transition-colors';
  const labelClass = 'block text-[13px] text-[var(--text-muted)] mb-1.5';

  async function handleSend(testOnly: boolean) {
    if (sending) return;
    setSending(true);
    setError(null);
    setMessage(null);

    const res = await fetch('/api/admin/house-digest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        partnerId,
        to: testOnly ? 'luke@sonant.ac' : to,
        discoPlaylistUrl,
        greeting,
        intro,
        tracks,
        closing,
        test: testOnly,
      }),
    });

    setSending(false);
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(json.error ?? 'Could not send.');
      return;
    }
    setMessage(testOnly ? 'Test sent to luke@sonant.ac' : `Sent to ${to}`);
  }

  return (
    <div className="max-w-2xl">
      <p className="text-sm text-[var(--text-muted)] leading-relaxed mb-8" style={sans}>
        Send a Sonant-branded note to a music house with your Disco playlist link. They listen on Disco. You curate on Sonant. Each label shows what appears in the email. In the body, leave a blank line between picks and each one becomes a bullet.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <div>
          <label htmlFor="digest-partner" className={labelClass} style={mono}>Music house</label>
          <select
            id="digest-partner"
            value={partnerId}
            onChange={(e) => {
              const nextId = e.target.value;
              setPartnerId(nextId);
              setTracks((picks[nextId] ?? []).join('\n\n'));
              setTo(catalogPartnerById(nextId)?.digestContactEmail ?? '');
            }}
            className={fieldClass}
            style={{ ...sans }}
          >
            {CATALOG_PARTNER_LIST.filter((p) => p.id !== 'sonant').map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="digest-to" className={labelClass} style={mono}>Send to</label>
          <input
            id="digest-to"
            type="email"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder={partner?.digestContactEmail || 'jack@…'}
            className={fieldClass}
            style={{ ...sans }}
          />
        </div>
      </div>

      <label htmlFor="digest-playlist" className={labelClass} style={mono}>Disco playlist URL</label>
      <input
        id="digest-playlist"
        value={discoPlaylistUrl}
        onChange={(e) => setDiscoPlaylistUrl(e.target.value)}
        placeholder="https://….disco.ac/playlist/…"
        className={`${fieldClass} mb-4`}
        style={{ ...sans }}
      />

      <label htmlFor="digest-intro" className={labelClass} style={mono}>
        Intro {greeting && <span className="normal-case tracking-normal text-[var(--text-dimmer)]">({greeting})</span>}
      </label>
      <textarea
        id="digest-intro"
        value={intro}
        onChange={(e) => setIntro(e.target.value)}
        rows={5}
        className={`${fieldClass} mb-4`}
        style={{ ...sans }}
      />

      <label htmlFor="digest-tracks" className={labelClass} style={mono}>
        Body <span className="normal-case tracking-normal text-[var(--text-dimmer)]">(This week&apos;s picks)</span>
      </label>
      {(picks[partnerId]?.length ?? 0) > 0 && (
        <p className="text-[12px] text-[var(--text-dim)] mb-2" style={sans}>
          Filled in from the {picks[partnerId].length} {picks[partnerId].length === 1 ? 'track' : 'tracks'} you sent from Scout this week. Edit freely. The list clears once you send for real.
        </p>
      )}
      <textarea
        id="digest-tracks"
        value={tracks}
        onChange={(e) => setTracks(e.target.value)}
        rows={10}
        placeholder={'Competence by Szymon is a great electronic rock track...\n\nWhat Was Felt by Szymon is a felt piano track...'}
        className={`${fieldClass} mb-4`}
        style={{ ...sans }}
      />

      <label htmlFor="digest-closing" className={labelClass} style={mono}>
        Closing <span className="normal-case tracking-normal text-[var(--text-dimmer)]">(Thanks for listening)</span>
      </label>
      <textarea
        id="digest-closing"
        value={closing}
        onChange={(e) => setClosing(e.target.value)}
        rows={5}
        className={`${fieldClass} mb-6`}
        style={{ ...sans }}
      />

      {error && (
        <p className="text-[12px] text-[var(--danger)] mb-4" style={mono}>× {error}</p>
      )}
      {message && (
        <p className="text-[12px] text-[var(--text-dimmer)] mb-4" style={mono}>{message}</p>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={sending || !discoPlaylistUrl.trim()}
          onClick={() => handleSend(true)}
          className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-full text-[13px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-hover)] transition-colors disabled:opacity-40"
          style={{ ...mono }}
        >
          {sending ? 'Sending…' : 'Send test to me'}
        </button>
        <button
          type="button"
          disabled={sending || !to.trim() || !discoPlaylistUrl.trim()}
          onClick={() => handleSend(false)}
          className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-full text-[14px] font-medium bg-[var(--accent)] text-[#0A0A0A] hover:bg-[var(--accent-hover)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ ...mono, fontWeight: 500 }}
        >
          {sending ? 'Sending…' : 'Send to house'}
        </button>
      </div>
    </div>
  );
}
