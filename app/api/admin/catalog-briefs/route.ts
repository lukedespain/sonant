import { NextResponse, after } from 'next/server';
import { alertMatchingTracks } from '@/lib/request-alerts';
import { youtubeIdFor } from '@/lib/youtube-lookup';
import { planBlocks } from '@/lib/house-plans';
import { staffHouseFor } from '@/lib/house-staff';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { ADMIN_USER_ID, isSiteAdmin } from '@/lib/admin';
import { generateCatalogBrief } from '@/app/briefs/generateCatalogBrief';
import { generateImageForBrief } from '@/app/briefs/generateImage';
import type { Brief as GeneratorBrief } from '@/app/briefs/generate';
import { revalidatePath } from 'next/cache';
import { DEFAULT_CATALOG_PARTNER_ID, catalogPartnerById } from '@/lib/partners';
import { canManageBrief } from '@/lib/house-staff';
import { cleanRequestForm, requestFormToSource, type RequestForm } from '@/lib/request-form';
import type { Brief } from '@/components/BriefDocument';

export const maxDuration = 60;

const MAX_FILE_SIZE = 15 * 1024 * 1024;

function toBase64(buffer: ArrayBuffer) {
  return Buffer.from(buffer).toString('base64');
}

async function extractDocxText(bytes: ArrayBuffer): Promise<string> {
  const mammoth = await import('mammoth');
  const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
  return result.value?.trim() ?? '';
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  // House staff post for their own house only.
  const staffHouse = isSiteAdmin(user) ? null : staffHouseFor(user);
  if (!isSiteAdmin(user) && !staffHouse) {
    return NextResponse.json({ error: 'Not authorized.' }, { status: 401 });
  }

  const formData = await req.formData();
  // The request form sends its fields as one JSON part. Older callers send plain notes.
  let form: RequestForm | null = null;
  const rawForm = formData.get('form');
  if (typeof rawForm === 'string' && rawForm) {
    try {
      form = cleanRequestForm(JSON.parse(rawForm));
    } catch {
      return NextResponse.json({ error: 'Malformed request.' }, { status: 400 });
    }
  }
  let sourceText = form ? requestFormToSource(form) : String(formData.get('sourceText') ?? '');
  const projectTitle = form ? form.title : String(formData.get('projectTitle') ?? '');
  if (!projectTitle.trim()) return NextResponse.json({ error: 'Add a request title.' }, { status: 400 });

  // Editing an existing request: same house, same page, rewritten from the new answers.
  const editId = String(formData.get('editId') ?? '');
  let existing: { id: string; generated_content: Brief } | null = null;
  if (editId) {
    const { data } = await createAdminClient().from('briefs').select('id, brief_type, generated_content').eq('id', editId).maybeSingle();
    const row = data as { id: string; brief_type: string | null; generated_content: Brief } | null;
    if (!row || row.brief_type !== 'catalog' || !canManageBrief(user, row.generated_content, 'catalog')) {
      return NextResponse.json({ error: 'You cannot edit that request.' }, { status: 403 });
    }
    existing = row;
  }

  const catalogId = existing?.generated_content.catalogId ?? staffHouse?.partnerId ?? String(formData.get('catalogId') ?? DEFAULT_CATALOG_PARTNER_ID);
  const partner = catalogPartnerById(catalogId);
  if (!partner) {
    return NextResponse.json({ error: 'Unknown catalog.' }, { status: 400 });
  }

  if (!existing) {
    const blocked = await planBlocks(createAdminClient(), partner.id, 'catalog');
    if (blocked) return NextResponse.json({ error: blocked }, { status: 400 });
  }

  const uploads = formData.getAll('files').filter((item): item is File => item instanceof File && item.size > 0);

  const files: {
    name: string;
    mediaType: string;
    base64: string;
    kind: 'image' | 'pdf' | 'text';
    text?: string;
  }[] = [];

  for (const file of uploads) {
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: `${file.name} is too large (max 15 MB).` }, { status: 400 });
    }
    const type = file.type || '';
    const name = file.name.toLowerCase();
    const bytes = await file.arrayBuffer();

    if (type.startsWith('image/') || /\.(png|jpe?g|gif|webp)$/i.test(name)) {
      const mediaType = type.startsWith('image/') ? type : 'image/jpeg';
      files.push({ name: file.name, mediaType, base64: toBase64(bytes), kind: 'image' });
      continue;
    }
    if (type === 'application/pdf' || name.endsWith('.pdf')) {
      files.push({ name: file.name, mediaType: 'application/pdf', base64: toBase64(bytes), kind: 'pdf' });
      continue;
    }
    if (
      type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      name.endsWith('.docx')
    ) {
      const text = await extractDocxText(bytes);
      if (!text) {
        return NextResponse.json({ error: `Could not read ${file.name}. Try a PDF.` }, { status: 400 });
      }
      files.push({ name: file.name, mediaType: 'text/plain', base64: '', kind: 'text', text });
      continue;
    }
    if (type.startsWith('text/') || name.endsWith('.txt') || name.endsWith('.md')) {
      files.push({
        name: file.name,
        mediaType: 'text/plain',
        base64: '',
        kind: 'text',
        text: new TextDecoder().decode(bytes),
      });
      continue;
    }
    return NextResponse.json({
      error: `${file.name} is not a supported file. Use a photo, PDF, Word document, or text.`,
    }, { status: 400 });
  }

  // An edit is rewritten from the new answers, with the live version for anything they do not cover
  // (notes read from files attached the first time, for example).
  if (existing) {
    const b = existing.generated_content;
    const current = [
      `Scene: ${b.story}`,
      `Music: ${b.ask}`,
      b.direction?.length ? `Direction: ${b.direction.join(' / ')}` : '',
      `Genres: ${b.genrePalette}. Moods: ${b.emotionalArc}. Tempo: ${b.tempo}. Length: ${b.length}. Vocals: ${b.vocals}.`,
    ].filter(Boolean).join('\n');
    sourceText = `${sourceText}\n\nCURRENT VERSION OF THIS REQUEST (the answers above win where they differ):\n${current}`;
  }

  if (!sourceText.trim() && files.length === 0) {
    return NextResponse.json({ error: 'Describe the sound you want, or upload your notes.' }, { status: 400 });
  }

  const result = await generateCatalogBrief({
    sourceText,
    projectTitle,
    catalogId: partner.id,
    references: form?.references,
    files,
  });

  if (result.error || !result.brief) {
    return NextResponse.json({ error: result.error ?? 'Could not generate brief.' }, { status: 500 });
  }

  const admin = createAdminClient();
  const brief = result.brief;
  if (form) (brief as Brief & { requestForm?: RequestForm }).requestForm = form;

  // Find each reference's video now, so the brief plays for anyone, signed in or not.
  brief.references = await Promise.all(
    (brief.references ?? []).map(async (r) => {
      if (r.youtubeId || r.audioPath || !r.track) return r;
      const youtubeId = await Promise.race([
        youtubeIdFor(admin, r.track).catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
      ]);
      return youtubeId ? { ...r, youtubeId, url: `https://www.youtube.com/watch?v=${youtubeId}` } : r;
    }),
  );

  if (existing) {
    // Keep what makes it the same request: its id, date, cover, and any admin settings.
    const old = existing.generated_content as Brief & Record<string, unknown>;
    const kept: Record<string, unknown> = {};
    for (const k of ['briefId', 'issued', 'imageUrl', 'closedAt', 'homeFeatured', 'deadline', 'practiceHidden']) {
      if (old[k] !== undefined) kept[k] = old[k];
    }
    const next = { ...brief, ...kept };
    const { error: updateError } = await admin
      .from('briefs')
      .update({ mode: next.mode, target: next.classification || partner.name, genres: result.genres ?? [], moods: result.moods ?? [], generated_content: next })
      .eq('id', existing.id);
    if (updateError) {
      console.error('Update catalog brief error:', updateError);
      return NextResponse.json({ error: 'Could not save the changes.' }, { status: 500 });
    }
    revalidatePath('/briefs');
    revalidatePath(`/briefs/${existing.id}`);
    return NextResponse.json({ success: true, briefId: existing.id });
  }

  const { data: saved, error } = await admin
    .from('briefs')
    .insert({
      user_id: ADMIN_USER_ID,
      mode: brief.mode,
      target: brief.classification || partner.name,
      genres: result.genres ?? [],
      moods: result.moods ?? [],
      generated_content: brief,
      status: 'saved',
      brief_type: 'catalog',
    })
    .select('id')
    .single();

  if (error || !saved) {
    console.error('Save catalog brief error:', error);
    return NextResponse.json({ error: 'Generated, but could not save the brief.' }, { status: 500 });
  }

  const imageUrl = await generateImageForBrief(brief as unknown as GeneratorBrief, saved.id, admin);
  if (imageUrl) {
    brief.imageUrl = imageUrl;
    await admin.from('briefs').update({ generated_content: brief }).eq('id', saved.id);
  }

  revalidatePath('/briefs');
  revalidatePath(`/briefs/${saved.id}`);
  revalidatePath('/admin');

  // Composers with tracks that fit hear about it, without holding up the form.
  const alert = () => alertMatchingTracks(admin, saved.id).catch((e) => console.error('Request alerts failed', e));
  try {
    after(alert);
  } catch {
    void alert();
  }

  return NextResponse.json({ success: true, briefId: saved.id });
}
