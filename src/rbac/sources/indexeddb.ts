import type { PermissionSource, PermissionBundle } from '../types';
import { idbGet, idbPut, idbDel } from '../storage/idb';

const key = (u: string | number) => `authz:${u}`;

export function indexedDbSource(defaultTtlMs: number): PermissionSource {
  return {
    name: 'indexeddb',
    async load({ userId }) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const row = await idbGet<any>(key(userId));
      if (!row) return null;
      const b: PermissionBundle = {
        userId: row.userId,
        perms: row.perms ?? [],
        updatedAt: row.updatedAt ?? 0,
        ttlMs: row.ttlMs ?? defaultTtlMs,
      };
      return b;
    },
    async save(bundle) {
      await idbPut(key(bundle.userId), bundle);
    },
    async invalidate(userId) {
      await idbDel(key(userId));
    },
  };
}
