import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { SOURCE_COOKIE, SOURCE_MAX_AGE, cleanSource } from '@/lib/signup-source';

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refreshes session cookies if needed
  await supabase.auth.getUser();

  // Remember where a visitor first came from (?from=tpe), so signup can record it.
  const from = cleanSource(request.nextUrl.searchParams.get('from'));
  if (from && !request.cookies.get(SOURCE_COOKIE)) {
    supabaseResponse.cookies.set(SOURCE_COOKIE, from, { path: '/', maxAge: SOURCE_MAX_AGE, sameSite: 'lax' });
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};