import { type EmailOtpType } from '@supabase/supabase-js';
import { type NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { safeInternalPath } from '@/lib/referrals';
import { addSignupToResendList } from '@/lib/email';
import { readSound } from '@/lib/sound';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const token_hash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;

  if (token_hash && type) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.verifyOtp({ type, token_hash });

    if (!error && data.user) {
      if (data.user.email) {
        const fullName = data.user.user_metadata?.full_name;
        const firstName =
          typeof fullName === 'string' ? fullName.trim().split(/\s+/)[0] : undefined;
        await addSignupToResendList({ email: data.user.email, firstName });
      }
      const fromMeta = safeInternalPath(data.user.user_metadata?.signup_next);
      if (type === 'recovery') return NextResponse.redirect(`${origin}/update-password`);
      // A new composer with no sound yet picks it first, then carries on to where they were headed.
      const sound = readSound(data.user.user_metadata);
      if (sound.genres.length + sound.moods.length === 0) {
        const next = fromMeta ?? '/practice?view=foryou';
        return NextResponse.redirect(`${origin}/welcome?next=${encodeURIComponent(next)}`);
      }
      return NextResponse.redirect(`${origin}${fromMeta ?? '/briefs'}`);
    }
  }

  return NextResponse.redirect(`${origin}/auth/auth-error`);
}
