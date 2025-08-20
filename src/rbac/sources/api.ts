import type { PermissionSource, PermissionBundle } from '../types';

export function apiSource(
  fetchPerms: (userId: string | number) => Promise<string[]>
): PermissionSource {
  return {
    name: 'api',
    async load({ userId }) {
      const perms = await fetchPerms(userId); // e.g. ["auth_see_button_x", ...]
      const bundle: PermissionBundle = {
        userId,
        perms,
        updatedAt: Date.now(),
      };
      return bundle;
    },
  };
}
