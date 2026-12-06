import { toast } from 'sonner';
import { auth } from '@/lib/firebase';
import type { GuestCheckoutContact } from '@/lib/guest-checkout-auth';

/**
 * Obtains a Firebase ID token before calling the BFF scanner proxy.
 * Uses active session if signed in, otherwise guest session (anonymous or contact custom token).
 */
export async function acquireScannerIdToken(
  contact?: Partial<GuestCheckoutContact>,
): Promise<string | null> {
  try {
    if (auth?.currentUser) {
      return await auth.currentUser.getIdToken(true);
    }
    const { ensureScannerGuestIdToken } = await import('@/lib/guest-checkout-auth');
    const hasEmail = Boolean(contact?.email?.includes('@'));
    const hasPhone =
      Boolean(contact?.phone) &&
      (contact?.phone?.replace(/\D/g, '').length ?? 0) >= 8;

    return await ensureScannerGuestIdToken(
      hasEmail && hasPhone
        ? {
            email: contact!.email!,
            phone: contact!.phone!,
            name: contact?.name,
          }
        : undefined,
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Enter your email and phone first, or sign in to use camera scan.';
    toast.error(message);
    return null;
  }
}
