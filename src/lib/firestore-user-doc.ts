import type { DocumentReference, DocumentSnapshot } from 'firebase/firestore';
import { getDoc, getDocFromServer } from 'firebase/firestore';

/**
 * Read `users/{uid}` from the Firestore backend first so we never treat a stale
 * persisted-cache snapshot as the source of truth for `role` / `adminStatus`.
 */
export async function getUserDocSnapshotPreferServer(
    ref: DocumentReference,
    timeoutMs = 5000,
): Promise<DocumentSnapshot> {
    try {
        // Attempt fresh server fetch first so role/adminStatus updates apply immediately on login.
        // Fall back to local cache only on real network unavailability or >5s timeout.
        return await Promise.race([
            getDocFromServer(ref),
            new Promise<never>((_, reject) =>
                setTimeout(() => reject(new Error('firestore-server-timeout')), timeoutMs),
            ),
        ]);
    } catch {
        return getDoc(ref);
    }
}
