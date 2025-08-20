import { boot } from 'quasar/wrappers';
import { createRbacPlugin } from '../rbac/plugin';
import { apiSource } from '../rbac/sources/api';
import { indexedDbSource } from '../rbac/sources/indexeddb';
import { memorySource } from '../rbac/sources/memory';

// --- Replace with your real API call ---
// For playground, we'll mock by returning a static array after a short delay.
async function fetchPerms(userId: string | number): Promise<string[]> {
  // Use your token attach here if needed
  // const resp = await fetch(`/api/permissions?userId=${userId}`);
  // return await resp.json(); // plain string[] expected
  await new Promise((r) => setTimeout(r, 300));
  return userId === 'admin'
    ? [
        'auth_see_button_x',
        'auth_manage',
        'auth_reports',
        'auth_re_var',
        'auth_re_var2',
      ]
    : ['auth_see_button_x', 'auth_re_var2'];
}

export default boot(async ({ app }) => {
  app.use(
    createRbacPlugin(
      {
        getUser: () => null, // user set after login
        preferCache: true,
        defaultTtlMs: 10 * 60 * 1000,
      },
      {
        api: apiSource(fetchPerms),
        cache: indexedDbSource(10 * 60 * 1000),
        memory: memorySource(),
      }
    )
  );

  // boot once so cached permissions apply before first paint
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (app as any)._rbac.boot();
});
