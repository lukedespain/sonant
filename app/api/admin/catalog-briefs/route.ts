import { NextResponse, after } from 'next/server';
import { alertMatchingTracks } from '@/lib/request-alerts';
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
  const sourceText = String(formData.get('sourceText') ?? '');
  const projectTitle = String(formData.get('projectTitle') ?? '');
  const catalogId = staffHouse?.partnerId ?? String(formData.get('catalogId') ?? DEFAULT_CATALOG_PARTNER_ID);
  const partner = catalogPartnerById(catalogId);
  if (!partner) {
    return NextResponse.json({ error: 'Unknown catalog.' }, { status: 400 });
  }

  const blocked = await planBlocks(createAdminClient(), partner.id, 'catalog');
  if (blocked) return NextResponse.json({ error: blocked }, { status: 400 });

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

  const result = await generateCatalogBrief({
    sourceText,
    projectTitle,
    catalogId: partner.id,
    files,
  });

  if (result.error || !result.brief) {
    return NextResponse.json({ error: result.error ?? 'Could not generate brief.' }, { status: 500 });
  }

  const admin = createAdminClient();
  const brief = result.brief;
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
