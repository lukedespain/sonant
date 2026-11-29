'use client';

import { useState, useTransition } from 'react';
import { sendHouseInquiry } from '@/app/houses/actions';
import { btn, fieldLabel, inputClass, textareaClass } from '@/components/ui';
import { IconCheck } from '@/components/shell/icons';

export default function HouseInquiryForm({ house, refCode }: { house: string; refCode: string }) {
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();

  function submit(formData: FormData) {
    setError(null);
    const get = (k: string) => String(formData.get(k) ?? '');
    start(async () => {
      const res = await sendHouseInquiry({
        houseName: get('houseName'),
        contactName: get('contactName'),
        email: get('email'),
        website: get('website'),
        note: get('note'),
        ref: refCode,
        company: get('company'),
      });
      if (res.error) setError(res.error);
      else setSent(true);
    });
  }

  if (sent) {
    return (
      <div className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-6">
        <p className="text-[16px] font-medium flex items-center gap-2">
          <span className="text-[var(--positive)]">
            <IconCheck size={16} />
          </span>
          Sent. We will reply within a couple of days.
        </p>
      </div>
    );
  }

  return (
    <form action={submit} className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-5 md:p-7 grid gap-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <label>
          <span className={fieldLabel}>House or library</span>
          <input name="houseName" required defaultValue={house} maxLength={120} className={inputClass} />
        </label>
        <label>
          <span className={fieldLabel}>Your name</span>
          <input name="contactName" required maxLength={120} autoComplete="name" className={inputClass} />
        </label>
        <label>
          <span className={fieldLabel}>Email</span>
          <input name="email" type="email" required maxLength={200} autoComplete="email" className={inputClass} />
        </label>
        <label>
          <span className={fieldLabel}>Website (optional)</span>
          <input name="website" maxLength={300} placeholder="yourhouse.com" className={inputClass} />
        </label>
      </div>
      <label>
        <span className={fieldLabel}>What kind of music do you need? (optional)</span>
        <textarea name="note" rows={4} maxLength={2000} className={textareaClass} />
      </label>
      {/* Left empty by people. Bots fill it in. */}
      <input name="company" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      {error && <p className="text-[13px] text-[var(--signal)]">{error}</p>}
      <div>
        <button type="submit" disabled={pending} className={btn('primary', 'md')}>
          {pending ? 'Sending…' : 'Get in touch'}
        </button>
      </div>
    </form>
  );
}
