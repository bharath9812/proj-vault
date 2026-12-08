import { NextResponse } from 'next/server';
import { getServiceRoleClient, requireAdminUser } from '@/lib/auth/server-auth';

export async function GET() {
  const auth = await requireAdminUser();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const supabaseAdmin = getServiceRoleClient();
    const {
      data: { users },
      error,
    } = await supabaseAdmin.auth.admin.listUsers();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const employees = users.map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.user_metadata?.full_name || u.email?.split('@')[0] || 'Employee',
      role: u.user_metadata?.role || u.app_metadata?.role || 'Employee',
      createdAt: u.created_at,
      lastSignInAt: u.last_sign_in_at,
      emailConfirmedAt: u.email_confirmed_at,
    }));

    return NextResponse.json({ users: employees });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireAdminUser();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { action, userId, newPassword, fullName, email } = await req.json();
    const supabaseAdmin = getServiceRoleClient();

    if (action === 'create') {
      if (!email || !fullName || !newPassword || String(newPassword).trim().length < 6) {
        return NextResponse.json(
          { error: 'Full name, email, and a password of at least 6 characters are required' },
          { status: 400 }
        );
      }

      const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email: String(email).trim(),
        password: String(newPassword).trim(),
        email_confirm: true,
        user_metadata: { full_name: String(fullName).trim(), role: 'Employee' },
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ success: true, user: data.user });
    }

    if (action === 'reset_password') {
      if (!userId || !newPassword || String(newPassword).trim().length < 6) {
        return NextResponse.json(
          { error: 'User ID and a new password of at least 6 characters are required' },
          { status: 400 }
        );
      }
      const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        password: String(newPassword).trim(),
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ success: true, message: 'Password updated successfully' });
    }

    if (action === 'delete') {
      if (!userId) {
        return NextResponse.json({ error: 'User ID required' }, { status: 400 });
      }
      if (userId === auth.user.id) {
        return NextResponse.json(
          { error: 'Administrators cannot delete their own active account' },
          { status: 400 }
        );
      }
      const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ success: true, message: 'User deleted successfully' });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 });
  }
}
