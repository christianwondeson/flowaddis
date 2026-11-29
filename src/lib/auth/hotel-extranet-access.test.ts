import { describe, expect, it } from 'vitest';
import type { User } from '@/types/auth';
import {
    canAccessHotelPortal,
    canAccessSuperAdmin,
    parseUserRole,
} from './admin-utils';
import {
    isApprovedFirestoreAdmin,
    isHotelPortalFirestoreRole,
    normalizeFirestoreRole,
} from './firestore-admin-role';
import { getPostAuthPath, getPostLoginPath } from './post-login-path';

function makeUser(overrides: Partial<User> = {}): User {
    return {
        id: 'uid-1',
        email: 'admin@bookaddis.com',
        role: 'admin',
        emailVerified: true,
        adminStatus: 'approved',
        ...overrides,
    };
}

describe('Super Admin hotel extranet access', () => {
    it('normalizes role variants case-insensitively to admin', () => {
        expect(parseUserRole('admin')).toBe('admin');
        expect(parseUserRole('Admin')).toBe('admin');
        expect(parseUserRole('super_admin')).toBe('admin');
        expect(parseUserRole('SUPERADMIN')).toBe('admin');

        expect(normalizeFirestoreRole('Super_Admin')).toBe('admin');
        expect(normalizeFirestoreRole('ADMIN')).toBe('admin');
        expect(isApprovedFirestoreAdmin('admin', 'approved')).toBe(true);
        expect(isApprovedFirestoreAdmin('admin', 'pending')).toBe(false);
        expect(isHotelPortalFirestoreRole('admin')).toBe(true);
    });

    it('grants Hotel Extranet portal access to approved Super Admin', () => {
        const approvedAdmin = makeUser({ adminStatus: 'approved' });
        const approvedMixedAdmin = makeUser({
            adminStatus: 'Approved' as User['adminStatus'],
        });
        const legacyAdmin = makeUser({ adminStatus: 'none' });
        const pendingAdmin = makeUser({ adminStatus: 'pending' });
        const pendingMixedAdmin = makeUser({
            adminStatus: 'Pending' as User['adminStatus'],
        });
        const rejectedAdmin = makeUser({ adminStatus: 'rejected' });

        expect(canAccessSuperAdmin(approvedAdmin)).toBe(true);
        expect(canAccessSuperAdmin(approvedMixedAdmin)).toBe(true);
        expect(canAccessHotelPortal(approvedAdmin)).toBe(true);
        expect(canAccessHotelPortal(approvedMixedAdmin)).toBe(true);
        expect(canAccessHotelPortal(legacyAdmin)).toBe(true);
        expect(canAccessSuperAdmin(pendingAdmin)).toBe(false);
        expect(canAccessSuperAdmin(pendingMixedAdmin)).toBe(false);
        expect(canAccessHotelPortal(pendingAdmin)).toBe(false);
        expect(canAccessHotelPortal(pendingMixedAdmin)).toBe(false);
        expect(canAccessHotelPortal(rejectedAdmin)).toBe(false);
    });

    it('honors direct login redirects into /admin/hotel for Super Admin', () => {
        expect(getPostLoginPath('admin', '/admin/hotel')).toBe('/admin/hotel');
        expect(
            getPostLoginPath(
                'admin',
                '/admin/hotel/63acf293-7df4-4567-8c82-0660d7bf6a0b/billing',
            ),
        ).toBe('/admin/hotel/63acf293-7df4-4567-8c82-0660d7bf6a0b/billing');

        // Approved Super Admin is not hijacked by stale partner KYC status fields
        expect(
            getPostAuthPath(
                {
                    role: 'admin',
                    adminStatus: 'approved',
                    hotelPartnerStatus: 'pending',
                },
                '/admin/hotel',
            ),
        ).toBe('/admin/hotel');
    });
});
