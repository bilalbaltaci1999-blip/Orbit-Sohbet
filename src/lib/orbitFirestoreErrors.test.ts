import { describe, expect, it, vi } from 'vitest';

vi.mock('./firebase', () => ({
  auth: { currentUser: null },
  db: {},
  handleFirestoreError: vi.fn(),
  OperationType: {
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    GET: 'get',
    LIST: 'list',
    WRITE: 'write',
  },
}));

import { translateOrbitFirestoreError } from './orbitFirestore';

describe('translateOrbitFirestoreError', () => {
  it('translates Firebase permission, auth, size, and network errors into Turkish diagnostics', () => {
    expect(
      translateOrbitFirestoreError(
        { code: 'permission-denied', message: 'Missing or insufficient permissions' },
        'Varsayılan hata'
      )
    ).toContain('izinleri doğrulanamadı');

    expect(
      translateOrbitFirestoreError({ code: 'unauthenticated' }, 'Varsayılan hata')
    ).toContain('Oturumun doğrulanamadı');

    expect(
      translateOrbitFirestoreError({ code: 'resource-exhausted' }, 'Varsayılan hata')
    ).toContain('boyut sınırını aşıyor');

    expect(
      translateOrbitFirestoreError({ code: 'unavailable' }, 'Varsayılan hata')
    ).toContain('zaman aşımına');

    expect(translateOrbitFirestoreError(new Error('unknown'), 'Varsayılan hata')).toBe(
      'Varsayılan hata'
    );
  });
});
