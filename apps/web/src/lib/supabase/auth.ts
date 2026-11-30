import { createSupabaseBrowserClient } from './client';

export interface RegisterPayload {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
}

export interface ProfileUpdatePayload {
  full_name?: string;
  phone?: string | null;
  onboarding_completed?: boolean;
}

/** 1. Email registration with email verification redirect */
export async function registerWithEmail(payload: RegisterPayload) {
  const supabase = createSupabaseBrowserClient();
  const redirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : undefined;

  return supabase.auth.signUp({
    email: payload.email.trim(),
    password: payload.password,
    options: {
      emailRedirectTo: redirectTo,
      data: {
        full_name: payload.fullName.trim(),
        phone: payload.phone?.trim() || null,
      },
    },
  });
}

/** 2. Email login */
export async function loginWithEmail(email: string, password: string) {
  const supabase = createSupabaseBrowserClient();
  return supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
}

/** 3. Password reset request */
export async function requestPasswordReset(email: string) {
  const supabase = createSupabaseBrowserClient();
  const redirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}/auth/callback?next=/settings` : undefined;

  return supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo,
  });
}

/** 3b. Update password after reset link */
export async function updatePassword(newPassword: string) {
  const supabase = createSupabaseBrowserClient();
  return supabase.auth.updateUser({ password: newPassword });
}

/** 4. Resend email verification */
export async function resendVerificationEmail(email: string) {
  const supabase = createSupabaseBrowserClient();
  return supabase.auth.resend({
    type: 'signup',
    email: email.trim(),
  });
}

/** 5. Session persistence helpers */
export async function getCurrentSession() {
  const supabase = createSupabaseBrowserClient();
  return supabase.auth.getSession();
}

export function subscribeToAuthChanges(
  callback: Parameters<ReturnType<typeof createSupabaseBrowserClient>['auth']['onAuthStateChange']>[0],
) {
  const supabase = createSupabaseBrowserClient();
  return supabase.auth.onAuthStateChange(callback);
}

/** 6. Logout */
export async function logout() {
  const supabase = createSupabaseBrowserClient();
  return supabase.auth.signOut();
}

/** 7. Profile management */
export async function fetchOwnProfile() {
  const supabase = createSupabaseBrowserClient();
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    return { data: null, error: userErr ?? new Error('Not authenticated') };
  }
  return supabase.from('profiles').select('*').eq('id', userData.user.id).single();
}

export async function updateOwnProfile(updates: ProfileUpdatePayload) {
  const supabase = createSupabaseBrowserClient();
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    return { data: null, error: userErr ?? new Error('Not authenticated') };
  }
  return supabase
    .from('profiles')
    .update(updates)
    .eq('id', userData.user.id)
    .select()
    .single();
}
