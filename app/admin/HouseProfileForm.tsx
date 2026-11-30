'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { saveHouseProfile } from '@/app/houses/actions';
import { btn, fieldLabel, inputClass, textareaClass } from '@/components/ui';
import { IconArrowUpRight, IconCheck } from '@/components/shell/icons';

type Values = { blurb: string; about: string; site: string; where: string; focus: string; replyDays: string };

const REPLY_OPTIONS = [
  { value: '', label: 'Not set' },
  { value: '2', label: 'Within 2 days' },
  { value: '3', label: 'Within 3 days' },
  { value: '5', label: 'Within 5 days' },
  { value: '7', label: 'Within a week' },
  { value: '14', label: 'Within two weeks' },
];

export default function HouseProfileForm({
  slug,
  name,
  blurbMax,
  initial,
}: {
  slug: string;
  name: string;
  blurbMax: number;
  initial: Values;
}) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setSaved(false);
    setValues((v) => ({ ...v, [k]: e.target.value }));
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await saveHouseProfile(slug, values);
      if (res.error) setError(res.error);
      else {
        setSaved(true);
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="blurb" className={fieldLabel}>
            Short line
          </label>
          <span className="text-[12px] text-[var(--text-dimmer)] tabular-nums">
            {values.blurb.length}/{blurbMax}
          </span>
        </div>
        <input id="blurb" value={values.blurb} onChange={set('blurb')} maxLength={blurbMax} className={inputClass} placeholder="Cinematic catalog for trailers and sport" />
        <p className="mt-1.5 text-[12px] text-[var(--text-dim)]">Shows on your card in the houses list.</p>
      </div>

      <div>
        <label htmlFor="about" className={fieldLabel}>
          About {name}
        </label>
        <textarea id="about" value={values.about} onChange={set('about')} rows={5} maxLength={900} className={textareaClass} />
        <p className="mt-1.5 text-[12px] text-[var(--text-dim)]">Who you are, who you place music with, and what you want more of.</p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="site" className={fieldLabel}>
            Website
          </label>
          <input id="site" value={values.site} onChange={set('site')} className={inputClass} placeholder="https://" inputMode="url" />
        </div>
        <div>
          <label htmlFor="where" className={fieldLabel}>
            Based in
          </label>
          <input id="where" value={values.where} onChange={set('where')} maxLength={60} className={inputClass} placeholder="London" />
        </div>
        <div>
          <label htmlFor="focus" className={fieldLabel}>
            What you place
          </label>
          <input id="focus" value={values.focus} onChange={set('focus')} maxLength={60} className={inputClass} placeholder="Trailer and sport" />
        </div>
        <div>
          <label htmlFor="replyDays" className={fieldLabel}>
            How fast you reply
          </label>
          <select id="replyDays" value={values.replyDays} onChange={set('replyDays')} className={inputClass}>
            {REPLY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <p className="text-[13px] text-[var(--danger)]">{error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={btn('primary', 'md')}>
          {pending ? 'Saving…' : 'Save profile'}
        </button>
        <Link href={`/${slug}`} className={btn('ghost', 'md')}>
          See your house page <IconArrowUpRight size={13} />
        </Link>
        {saved && (
          <span className="flex items-center gap-1.5 text-[13px] text-[var(--positive)]">
            <IconCheck size={13} /> Saved
          </span>
        )}
      </div>
    </form>
  );
}
