import { createClient as createSupabaseAdminClient } from '@supabase/supabase-js';
import type { User } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Checks whether an authenticated Supabase user holds Administrator privileges.
 */
export function isAdminUser(user: User | null | undefined): boolean {
  if (!user) return false;
  const metaRole = (
    user.user_metadata?.role ||
    user.app_metadata?.role ||
    ''
  )
    .toString()
    .toLowerCase();
  if (metaRole === 'admin' || metaRole === 'system admin') {
    return true;
  }

  const configuredAdmins = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  return Boolean(user.email && configuredAdmins.includes(user.email.toLowerCase()));
}

/**
 * Verifies the incoming request carries a valid, Supabase-verified user session.
 */
export async function requireAuthenticatedUser(): Promise<
  { user: User; errorResponse: null } | { user: null; errorResponse: NextResponse }
> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return {
        user: null,
        errorResponse: NextResponse.json(
          { error: 'Authentication required' },
          { status: 401 }
        ),
      };
    }

    return { user, errorResponse: null };
  } catch {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: 'Unable to verify session' },
        { status: 401 }
      ),
    };
  }
}

/**
 * Verifies the incoming request is both authenticated and from an Administrator.
 */
export async function requireAdminUser(): Promise<
  { user: User; errorResponse: null } | { user: null; errorResponse: NextResponse }
> {
  const auth = await requireAuthenticatedUser();
  if (auth.errorResponse) return auth;

  if (!isAdminUser(auth.user)) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: 'Administrator privileges required' },
        { status: 403 }
      ),
    };
  }

  return auth;
}

/**
 * Creates a server-only Supabase admin client using the service role key.
 */
export function getServiceRoleClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing Supabase server environment configuration.');
  }

  return createSupabaseAdminClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
