import type { PermissionSource, PermissionBundle } from '../types';

export function memorySource(): PermissionSource {
  const mem: Record<string, PermissionBundle> = {};
  const k = (u: string | number) => String(u);
  return {
    name: 'memory',
    async load({ userId }) {
      return mem[k(userId)] ?? null;
    },
    async save(bundle) {
      mem[k(bundle.userId)] = bundle;
    },
    async invalidate(userId) {
      delete mem[k(userId)];
    },
  };
}
