import React from 'react';
import { catalogPartnerFromBrief } from '@/lib/partners';
import HouseMark from '@/components/HouseMark';
import { SONANT_HOUSE, houseForBrief } from '@/lib/houses';
import BriefArt from '@/components/BriefArt';
import { EditDirection, EditReferences, EditText } from '@/components/BriefEdit';
import { BriefHero, ReferencePlaybackProvider } from '@/components/ReferencePlayback';
import { MAX_REFERENCES } from '@/lib/request-form';
import { briefArtText } from '@/lib/brief-art';

export interface Reference {
  track: string;
  like?: string;
  avoid?: string;
  why?: string;
  url?: string;
  /** A YouTube video the house linked, or one found for the track. */
  youtubeId?: string;
  /** An MP3 or WAV the house uploaded, in storage. */
  audioPath?: string;
  audioName?: string;
  /** Signed links, added when the page loads. Never saved. */
  audioUrl?: string;
  downloadUrl?: string;
}

export interface BriefLink {
  label: string;
  url: string;
}

export interface Brief {
  mode: 'brand' | 'film' | 'games';
  codename: string;
  briefId: string;
  issued: string;
  deadline?: string;
  closedAt?: string;
  homeFeatured?: boolean;
  client: string;
  classification: string;
  project: string;
  story: string;
  ask: string;
  direction: string[];
  references: Reference[];
  genrePalette: string;
  emotionalArc: string;
  tempo: string;
  key: string;
  length: string;
  vocals: string;
  imageUrl?: string;
  kind?: 'client' | 'catalog';
  catalogId?: string;
  projectTitle?: string;
  brandName?: string;
  winFee?: string;
  demoFee?: string;
  links?: BriefLink[];
  // Legacy fields — old saved briefs may have these; ignored in new layout
  greeting?: string;
  considerations?: { label: string; body: string }[];
  avoid?: string[];
  deliverables?: string[];
  terms?: { fee: string; [key: string]: string | undefined };
  fileNaming?: string;
  format?: string;
  deliverable?: string;
  usage?: string;
}

/** Human label for a brief, shared by the page and the PDF. */
export function briefKindLabel(brief: Pick<Brief, 'kind' | 'catalogId'>, isCatalog: boolean): string {
  if (brief.kind === 'client') return 'Client project';
  if (isCatalog || catalogPartnerFromBrief(brief)) return 'Library request';
  return 'Practice';
}

