'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { btn, inputClass } from '@/components/ui';

export default function RegenerateImageButton({ briefId }: { briefId: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idea, setIdea] = useState('');
  const router = useRouter();

  async function handleClick() {
    setLoading(true);
    setError(null);

    const res = await fetch('/api/brief-image/regenerate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ briefId, idea: idea.trim() || undefined }),
    });

    setLoading(false);

    if (!res.ok) {
      let msg = 'Generation failed';
      try { msg = (await res.json()).error ?? msg; } catch { /* ignore */ }
      setError(msg);
    } else {
      setIdea('');
      router.refresh();
    }
  }

  return (
    <div className="no-print space-y-2">
      <input
        value={idea}
        onChange={(e) => setIdea(e.target.value)}
        placeholder="What should it show? (optional)"
        maxLength={280}
        className={inputClass}
        aria-label="Image idea"
      />
      <button
        onClick={handleClick}
        disabled={loading}
        className={btn('secondary', 'sm', 'w-full')}
      >
        {loading ? 'Generating…' : 'Regenerate image'}
      </button>
      {error && <p className="text-[12px] text-[var(--danger)]">× {error}</p>}
    </div>
  );
}
