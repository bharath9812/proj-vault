import { NextResponse } from 'next/server';
import {
  getServiceRoleClient,
  isAdminUser,
  requireAuthenticatedUser,
} from '@/lib/auth/server-auth';

function getInitials(name: string): string {
  if (!name) return 'EE';
  return name
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export async function POST(req: Request) {
  const auth = await requireAuthenticatedUser();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const {
      userId,
      email,
      oldName,
      fullName,
      jobTitle,
      department,
      phone,
      location,
      bio,
      newPassword,
    } = body;

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }

    if (auth.user.id !== userId && !isAdminUser(auth.user)) {
      return NextResponse.json(
        { error: 'Forbidden: you can only update your own profile' },
        { status: 403 }
      );
    }

    const cleanFullName = typeof fullName === 'string' ? fullName.trim() : '';
    if (!cleanFullName) {
      return NextResponse.json({ error: 'Full name is required' }, { status: 400 });
    }

    const supabaseAdmin = getServiceRoleClient();
    const existingMeta = auth.user.id === userId ? auth.user.user_metadata || {} : {};

    // 1. Update Auth user metadata (preserving role & existing metadata fields)
    const userUpdatePayload: any = {
      user_metadata: {
        ...existingMeta,
        full_name: cleanFullName,
        job_title: jobTitle || '',
        department: department || '',
        phone: phone || '',
        location: location || '',
        bio: bio || '',
      },
    };

    if (newPassword && newPassword.trim().length >= 6) {
      userUpdatePayload.password = newPassword.trim();
    }

    const { data: updatedAuthUser, error: authError } =
      await supabaseAdmin.auth.admin.updateUserById(userId, userUpdatePayload);

    if (authError) {
      return NextResponse.json({ error: authError.message }, { status: 500 });
    }

    // 2. Cascade Name Updates across relational tables for the verified user
    const newInitials = getInitials(cleanFullName);
    const targetEmail = auth.user.id === userId ? auth.user.email || email : email;
    const targetNames = Array.from(
      new Set([oldName].filter((n): n is string => Boolean(n && typeof n === 'string' && n.trim())).map((n) => n.trim()))
    );

    // 2a. Update comments author_name by author_id OR previous display name
    await supabaseAdmin
      .from('comments')
      .update({ author_name: cleanFullName })
      .eq('author_id', userId);
    for (const name of targetNames) {
      if (name !== cleanFullName) {
        await supabaseAdmin
          .from('comments')
          .update({ author_name: cleanFullName })
          .eq('author_name', name);
      }
    }

    // 2b. Update activity_logs user_name by user_id OR previous display name
    await supabaseAdmin
      .from('activity_logs')
      .update({ user_name: cleanFullName })
      .eq('user_id', userId);
    for (const name of targetNames) {
      if (name !== cleanFullName) {
        await supabaseAdmin
          .from('activity_logs')
          .update({ user_name: cleanFullName })
          .eq('user_name', name);
      }
    }

    // 2c. Update staff_members full_name if id/email matches or previous name matches
    await supabaseAdmin
      .from('staff_members')
      .update({ full_name: cleanFullName })
      .eq('id', userId);
    if (targetEmail) {
      await supabaseAdmin
        .from('staff_members')
        .update({ full_name: cleanFullName })
        .eq('email', targetEmail);
    }

    // 2d. Update projects engineer_name & engineer_initials for previous display names
    for (const name of targetNames) {
      if (name !== cleanFullName) {
        await supabaseAdmin
          .from('projects')
          .update({
            engineer_name: cleanFullName,
            engineer_initials: newInitials,
          })
          .eq('engineer_name', name);
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Profile and associated records updated successfully.',
      user: updatedAuthUser.user,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Failed to update user profile.' },
      { status: 500 }
    );
  }
}
