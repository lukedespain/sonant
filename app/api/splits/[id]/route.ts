import { NextResponse, after } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { addNotification } from '@/lib/notifications';
import { sendSplitAnswerEmail } from '@/lib/email';
import { siteUrl } from '@/lib/site-url';
import { readSplits, writeSplits } from '@/lib/splits';

/** A co-writer confirms their share, or says it is wrong, from the link in their email. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { t?: unknown; action?: unknown; pro?: unknown; ipi?: unknown; note?: unknown };
  const token = typeof body.t === 'string' ? body.t : '';
  const action = body.action;
  if (!token || (action !== 'confirm' && action !== 'dispute')) return NextResponse.json({ error: 'Malformed request.' }, { status: 400 });

  const admin = createAdminClient();
  const splits = await readSplits(admin, id);
  const writer = splits?.writers.find((w) => !w.you && w.token === token);
  if (!splits || !writer) return NextResponse.json({ error: 'This link is not valid any more.' }, { status: 404 });
  if (writer.status !== 'pending') return NextResponse.json({ ok: true, status: writer.status });

  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : '';
  const pro = typeof body.pro === 'string' ? body.pro.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
  const ipi = typeof body.ipi === 'string' ? body.ipi.replace(/\s/g, '').slice(0, 20) : '';
  if (ipi && !/^\d{9,11}$/.test(ipi)) return NextResponse.json({ error: 'Your IPI should be 9 to 11 digits, or leave it blank.' }, { status: 400 });
  if (action === 'dispute' && !note) return NextResponse.json({ error: 'Say what the split should be.' }, { status: 400 });

  writer.status = action === 'confirm' ? 'confirmed' : 'disputed';
  writer.answeredAt = new Date().toISOString();
  if (note) writer.note = note;
  if (pro) writer.pro = pro;
  if (ipi) writer.ipi = ipi;
  await writeSplits(admin, splits);

  const composer = splits.writers.find((w) => w.you);
  const confirmed = writer.status === 'confirmed';
  after(async () => {
    await addNotification(admin, splits.composerId, {
      type: 'split_answer',
      title: confirmed ? `${writer.name} confirmed their split` : `${writer.name} flagged the split`,
      body: `${splits.trackTitle} · ${writer.share}%`,
      href: `/dashboard#submission-${id}`,
    }).catch(() => undefined);
    if (composer?.email) {
      await sendSplitAnswerEmail({
        to: composer.email,
        cowriterName: writer.name,
        trackTitle: splits.trackTitle,
        confirmed,
        note: note || undefined,
        url: `${siteUrl()}/dashboard#submission-${id}`,
      });
    }
  });

  return NextResponse.json({ ok: true, status: writer.status });
}