/** One row of the spec sheet: label on the left, content on the right. */
function Row({ label, children, printOnly = false }: { label: string; children: React.ReactNode; printOnly?: boolean }) {
  return (
    <section
      className={`${printOnly ? 'hidden print:grid' : ''} grid md:grid-cols-[150px_minmax(0,1fr)] gap-x-8 gap-y-3 py-8 md:py-9`}
      style={{ borderTop: '1px solid var(--brief-divider)' }}
    >
      <h2 className="text-[14px] tracking-[-0.01em] md:pt-1" style={{ color: 'var(--brief-text-meta)' }}>
        {label}
      </h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function Spec({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-[13px] mb-1" style={{ color: 'var(--brief-text-meta)' }}>{label}</dt>
      <dd className="text-[16px] leading-snug" style={{ color: 'var(--brief-text-h)' }}>{value}</dd>
    </div>
  );
}

export default function BriefDocument({
  brief,
  isFeatured = false,
  artSeed,
  artTags,
  editing = false,
}: {
  brief: Brief;
  isFeatured?: boolean;
  /** Inside the brief editor: show every editable part, even empty ones. */
  editing?: boolean;
  /** The brief's id. When set, the generated artwork replaces the stored image. */
  artSeed?: string;
  /** The brief's genre and mood tags, which paint its artwork. */
  artTags?: { genres?: string[] | null; moods?: string[] | null };
}) {
  const partner = catalogPartnerFromBrief(brief);
  const isClient = brief.kind === 'client';
  const kindLabel = briefKindLabel(brief, isFeatured);
  // Practice briefs carry Sonant's name; house briefs carry the house's.
  const house = isClient || isFeatured || partner ? houseForBrief(brief, isClient ? 'client' : 'catalog') : SONANT_HOUSE;
  const siteLabel = house.site ? house.site.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') : 'sonant.ac';
  const title = brief.projectTitle || brief.codename;
  const meta = [
    brief.briefId,
    brief.issued ? `Issued ${brief.issued}` : null,
    brief.deadline ? `Due ${brief.deadline}` : null,
  ].filter(Boolean);

  return (
    <ReferencePlaybackProvider>
    <article className="brief-document w-full" style={{ color: 'var(--brief-text-h)' }}>
      {/* Masthead */}
      <header className="pb-8 md:pb-10">
        <div className="hidden print:flex items-center justify-between gap-4 mb-10 text-[15px]">
          <span className="flex items-center gap-2.5">
            <HouseMark house={house} size={20} tile={false} />
            <span className="font-medium tracking-[-0.01em]">{house.name}</span>
          </span>
          <span style={{ color: 'var(--brief-text-meta)' }}>{kindLabel}</span>
        </div>
        <EditText
          field="projectTitle"
          value={title}
          as="h1"
          singleLine
          label="Title"
          className="font-semibold tracking-[-0.04em] leading-[1] text-[2.5rem] sm:text-[3.25rem] 2xl:text-[4rem] text-balance"
          style={{ fontFamily: 'var(--brand-display)' }}
        />
        {!isClient && (brief.project || editing) && (
          <EditText
            field="project"
            value={brief.project}
            label="Summary"
            placeholder="One or two lines on what this brief is for"
            className="mt-5 text-[18px] md:text-[19px] leading-[1.5] tracking-[-0.01em] max-w-3xl"
            style={{ color: 'var(--brief-text-body)' }}
          />
        )}
        <p className="mt-4 text-[14px] tabular-nums" style={{ color: 'var(--brief-text-meta)' }}>
          {[brief.client && isClient ? brief.client : null, ...meta].filter(Boolean).join(' · ')}
        </p>
      </header>

      <dl className="print:hidden grid grid-cols-2 md:grid-cols-3 gap-px rounded-2xl overflow-hidden border border-[var(--border-card)] bg-[var(--border-base)] mb-6">
        {(
          [
            ['Genre', 'genrePalette', brief.genrePalette],
            ['Mood', 'emotionalArc', brief.emotionalArc],
            ['Tempo', 'tempo', brief.tempo],
            ['Key', 'key', brief.key],
            ['Length', 'length', brief.length],
            ['Vocals', 'vocals', brief.vocals],
          ] as const
        )
          .filter(([, , v]) => editing || !!v)
          .map(([label, field, value]) => (
            <div key={label} className="bg-[var(--bg-card)] px-4 py-3.5 min-w-0">
              <dt className="text-[12px] text-[var(--text-dim)]">{label}</dt>
              <EditText
                field={field}
                value={value}
                as="dd"
                singleLine={field !== 'length' && field !== 'vocals'}
                label={label}
                title={value}
                className="mt-1 text-[14px] leading-snug text-[var(--text-primary)] line-clamp-3"
              />
            </div>
          ))}
      </dl>

      <BriefHero>
        {artSeed ? (
          <BriefArt seed={artSeed} text={briefArtText(brief)} genres={artTags?.genres} moods={artTags?.moods} size="lg" variant={isClient || isFeatured || partner ? 'diamond' : 'washes'} />
        ) : brief.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={brief.imageUrl} alt="" className="w-full h-full object-cover" style={{ display: 'block' }} />
        ) : null}
      </BriefHero>

      {(brief.references.length > 0 || editing) && (
        <Row label="References">
          <EditReferences references={brief.references.slice(0, MAX_REFERENCES)} searchLinks={!!partner} />
        </Row>
      )}

      <Row label="The scene">
        <EditText field="story" value={brief.story} label="The scene" className="text-[20px] md:text-[23px] leading-[1.45] tracking-[-0.02em] max-w-3xl" />
      </Row>

      <Row label="The music">
        <EditText
          field="ask"
          value={brief.ask}
          label="The music"
          className="text-[17px] leading-relaxed max-w-3xl"
          style={{ color: 'var(--brief-text-body)' }}
        />
      </Row>

      {(brief.direction.length > 0 || editing) && (
        <Row label="Direction">
          <EditDirection items={brief.direction} />
        </Row>
      )}


      {!partner && brief.links && brief.links.length > 0 && (
        <Row label="Files and links">
          <ul className="space-y-2">
            {brief.links.map((link) => (
              <li key={link.url}>
                <a href={link.url} target="_blank" rel="noopener noreferrer" className="text-[17px] hover:opacity-70 transition-opacity break-all">
                  {link.label} ↗
                </a>
              </li>
            ))}
          </ul>
        </Row>
      )}

      <Row label="Sound" printOnly>
        <dl className="grid grid-cols-2 md:grid-cols-3 gap-x-8 gap-y-6 max-w-4xl">
          <Spec label="Genre" value={brief.genrePalette} />
          <Spec label="Mood" value={brief.emotionalArc} />
          <Spec label="Tempo" value={brief.tempo} />
          <Spec label="Key" value={brief.key} />
          <Spec label="Length" value={brief.length} />
          <Spec label="Type" value={brief.vocals} />
        </dl>
      </Row>

      {partner && (
        <Row label="The deal">
          <dl className="grid grid-cols-2 gap-x-8 gap-y-6 max-w-xl mb-6">
            <Spec label="Rights" value={partner.exclusive ? 'Exclusive' : 'Non-exclusive'} />
            <Spec label="Sync fees" value={`${partner.split} split`} />
          </dl>
          <p className="text-[15px] leading-relaxed max-w-2xl" style={{ color: 'var(--brief-text-body)' }}>
            Accepted tracks go into the {house.name} catalog{partner.exclusive ? ' exclusively' : ''}, and they pitch them to agencies and brands. If one places, the sync fee splits {partner.split}.
            {partner.humanMadeOnly ? ' Human-made only: no AI-generated music, stems, or vocals.' : ''}
          </p>
          {editing && (
            <p className="no-print mt-4 rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-3 text-[13px] text-[var(--text-muted)] max-w-2xl">
              These are {house.name}&apos;s standing terms, the same on every library request, so they are not changed here. To change them, ask the Sonant team.
            </p>
          )}
        </Row>
      )}

      {isClient && (
        <Row label="The opportunity">
          {(brief.demoFee || brief.winFee || brief.deadline) && (
            <dl className="grid grid-cols-2 md:grid-cols-3 gap-x-8 gap-y-6 max-w-4xl mb-6">
              <Spec label="Due" value={brief.deadline} />
              <Spec label="Demo fee" value={brief.demoFee} />
              <Spec label="Win" value={brief.winFee} />
            </dl>
          )}
          <div className="space-y-3 text-[15px] leading-relaxed max-w-2xl" style={{ color: 'var(--brief-text-body)' }}>
            <p>Verified composers only. These are paying clients, so treat it like the job.</p>
            <p>
              {house.name} is the intermediary. You write to this brief and they review what you submit. If it is strong enough to send to the client, they secure you a demo fee, and that fee covers any back and forth to get it closer.
            </p>
            <p>If the track wins the job, we split 70/30 in your favour.</p>
            <p>These jobs move fast. Only submit if you can stay available for edits if yours goes to the client.</p>
          </div>
        </Row>
      )}

      <footer
        className="pt-6 flex flex-wrap items-center justify-between gap-3 text-[13px]"
        style={{ borderTop: '1px solid var(--brief-divider)', color: 'var(--brief-text-meta)' }}
      >
        <span className="tabular-nums">{brief.briefId} · {kindLabel}</span>
        <span>{isClient ? 'Confidential. Please do not forward.' : siteLabel}</span>
      </footer>
    </article>
    </ReferencePlaybackProvider>
  );
}
