import { Resend } from 'resend';
import { siteUrl } from '@/lib/site-url';

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM = 'Sonant <hello@sonant.ac>';
const LUKE = 'luke@sonant.ac';

async function sendResend(payload: Parameters<typeof resend.emails.send>[0]) {
  const { error } = await resend.emails.send(payload);
  if (error) {
    console.error('Resend send failed:', error);
    return { error: error.message || 'Email failed to send.' };
  }
  return { success: true as const };
}

// Sent when a composer submits a track for review.
export async function sendSubmissionReceivedEmail(params: {
  to: string;
  projectName: string;
}) {
  const { to, projectName } = params;

  try {
    await resend.emails.send({
      from: FROM,
      replyTo: LUKE,
      to,
      subject: `Your submission for ${projectName} was received`,
      html: `
        <div style="font-family: sans-serif; color: #1A1815; line-height: 1.6;">
          <h2 style="font-weight: 500;">Submission received</h2>
          <p>Thanks for submitting a track for <strong>${projectName}</strong>.</p>
          <p>
            It is with our team now. If it is picked for the catalog, we will
            email you straight away.
          </p>
          <p style="color: var(--text-muted); font-size: 13px; margin-top: 32px;">
            Sonant
          </p>
        </div>
      `,
    });
    return { success: true };
  } catch (error) {
    console.error('sendSubmissionReceivedEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}

// Sent to Luke when a composer sends a track to a library brief. Replying writes to the composer.
export async function sendNewSubmissionAlert(params: {
  composerName: string;
  composerEmail: string | null;
  trackName: string;
  briefTitle: string;
  houseName: string;
  /** Above 1 when it is a rework of a track the brief already had. */
  version?: number;
  /** What the composer says changed. */
  note?: string;
}) {
  const e = escapeHtml;
  const rework = (params.version ?? 1) > 1;
  return sendResend({
    from: FROM,
    to: LUKE,
    ...(params.composerEmail ? { replyTo: params.composerEmail } : {}),
    subject: rework
      ? `New version from ${params.composerName}: ${params.trackName}, version ${params.version}`
      : `New track from ${params.composerName}: ${params.trackName}`,
    html: `
      <div style="font-family: Inter, Helvetica, Arial, sans-serif; color: #0A0A0A; line-height: 1.6; max-width: 520px;">
        <p style="font-size: 13px; color: #6E6E6E; margin: 0 0 16px;">${e(params.houseName)} · Library brief</p>
        <h2 style="font-weight: 600; font-size: 22px; letter-spacing: -0.02em; margin: 0 0 12px;">${rework ? 'New version to review' : 'New track to review'}</h2>
        <p style="margin: 0 0 16px;">${e(params.composerName)} sent ${rework ? `version ${params.version} of ` : ''}<strong>${e(params.trackName)}</strong> to ${e(params.briefTitle)}.</p>
        ${params.note ? `<div style="border-left: 2px solid #0A0A0A; padding-left: 16px; margin: 0 0 20px;">${e(params.note)}</div>` : ''}
        ${rework ? '<p style="font-size: 13px; color: #6E6E6E; margin: 0;">The earlier version and your notes on it are in the track panel.</p>' : ''}
        <p style="margin: 24px 0;"><a href="${siteUrl()}/admin" style="display: inline-block; background: #0A0A0A; color: #FFFFFF; text-decoration: none; padding: 12px 20px; border-radius: 999px; font-weight: 500;">Listen and decide</a></p>
        ${params.composerEmail ? `<p style="font-size: 13px; color: #6E6E6E; margin: 0;">Replying to this email writes to ${e(params.composerEmail)}.</p>` : ''}
      </div>
    `,
  });
}

// Sent to Luke when a composer changes the files on a track they already signed. Replying writes to the composer.
export async function sendFilesChangedAlert(params: {
  composerName: string;
  composerEmail: string | null;
  trackTitle: string;
  houseName: string;
  from: string | null;
  to: string;
  note: string;
}) {
  const e = escapeHtml;
  const link = (url: string) => `<a href="${e(url)}" style="color: #0A0A0A; word-break: break-all;">${e(url)}</a>`;
  return sendResend({
    from: FROM,
    to: LUKE,
    ...(params.composerEmail ? { replyTo: params.composerEmail } : {}),
    subject: `New files for ${params.trackTitle} from ${params.composerName}`,
    html: `
      <div style="font-family: Inter, Helvetica, Arial, sans-serif; color: #0A0A0A; line-height: 1.6; max-width: 520px;">
        <p style="font-size: 13px; color: #6E6E6E; margin: 0 0 16px;">${e(params.houseName)} · Signed track</p>
        <h2 style="font-weight: 600; font-size: 22px; letter-spacing: -0.02em; margin: 0 0 12px;">New files for ${e(params.trackTitle)}</h2>
        <p style="margin: 0 0 16px;">${e(params.composerName)} changed the files link on this track after signing.</p>
        ${params.note ? `<div style="border-left: 2px solid #0A0A0A; padding-left: 16px; margin: 0 0 20px;">${e(params.note)}</div>` : ''}
        <p style="margin: 0 0 12px;"><span style="color: #6E6E6E; font-size: 13px;">New files</span><br>${link(params.to)}</p>
        <p style="margin: 0 0 12px;"><span style="color: #6E6E6E; font-size: 13px;">Before</span><br>${params.from ? link(params.from) : 'No files'}</p>
        <p style="margin: 24px 0;"><a href="${siteUrl()}/admin" style="display: inline-block; background: #0A0A0A; color: #FFFFFF; text-decoration: none; padding: 12px 20px; border-radius: 999px; font-weight: 500;">Open Sonant</a></p>
        <p style="font-size: 13px; color: #6E6E6E; margin: 0;">Both links are kept in the track’s record.${params.composerEmail ? ` Replying to this email writes to ${e(params.composerEmail)}.` : ''}</p>
      </div>
    `,
  });
}

// Sent when an admin moves a submission to a new stage.
export async function sendDecisionEmail(params: {
  to: string;
  projectName: string;
  catalogName: string;
  decision: 'sent_to_catalog' | 'accepted' | 'not_accepted';
  wasSent: boolean;
  feedback: string;
}) {
  const { to, projectName, catalogName, decision, wasSent } = params;
  const notes = params.feedback.trim();
  const notesLine = notes ? ' Here are my notes on the track.' : '';

  const copy = {
    sent_to_catalog: {
      subject: `Your track for ${projectName} is going to ${catalogName}`,
      heading: `Sent to ${catalogName}`,
      intro: `Your track for <strong>${projectName}</strong> is great, and I sent it to ${catalogName}. They make the final call. I usually hear back within a week, and I will let you know either way.${notesLine}`,
    },
    accepted: {
      subject: `${catalogName} accepted your track for ${projectName}`,
      heading: 'Congratulations',
      intro: `${catalogName} accepted your track for <strong>${projectName}</strong>. Open your Sonant dashboard to review their terms, confirm your PRO details, and send your stems (skip that if it is a single-instrument track).${notesLine}`,
    },
    not_accepted: wasSent
      ? {
          subject: `${catalogName} passed on ${projectName}`,
          heading: `${catalogName} passed on this one`,
          intro: `${catalogName} passed on your track for <strong>${projectName}</strong> this time. Getting sent to them at all means it was one of the strongest.${notesLine}`,
        }
      : {
          subject: `Your submission for ${projectName}`,
          heading: 'Your submission has been reviewed',
          intro: `Your track for <strong>${projectName}</strong> is not going to ${catalogName} this time. Thanks for sending it in, and keep writing.${notesLine}`,
        },
  }[decision];
  const { subject, heading, intro } = copy;

  try {
    await resend.emails.send({
      from: FROM,
      replyTo: LUKE,
      to,
      subject,
      html: `
        <div style="font-family: sans-serif; color: #1A1815; line-height: 1.6;">
          <h2 style="font-weight: 500;">${heading}</h2>
          <p>${intro}</p>
          ${notes ? `<div style="border-left: 2px solid #0A0A0A; padding-left: 16px; margin: 24px 0; color: #1A1815;">${escapeHtml(notes).replace(/\n/g, '<br>')}</div>` : ''}
          ${decision === 'accepted' ? `<p><a href="${siteUrl()}/dashboard" style="color: #0A0A0A;">Open your dashboard</a></p>` : ''}
          <p style="color: var(--text-muted); font-size: 13px; margin-top: 32px;">
            Sonant
          </p>
        </div>
      `,
    });
    return { success: true };
  } catch (error) {
    console.error('sendDecisionEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}

// Sent to Luke when a composer agrees to a catalog's terms and hands over stems.
export async function sendHandoffEmail(params: {
  composerName: string;
  composerEmail: string;
  projectName: string;
  trackName: string | null;
  catalogName: string;
  stemsUrl: string | null;
  humanMade: boolean;
  rights: {
    legalName: string;
    pro: string;
    composerIpi: string;
    publisherName: string;
    publisherIpi: string;
  };
  splits?: {
    isrc: string;
    iswc: string;
    writers: { name: string; share: number; pro: string; ipi: string; you: boolean; email: string | null }[];
  };
}) {
  const e = escapeHtml;
  const r = params.rights;
  const sp = params.splits;
  const rows: [string, string][] = [
    ['Composer', `${params.composerName || '(no name)'} · ${params.composerEmail}`],
    ['Brief', params.projectName],
    ['Track', params.trackName || '(not named)'],
    ['Catalog', params.catalogName],
    ['Legal name', r.legalName],
    ['PRO', r.pro],
    ['Composer IPI', r.composerIpi],
    ['Publisher', r.publisherName || 'Self-published / none'],
    ['Publisher IPI', r.publisherIpi || '(none)'],
    ['Human-made', params.humanMade ? 'Confirmed by composer' : 'Not confirmed'],
    ['Stems', params.stemsUrl ? 'Linked below' : 'None. Full mix only (single-instrument track)'],
    ...(sp
      ? ([
          ...sp.writers.map(
            (w): [string, string] => [
              w.you ? 'Writer (signed on)' : 'Co-writer (confirming)',
              [`${w.name} · ${w.share}%`, w.pro, w.ipi ? `IPI ${w.ipi}` : '', !w.you && w.email ? w.email : ''].filter(Boolean).join(' · '),
            ],
          ),
          ['ISRC', sp.isrc || '(none yet)'],
          ['ISWC', sp.iswc || '(none yet)'],
        ] as [string, string][])
      : []),
  ];
  return sendResend({
    from: FROM,
    to: LUKE,
    replyTo: params.composerEmail,
    subject: `${params.composerName || params.composerEmail} signed on with ${params.catalogName} for ${params.projectName}`,
    html: `
      <div style="font-family: sans-serif; color: #1A1815; line-height: 1.6;">
        <h2 style="font-weight: 500;">Ready to hand off to ${e(params.catalogName)}</h2>
        <p>The composer agreed to the terms${params.stemsUrl ? ' and sent their stems' : ''}.</p>
        <table style="border-collapse: collapse; margin: 16px 0;">
          ${rows.map(([k, v]) => `<tr><td style="padding: 4px 16px 4px 0; color: #6B6560;">${e(k)}</td><td style="padding: 4px 0;">${e(v)}</td></tr>`).join('')}
        </table>
        ${params.stemsUrl ? `<p><a href="${e(params.stemsUrl)}" style="color: #0A0A0A;">Open the stems</a></p>` : ''}
      </div>
    `,
  });
}

// A composer listed this person as a co-writer when signing a track to a house.
export async function sendSplitConfirmEmail(params: {
  to: string;
  cowriterName: string;
  composerName: string;
  trackTitle: string;
  houseName: string;
  share: number;
  url: string;
}) {
  const e = escapeHtml;
  try {
    return await sendResend({
      from: FROM,
      to: params.to,
      replyTo: LUKE,
      subject: `Confirm your ${params.share}% on ${params.trackTitle}`,
      html: `
        <div style="font-family: Inter, Helvetica, Arial, sans-serif; color: #0A0A0A; line-height: 1.6; max-width: 520px;">
          <h2 style="font-weight: 600; font-size: 22px; letter-spacing: -0.02em; margin: 0 0 12px;">Is your split right?</h2>
          <p style="margin: 0 0 16px;">Hi ${e(params.cowriterName.split(' ')[0])}. ${e(params.composerName)} signed <strong>${e(params.trackTitle)}</strong> to ${e(params.houseName)} and listed you as a co-writer with <strong>${params.share}%</strong> of the writer share.</p>
          <p style="margin: 0 0 16px;">Take a look and confirm it, or tell us if something is off. It takes a minute, and you can add your PRO and IPI while you are there so you get paid.</p>
          <p style="margin: 24px 0;"><a href="${e(params.url)}" style="display: inline-block; background: #0A0A0A; color: #FFFFFF; text-decoration: none; padding: 12px 20px; border-radius: 999px; font-weight: 500;">Check my split</a></p>
          <p style="color: #6E6E6E; font-size: 13px;">Sonant is where composers write to briefs from music houses. You do not need an account to confirm.</p>
        </div>
      `,
    });
  } catch (error) {
    console.error('sendSplitConfirmEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}

// A co-writer answered: confirmed their share, or said it is wrong.
export async function sendSplitAnswerEmail(params: {
  to: string;
  cowriterName: string;
  trackTitle: string;
  confirmed: boolean;
  note?: string;
  url: string;
}) {
  const e = escapeHtml;
  try {
    return await sendResend({
      from: FROM,
      to: params.to,
      cc: params.confirmed ? undefined : LUKE,
      replyTo: LUKE,
      subject: params.confirmed
        ? `${params.cowriterName} confirmed their split on ${params.trackTitle}`
        : `${params.cowriterName} says the split on ${params.trackTitle} is wrong`,
      html: `
        <div style="font-family: Inter, Helvetica, Arial, sans-serif; color: #0A0A0A; line-height: 1.6; max-width: 520px;">
          <h2 style="font-weight: 600; font-size: 22px; letter-spacing: -0.02em; margin: 0 0 12px;">${
            params.confirmed ? 'Split confirmed' : 'A co-writer flagged the split'
          }</h2>
          <p style="margin: 0 0 16px;">${e(params.cowriterName)} ${
            params.confirmed ? 'confirmed their share' : 'says their share'
          } on <strong>${e(params.trackTitle)}</strong>${params.confirmed ? '.' : ' is not right. Sort it out together, then reply to this email with the right split and we will fix it.'}</p>
          ${params.note ? `<div style="border-left: 2px solid #0A0A0A; padding-left: 16px; margin: 20px 0;">${e(params.note).replace(/\n/g, '<br>')}</div>` : ''}
          <p style="margin: 24px 0;"><a href="${e(params.url)}" style="display: inline-block; background: #0A0A0A; color: #FFFFFF; text-decoration: none; padding: 12px 20px; border-radius: 999px; font-weight: 500;">Open My music</a></p>
        </div>
      `,
    });
  } catch (error) {
    console.error('sendSplitAnswerEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export type BriefShareParams = {
  to: string;
  briefName: string;
  briefUrl: string;
  signupUrl: string;
  loginUrl: string;
  senderName: string;
  /** A library brief from a house, or a practice brief. */
  kind: 'catalog' | 'practice';
  /** The house a library brief is for. */
  houseName?: string;
  /** One line on the track they want. */
  summary?: string;
  genres?: string;
};

/** The share email, as it will be sent. Also used for the preview before sending. */
export function briefShareEmail(params: BriefShareParams): { subject: string; html: string } {
  const briefName = escapeHtml(params.briefName);
  const senderName = escapeHtml(params.senderName);
  const briefUrl = escapeHtml(params.briefUrl);
  const signupUrl = escapeHtml(params.signupUrl);
  const loginUrl = escapeHtml(params.loginUrl);
  const catalog = params.kind === 'catalog';
  const house = escapeHtml(params.houseName || 'a music house');
  const summary = params.summary ? escapeHtml(params.summary) : '';
  const genres = params.genres ? escapeHtml(params.genres) : '';

  const subject = catalog
    ? `${params.senderName} shared a ${params.houseName || 'catalog'} brief with you: ${params.briefName}`
    : `${params.senderName} shared a practice brief with you: ${params.briefName}`;
  const kicker = catalog ? '◆ Sonant · Library brief' : '◆ Sonant · Practice brief';
  const headline = catalog ? `${house} wants more of this.` : 'You have a brief to write to.';
  const intro = catalog
    ? `${senderName} shared <em style="color:#F5F1E8;font-style:italic;">${briefName}</em> with you on Sonant. It is a library brief: what ${house} wants more of in their catalog right now. Write a track to it and send it in. Accepted tracks join the ${house} catalog and get pitched to brands, agencies, and trailer houses.`
    : `${senderName} shared <em style="color:#F5F1E8;font-style:italic;">${briefName}</em> with you on Sonant. It is a practice brief written the way a music supervisor would ask: the scene, the direction, and references. Practice tracks are yours to keep, release, or pitch.`;
  const cardLabel = catalog ? `Library brief · ${house}` : 'Practice brief';
  const button = catalog ? 'Open the brief →' : 'View the brief →';
  const after = catalog
    ? 'New here? Create a free account from this invite to play the references and send your track. Already on Sonant? Sign in and it opens the request.'
    : 'New here? Create a free account from this invite to save briefs and upload your takes. Already on Sonant? Sign in and it opens this brief.';

  const html = `
        <div style="margin:0;padding:0;background:#0A0908;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0A0908;">
            <tr>
              <td align="center" style="padding:40px 16px;">
                <table role="presentation" width="520" cellpadding="0" cellspacing="0" style="width:520px;max-width:520px;">
                  <tr>
                    <td style="padding:0 8px 24px;font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:0.28em;text-transform:uppercase;color:#A8A4B0;">
                      ${kicker}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:0 8px 16px;font-family:Georgia,'Times New Roman',serif;font-size:32px;line-height:1.15;color:#F5F1E8;">
                      ${headline}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:0 8px 28px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.7;color:#C4BFB5;">
                      ${intro}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:0 0 24px;">
                      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#141312;border:1px solid #2A2826;border-radius:2px;">
                        <tr>
                          <td style="padding:24px;">
                            <div style="font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:0.22em;text-transform:uppercase;color:#A8A4B0;margin-bottom:10px;">${cardLabel}</div>
                            <div style="font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:1.3;color:#F5F1E8;margin-bottom:${summary || genres ? '10px' : '18px'};">${briefName}</div>
                            ${summary ? `<div style="font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#C4BFB5;margin-bottom:${genres ? '8px' : '18px'};">${summary}</div>` : ''}
                            ${genres ? `<div style="font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:11px;letter-spacing:0.08em;color:#8A8680;margin-bottom:18px;">${genres}</div>` : ''}
                            <a href="${briefUrl}" style="display:inline-block;background:#FFFFFF;color:#0A0908;text-decoration:none;font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;padding:12px 18px;border-radius:2px;font-weight:500;">
                              ${button}
                            </a>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:8px 8px 28px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.7;color:#C4BFB5;">
                      ${after}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:0 8px 36px;">
                      <a href="${signupUrl}" style="display:inline-block;border:1px solid #FFFFFF;color:#FFFFFF;text-decoration:none;font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;padding:12px 18px;border-radius:2px;margin-right:12px;">
                        Create a free account
                      </a>
                      <a href="${loginUrl}" style="display:inline-block;color:#8A8680;text-decoration:none;font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;padding:12px 0;">
                        Sign in →
                      </a>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:24px 8px 0;border-top:1px solid #2A2826;font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:0.16em;text-transform:uppercase;color:#5A5650;">
                      <a href="https://sonant.ac" style="color:#8A8680;text-decoration:none;">sonant.ac</a>
                      &nbsp;·&nbsp;
                      Where composers write to spec.
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </div>
      `;
  return { subject, html };
}

export async function sendBriefShareEmail(params: BriefShareParams) {
  const { subject, html } = briefShareEmail(params);
  try {
    await resend.emails.send({ from: FROM, replyTo: LUKE, to: params.to, subject, html });
    return { success: true };
  } catch (error) {
    console.error('sendBriefShareEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}

// Adds a confirmed signup to the Resend General list used for product emails.
// Best-effort: never block account confirmation if Resend is down or the key is send-only.
export async function addSignupToResendList(params: {
  email: string;
  firstName?: string;
}) {
  const email = params.email.trim();
  if (!email) return;

  const audienceId = process.env.RESEND_AUDIENCE_ID;
  const firstName = params.firstName?.trim() || undefined;

  try {
    if (audienceId) {
      await resend.contacts.create({
        email,
        firstName,
        unsubscribed: false,
        audienceId,
      });
      return;
    }

    await resend.contacts.create({
      email,
      firstName,
      unsubscribed: false,
    });
  } catch (error) {
    console.error('addSignupToResendList failed:', error);
  }
}

export async function sendPaidBriefAnnouncementEmail(params: {
  to: string;
  briefName: string;
  briefUrl: string;
}) {
  const briefName = escapeHtml(params.briefName);
  const briefUrl = escapeHtml(params.briefUrl);
  try {
    return await sendResend({
      from: FROM,
      replyTo: LUKE,
      to: params.to,
      subject: 'A client project is up on Sonant',
      html: briefAnnouncementHtml({
        kicker: '◆ Sonant · Client project',
        heading: 'A paid job just went live.',
        body: `Verified composers only. <em style="color:#F5F1E8;font-style:italic;">${briefName}</em> is a real client brief. Write to it like the job.`,
        briefName,
        briefUrl,
        button: 'Open the brief →',
        footer: 'You are seeing this because you have the verified composer badge.',
      }),
    });
  } catch (error) {
    console.error('sendPaidBriefAnnouncementEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}

export async function sendFeaturedBriefAnnouncementEmail(params: {
  to: string;
  briefName: string;
  briefUrl: string;
  catalogName?: string;
}) {
  const briefName = escapeHtml(params.briefName);
  const briefUrl = escapeHtml(params.briefUrl);
  const catalogName = params.catalogName?.trim();
  const house = catalogName ? escapeHtml(catalogName) : '';
  try {
    return await sendResend({
      from: FROM,
      replyTo: LUKE,
      to: params.to,
      subject: house ? `${catalogName} is looking for a song` : 'A new Sonant brief is up',
      html: briefAnnouncementHtml({
        kicker: house ? `◆ Sonant · ${house}` : '◆ Sonant · Library brief',
        heading: house ? `${house} is looking for this.` : 'The catalog is looking for this.',
        body: house
          ? `<em style="color:#F5F1E8;font-style:italic;">${briefName}</em> is a new library brief from ${house}. Write to it, or submit it for review.`
          : `<em style="color:#F5F1E8;font-style:italic;">${briefName}</em> is a new Sonant brief. Write to it and submit it for review.`,
        briefName,
        briefUrl,
        button: 'Open the brief →',
        footer: 'A practice room for sync composers.',
      }),
    });
  } catch (error) {
    console.error('sendFeaturedBriefAnnouncementEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}

function briefAnnouncementHtml(params: {
  kicker: string;
  heading: string;
  body: string;
  briefName: string;
  briefUrl: string;
  button: string;
  footer: string;
}) {
  return `
    <div style="margin:0;padding:0;background:#0A0908;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0A0908;">
        <tr>
          <td align="center" style="padding:40px 16px;">
            <table role="presentation" width="520" cellpadding="0" cellspacing="0" style="width:520px;max-width:520px;">
              <tr>
                <td style="padding:0 8px 24px;font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:0.28em;text-transform:uppercase;color:#A8A4B0;">
                  ${params.kicker}
                </td>
              </tr>
              <tr>
                <td style="padding:0 8px 16px;font-family:Georgia,'Times New Roman',serif;font-size:32px;line-height:1.15;color:#F5F1E8;">
                  ${params.heading}
                </td>
              </tr>
              <tr>
                <td style="padding:0 8px 28px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.7;color:#C4BFB5;">
                  ${params.body}
                </td>
              </tr>
              <tr>
                <td style="padding:0 0 36px;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#141312;border:1px solid #2A2826;border-radius:2px;">
                    <tr>
                      <td style="padding:24px;">
                        <div style="font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:0.22em;text-transform:uppercase;color:#A8A4B0;margin-bottom:10px;">The brief</div>
                        <div style="font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:1.3;color:#F5F1E8;margin-bottom:18px;">${params.briefName}</div>
                        <a href="${params.briefUrl}" style="display:inline-block;background:#FFFFFF;color:#0A0908;text-decoration:none;font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;padding:12px 18px;border-radius:2px;font-weight:500;">
                          ${params.button}
                        </a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:24px 8px 0;border-top:1px solid #2A2826;font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:0.16em;text-transform:uppercase;color:#5A5650;">
                  <a href="https://sonant.ac" style="color:#8A8680;text-decoration:none;">sonant.ac</a>
                  &nbsp;·&nbsp;
                  ${params.footer}
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </div>
  `;
}

function digestTextHtml(text: string) {
  return escapeHtml(text.trim()).replace(/\n/g, '<br>');
}

function linkifySonant(html: string) {
  return html.replace(
    /sonant\.ac/gi,
    '<a href="https://sonant.ac" style="color:#FFFFFF;text-decoration:underline;">sonant.ac</a>',
  );
}

function houseCatalogDigestHtml(params: {
  houseName: string;
  discoPlaylistUrl: string;
  greeting: string;
  intro: string;
  tracks: string[];
  closing?: string;
}) {
  const house = escapeHtml(params.houseName);
  const playlistUrl = escapeHtml(params.discoPlaylistUrl);
  const greeting = params.greeting.trim()
    ? `<tr><td style="padding:8px 8px 12px;font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:1.3;color:#F5F1E8;">${escapeHtml(params.greeting.trim())}</td></tr>`
    : '';
  const intro = params.intro.trim()
    ? `<tr><td style="padding:0 8px 28px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.7;color:#C4BFB5;">${digestTextHtml(params.intro)}</td></tr>`
    : '';
  const closing = params.closing?.trim()
    ? `<tr><td style="padding:4px 8px 28px;">
        <div style="font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:0.22em;text-transform:uppercase;color:#A8A4B0;margin-bottom:12px;">Thanks for listening</div>
        <div style="font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.7;color:#C4BFB5;">${linkifySonant(digestTextHtml(params.closing))}</div>
      </td></tr>`
    : '';
  const trackRows =
    params.tracks.length > 0
      ? `
        <tr>
          <td style="padding:0 8px 20px;">
            <div style="font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:0.22em;text-transform:uppercase;color:#A8A4B0;margin-bottom:12px;">This week's picks</div>
            <ul style="margin:0;padding:0 0 0 18px;font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.65;color:#C4BFB5;">
              ${params.tracks.map((t) => `<li style="margin-bottom:12px;">${digestTextHtml(t)}</li>`).join('')}
            </ul>
          </td>
        </tr>`
      : '';

  return `
    <div style="margin:0;padding:0;background:#0A0908;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0A0908;">
        <tr>
          <td align="center" style="padding:40px 16px;">
            <table role="presentation" width="520" cellpadding="0" cellspacing="0" style="width:520px;max-width:520px;">
              <tr>
                <td style="padding:0 8px 24px;font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:0.28em;text-transform:uppercase;color:#A8A4B0;">
                  ◆ Sonant · Catalog picks
                </td>
              </tr>
              <tr>
                <td style="padding:0 8px 16px;font-family:Georgia,'Times New Roman',serif;font-size:32px;line-height:1.15;color:#F5F1E8;">
                  Picks for ${house}
                </td>
              </tr>
              ${greeting}
              ${intro}
              ${trackRows}
              <tr>
                <td style="padding:0 0 24px;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#141312;border:1px solid #2A2826;border-radius:2px;">
                    <tr>
                      <td style="padding:24px;">
                        <div style="font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:0.22em;text-transform:uppercase;color:#A8A4B0;margin-bottom:10px;">Listen on Disco</div>
                        <div style="font-family:Georgia,'Times New Roman',serif;font-size:20px;line-height:1.35;color:#F5F1E8;margin-bottom:18px;">Open the playlist</div>
                        <a href="${playlistUrl}" style="display:inline-block;background:#FFFFFF;color:#0A0908;text-decoration:none;font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;padding:12px 18px;border-radius:2px;font-weight:500;">
                          Open on Disco →
                        </a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              ${closing}
              <tr>
                <td style="padding:24px 8px 0;border-top:1px solid #2A2826;font-family:'JetBrains Mono',ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:0.16em;text-transform:uppercase;color:#5A5650;">
                  <a href="https://sonant.ac" style="color:#8A8680;text-decoration:none;">sonant.ac</a>
                  &nbsp;·&nbsp;
                  Catalog review from Sonant
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </div>
  `;
}

export async function sendHouseCatalogDigestEmail(params: {
  to: string;
  houseName: string;
  discoPlaylistUrl: string;
  greeting?: string;
  intro?: string;
  tracks?: string[];
  closing?: string;
  test?: boolean;
}) {
  const houseName = params.houseName.trim() || 'your catalog';
  const tracks = (params.tracks ?? []).map((t) => t.trim()).filter(Boolean);
  const subject = `${params.test ? '[TEST] ' : ''}Sonant picks for ${houseName}`;
  try {
    return await sendResend({
      from: FROM,
      to: params.to,
      replyTo: LUKE,
      subject,
      html: houseCatalogDigestHtml({
        houseName,
        discoPlaylistUrl: params.discoPlaylistUrl,
        greeting: params.greeting?.trim() || '',
        intro: params.intro?.trim() || '',
        tracks,
        closing: params.closing,
      }),
    });
  } catch (error) {
    console.error('sendHouseCatalogDigestEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}

export async function sendReferralCreditEmail(params: {
  to: string;
  joinerName: string;
  profileUrl: string;
}) {
  const name = escapeHtml(params.joinerName);
  const profileUrl = escapeHtml(params.profileUrl);
  try {
    await resend.emails.send({
      from: FROM,
      replyTo: LUKE,
      to: params.to,
      subject: 'You earned a Sonant submission credit',
      html: `
        <div style="font-family: sans-serif; color: #1A1815; line-height: 1.6;">
          <h2 style="font-weight: 500;">A composer joined from your invite</h2>
          <p>${name} created a Sonant account from your brief share. You earned one submission credit.</p>
          <p><a href="${profileUrl}" style="color: #0A0A0A;">See it in your account →</a></p>
          <p style="color: #8A8680; font-size: 13px; margin-top: 32px;">Sonant</p>
        </div>
      `,
    });
    return { success: true };
  } catch (error) {
    console.error('sendReferralCreditEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}
/* ---------------- Client projects ---------------- */

function projectEmailHtml(params: { heading: string; body: string; quote?: string; url: string; button: string }) {
  return `
    <div style="font-family: Inter, Helvetica, Arial, sans-serif; color: #0A0A0A; line-height: 1.6; max-width: 520px;">
      <p style="font-size: 13px; color: #6E6E6E; margin: 0 0 16px;">Thought Collective · Client project</p>
      <h2 style="font-weight: 600; font-size: 22px; letter-spacing: -0.02em; margin: 0 0 12px;">${params.heading}</h2>
      <p style="margin: 0 0 16px;">${params.body}</p>
      ${
        params.quote
          ? `<div style="border-left: 2px solid #0A0A0A; padding-left: 16px; margin: 20px 0; color: #1F1F1F;">${escapeHtml(params.quote).replace(/\n/g, '<br>')}</div>`
          : ''
      }
      <p style="margin: 24px 0;"><a href="${params.url}" style="display: inline-block; background: #0A0A0A; color: #FFFFFF; text-decoration: none; padding: 12px 20px; border-radius: 999px; font-weight: 500;">${params.button}</a></p>
    </div>
  `;
}

export async function sendProjectInviteEmail(params: { to: string; projectName: string; projectUrl: string; due?: string | null }) {
  const name = escapeHtml(params.projectName);
  try {
    return await sendResend({
      from: FROM,
      replyTo: LUKE,
      to: params.to,
      subject: `You are invited to a client project: ${params.projectName}`,
      html: projectEmailHtml({
        heading: 'You are on this one.',
        body: `We picked you for <strong>${name}</strong> because your accepted tracks fit what the client needs.${
          params.due ? ` It is due ${escapeHtml(params.due)}.` : ''
        } Open the project to read the brief, upload versions, and talk to our team.`,
        url: escapeHtml(params.projectUrl),
        button: 'Open the brief',
      }),
    });
  } catch (error) {
    console.error('sendProjectInviteEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}

export async function sendProjectMessageEmail(params: {
  to: string;
  projectName: string;
  projectUrl: string;
  fromName: string;
  body: string;
}) {
  try {
    return await sendResend({
      from: FROM,
      replyTo: LUKE,
      to: params.to,
      subject: `${params.fromName} on ${params.projectName}`,
      html: projectEmailHtml({
        heading: `New message on ${escapeHtml(params.projectName)}`,
        body: `${escapeHtml(params.fromName)} wrote:`,
        quote: params.body,
        url: escapeHtml(params.projectUrl),
        button: 'Reply in the brief',
      }),
    });
  } catch (error) {
    console.error('sendProjectMessageEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}

export async function sendProjectUploadEmail(params: { composerName: string; projectName: string; projectUrl: string; trackName: string }) {
  try {
    return await sendResend({
      from: FROM,
      to: LUKE,
      subject: `New demo on ${params.projectName} from ${params.composerName}`,
      html: projectEmailHtml({
        heading: 'New demo uploaded',
        body: `${escapeHtml(params.composerName)} uploaded <strong>${escapeHtml(params.trackName)}</strong> to ${escapeHtml(params.projectName)}.`,
        url: escapeHtml(params.projectUrl),
        button: 'Listen and reply',
      }),
    });
  } catch (error) {
    console.error('sendProjectUploadEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}

export async function sendProjectStatusEmail(params: { to: string; projectName: string; projectUrl: string; heading: string; body: string }) {
  try {
    return await sendResend({
      from: FROM,
      replyTo: LUKE,
      to: params.to,
      subject: `${params.projectName}: ${params.heading}`,
      html: projectEmailHtml({
        heading: escapeHtml(params.heading),
        body: escapeHtml(params.body),
        url: escapeHtml(params.projectUrl),
        button: 'Open the brief',
      }),
    });
  } catch (error) {
    console.error('sendProjectStatusEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}

export const ADMIN_INBOX = LUKE;

/* ---------------- Houses ---------------- */

// A music house asking to join Sonant, from the For houses form.
export async function sendHouseInquiryEmail(params: {
  houseName: string;
  contactName: string;
  email: string;
  website?: string;
  note?: string;
  referredBy?: string | null;
}) {
  const e = escapeHtml;
  const rows = [
    ['House', params.houseName],
    ['Contact', params.contactName],
    ['Email', params.email],
    ['Website', params.website ?? ''],
    ['Sent by', params.referredBy ?? ''],
  ].filter(([, v]) => v.trim());
  try {
    return await sendResend({
      from: FROM,
      to: LUKE,
      replyTo: params.email,
      subject: `House inquiry: ${params.houseName}`,
      html: `
        <div style="font-family: Inter, Helvetica, Arial, sans-serif; color: #0A0A0A; line-height: 1.6; max-width: 520px;">
          <h2 style="font-weight: 600; font-size: 20px; margin: 0 0 16px;">${e(params.houseName)} wants a space on Sonant</h2>
          <table style="border-collapse: collapse; font-size: 14px;">
            ${rows.map(([k, v]) => `<tr><td style="padding: 4px 16px 4px 0; color: #6E6E6E;">${e(k)}</td><td style="padding: 4px 0;">${e(v)}</td></tr>`).join('')}
          </table>
          ${params.note?.trim() ? `<div style="border-left: 2px solid #0A0A0A; padding-left: 16px; margin: 20px 0;">${e(params.note.trim()).replace(/\n/g, '<br>')}</div>` : ''}
          <p style="color: #6E6E6E; font-size: 13px;">Reply to this email to answer them.</p>
        </div>
      `,
    });
  } catch (error) {
    console.error('sendHouseInquiryEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}

// Sent when the Sonant team pitches a composer's opted-in track to a house.
export async function sendScoutedTrackEmail(params: { to: string; trackTitle: string; houseName: string; requestTitle: string; trackUrl: string }) {
  const e = escapeHtml;
  try {
    return await sendResend({
      from: FROM,
      to: params.to,
      replyTo: LUKE,
      subject: `I sent ${params.trackTitle} to ${params.houseName}`,
      html: `
        <div style="font-family: Inter, Helvetica, Arial, sans-serif; color: #0A0A0A; line-height: 1.6; max-width: 520px;">
          <h2 style="font-weight: 600; font-size: 22px; letter-spacing: -0.02em; margin: 0 0 12px;">Your track is going to ${e(params.houseName)}</h2>
          <p style="margin: 0 0 16px;">I heard <strong>${e(params.trackTitle)}</strong> in your music and sent it to ${e(params.houseName)} ${params.requestTitle ? `for <strong>${e(params.requestTitle)}</strong>` : 'for their catalog'}. They make the final call, and I will let you know either way. If they want it, you will see their terms and confirm before anything is signed.</p>
          <p style="margin: 24px 0;"><a href="${e(params.trackUrl)}" style="display: inline-block; background: #0A0A0A; color: #FFFFFF; text-decoration: none; padding: 12px 20px; border-radius: 999px; font-weight: 500;">See your track</a></p>
          <p style="color: #6E6E6E; font-size: 13px;">You get these because you let the Sonant team pitch this track. You can turn that off on the track page.</p>
        </div>
      `,
    });
  } catch (error) {
    console.error('sendScoutedTrackEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}

// The house put an accepted track up in its catalog and shared the link.
export async function sendCatalogLinkEmail(params: { to: string; trackTitle: string; houseName: string; catalogUrl: string; trackUrl: string }) {
  const e = escapeHtml;
  try {
    return await sendResend({
      from: FROM,
      to: params.to,
      replyTo: LUKE,
      subject: `${params.trackTitle} is in the ${params.houseName} catalog`,
      html: `
        <div style="font-family: Inter, Helvetica, Arial, sans-serif; color: #0A0A0A; line-height: 1.6; max-width: 520px;">
          <h2 style="font-weight: 600; font-size: 22px; letter-spacing: -0.02em; margin: 0 0 12px;">Your track is live in the ${e(params.houseName)} catalog</h2>
          <p style="margin: 0 0 16px;"><strong>${e(params.trackTitle)}</strong> is up in the ${e(params.houseName)} catalog, ready to be pitched to brands, agencies, and trailer houses. Have a listen where they will hear it.</p>
          <p style="margin: 24px 0;"><a href="${e(params.catalogUrl)}" style="display: inline-block; background: #0A0A0A; color: #FFFFFF; text-decoration: none; padding: 12px 20px; border-radius: 999px; font-weight: 500;">Hear it in the catalog</a></p>
          <p style="color: #6E6E6E; font-size: 13px;">If the catalog asks you to sign in or request access, ask with this email address and ${e(params.houseName)} can let you in. Your track is also in <a href="${e(params.trackUrl)}" style="color: #6E6E6E;">My music</a>.</p>
        </div>
      `,
    });
  } catch (error) {
    console.error('sendCatalogLinkEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}

// A new library brief shares tags with tracks the composer has in My music.
export async function sendRequestMatchEmail(params: { to: string; houseName: string; requestTitle: string; trackTitles: string[]; url: string }) {
  const e = escapeHtml;
  const n = params.trackTitles.length;
  const list = params.trackTitles.slice(0, 5).map((t) => `<li>${e(t)}</li>`).join('');
  try {
    return await sendResend({
      from: FROM,
      to: params.to,
      replyTo: LUKE,
      subject: `New ${params.houseName} brief fits ${n === 1 ? 'one of your tracks' : `${n} of your tracks`}`,
      html: `
        <div style="font-family: Inter, Helvetica, Arial, sans-serif; color: #0A0A0A; line-height: 1.6; max-width: 520px;">
          <h2 style="font-weight: 600; font-size: 22px; letter-spacing: -0.02em; margin: 0 0 12px;">${e(params.requestTitle)}</h2>
          <p style="margin: 0 0 12px;">${e(params.houseName)} just posted a library brief, and it shares genres or moods with ${n === 1 ? 'a track' : 'tracks'} in your music:</p>
          <ul style="margin: 0 0 16px; padding-left: 20px;">${list}</ul>
          <p style="margin: 0 0 16px;">Have a listen to the brief. If one fits, send it from the track page. No new upload needed.</p>
          <p style="margin: 24px 0;"><a href="${e(params.url)}" style="display: inline-block; background: #0A0A0A; color: #FFFFFF; text-decoration: none; padding: 12px 20px; border-radius: 999px; font-weight: 500;">Read the request</a></p>
          <p style="color: #6E6E6E; font-size: 13px;">You get this because you have tracks in My music on Sonant.</p>
        </div>
      `,
    });
  } catch (error) {
    console.error('sendRequestMatchEmail failed:', error);
    return { error: 'Email failed to send.' };
  }
}
