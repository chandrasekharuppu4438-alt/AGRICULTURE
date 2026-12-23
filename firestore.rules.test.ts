/**
 * AgriMarket AI — Firestore Security Rules Adversarial Test Specification ("Dirty Dozen")
 * Designed to verify PERMISSION_DENIED on all 12 security invariants against the Firebase Rules Emulator.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  actorUid: string | null;
  emailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Cross-user GET on private soilReports',
    actorUid: 'user_b',
    emailVerified: true,
    operation: 'get',
    path: '/users/user_a/soilReports/report_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user LIST on marketObservations',
    actorUid: 'user_b',
    emailVerified: true,
    operation: 'list',
    path: '/users/user_a/marketObservations',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email user write attempt',
    actorUid: 'user_a',
    emailVerified: false,
    operation: 'create',
    path: '/users/user_a/alerts/alert_1',
    payload: { ownerId: 'user_a', status: 'active' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity spoofing ownerId mismatch',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/listings/list_1',
    payload: { ownerId: 'user_b', state: 'Andhra Pradesh', status: 'active' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow ghost field injection',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/alerts/alert_2',
    payload: { ownerId: 'user_a', isAdmin: true, state: 'Telangana' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Path variable ID poisoning',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/alerts/invalid!@#id$' + 'a'.repeat(150),
    payload: { ownerId: 'user_a' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'State allowlist violation outside AP/Telangana',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/marketObservations/obs_1',
    payload: { ownerId: 'user_a', state: 'Karnataka', modalPrice: 2200 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Negative price / inverted min-max poisoning',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/marketObservations/obs_2',
    payload: { ownerId: 'user_a', state: 'Andhra Pradesh', modalPrice: -500, minPrice: 3000, maxPrice: 2000 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client-forged createdAt timestamp',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/soilReports/soil_1',
    payload: { ownerId: 'user_a', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable ownerId/createdAt mutation on update',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'update',
    path: '/users/user_a/listings/list_1',
    payload: { ownerId: 'user_c' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal state unlocking (sold -> active)',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'update',
    path: '/users/user_a/listings/sold_listing',
    payload: { status: 'active' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Resource exhaustion notes string (>300 chars)',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'update',
    path: '/users/user_a/marketObservations/obs_1',
    payload: { notes: 'X'.repeat(10000) },
    expected: 'PERMISSION_DENIED',
  },
];
