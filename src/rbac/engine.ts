// src/rbac/engine.ts
import { reactive, inject } from 'vue';
import type {
  Perm,
  RbacExpr,
  UserIdentity,
  PermissionBundle,
  RbacOptions,
  PermissionSource,
} from './types';

export const RBAC_KEY = Symbol('RBAC');

export interface RbacApi {
  state: {
    user: UserIdentity | null;
    perms: Set<Perm>;
    source?: 'api' | 'indexeddb' | 'memory';
    updatedAt?: number;
    ready: boolean; // ← NEW: first-load completed
  };
  setUser(user: UserIdentity | null): void;
  can(expr: RbacExpr, ctx?: unknown): boolean;
  cannot(expr: RbacExpr, ctx?: unknown): boolean;
  boot(): Promise<void>;
  refresh(): Promise<void>;
  onAuthChanged(cb: (user: UserIdentity | null) => void): () => void;
  dev: {
    addAuthz(perms: Perm | Perm[], opts?: { persist?: boolean }): Promise<void>;
    removeAuthz(
      perms: Perm | Perm[],
      opts?: { persist?: boolean }
    ): Promise<void>;
    clearAuthz(opts?: { persist?: boolean }): Promise<void>;
  };
}

export function createRbac(
  options: RbacOptions,
  sources: {
    api?: PermissionSource;
    cache?: PermissionSource;
    memory?: PermissionSource;
  }
): RbacApi {
  const listeners = new Set<(u: UserIdentity | null) => void>();

  const s = reactive({
    user: options.getUser?.() ?? null,
    perms: new Set<Perm>(),
    source: undefined as RbacApi['state']['source'],
    updatedAt: undefined as number | undefined,
    ready: false, // ← NEW
  });

  const preferCache = options.preferCache ?? true;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const defaultTtlMs = options.defaultTtlMs ?? 10 * 60 * 1000;
  const bc =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel('rbac-authz')
      : null;

  const recompute = (bundle?: PermissionBundle) => {
    s.perms.clear();
    if (bundle) {
      bundle.perms?.forEach((p) => s.perms.add(p));
      s.updatedAt = bundle.updatedAt;
    }
  };

  const hasPerm = (p: Perm) => s.perms.has(p);

  const can = (expr: RbacExpr, ctx?: unknown): boolean => {
    if (!s.user) return false;
    if (typeof expr === 'string') return hasPerm(expr);
    if (Array.isArray(expr)) return expr.some(hasPerm); // ANY
    if (expr.any?.length && !expr.any.some(hasPerm)) return false;
    if (expr.all?.length && !expr.all.every(hasPerm)) return false;
    if (expr.not?.length && expr.not.some(hasPerm)) return false;
    if (expr.condition && !expr.condition(ctx)) return false;
    return true;
  };
  const cannot = (e: RbacExpr, ctx?: unknown) => !can(e, ctx);

  const setUser = (u: UserIdentity | null) => {
    s.user = u;
    s.ready = false; // ← NEW: defer remove during new session boot
    void api.boot();
    listeners.forEach((fn) => fn(s.user));
    bc?.postMessage({ type: 'user-changed' });
  };

  const loadFromCache = async (): Promise<PermissionBundle | null> => {
    if (!s.user || !sources.cache?.load) return null;
    const b = await sources.cache.load({ userId: s.user.id });
    if (!b) return null;
    s.source = 'indexeddb';
    recompute(b);
    return b;
  };

  const loadFromApi = async (): Promise<PermissionBundle | null> => {
    if (!s.user || !sources.api?.load) return null;
    const b = await sources.api.load({ userId: s.user.id });
    if (!b) return null;
    s.source = 'api';
    recompute(b);
    await sources.memory?.save?.(b);
    await sources.cache?.save?.(b);
    bc?.postMessage({ type: 'authz-updated', userId: s.user.id });
    return b;
  };

  // Multi-tab sync refreshes from cache
  bc?.addEventListener('message', () => {
    void loadFromCache();
  });

  const boot = async () => {
    if (!s.user) {
      s.perms.clear();
      s.ready = true;
      return;
    }

    if (preferCache) {
      await loadFromCache(); // instant UI if cached
      s.ready = true; // ← NEW: first pass completed
      void loadFromApi(); // background refresh
    } else {
      const live = await loadFromApi();
      s.ready = true; // ← NEW
      if (!live) await loadFromCache();
    }
  };

  const refresh = async () => {
    await loadFromApi();
  };

  const onAuthChanged = (cb: (u: UserIdentity | null) => void) => {
    listeners.add(cb);
    return () => listeners.delete(cb);
  };
  // ---------- DEV HELPERS ----------
  const norm = (perms: Perm | Perm[]) =>
    Array.isArray(perms) ? perms : [perms];

  const persistIfNeeded = async (persist?: boolean) => {
    if (!persist || !s.user) return;
    const bundle: PermissionBundle = {
      userId: s.user.id,
      perms: Array.from(s.perms),
      updatedAt: Date.now(),
      ttlMs: defaultTtlMs,
    };
    await sources.memory?.save?.(bundle);
    await sources.cache?.save?.(bundle);
    bc?.postMessage({ type: 'authz-updated', userId: s.user.id });
  };

  const dev = {
    async addAuthz(perms: Perm | Perm[], opts?: { persist?: boolean }) {
      for (const p of norm(perms)) s.perms.add(p);
      s.updatedAt = Date.now();
      await persistIfNeeded(opts?.persist);
    },
    async removeAuthz(perms: Perm | Perm[], opts?: { persist?: boolean }) {
      for (const p of norm(perms)) s.perms.delete(p);
      s.updatedAt = Date.now();
      await persistIfNeeded(opts?.persist);
    },
    async clearAuthz(opts?: { persist?: boolean }) {
      s.perms.clear();
      s.updatedAt = Date.now();
      if (opts?.persist && s.user) {
        const empty: PermissionBundle = {
          userId: s.user.id,
          perms: [],
          updatedAt: Date.now(),
          ttlMs: defaultTtlMs,
        };
        await sources.memory?.save?.(empty);
        await sources.cache?.save?.(empty);
        bc?.postMessage({ type: 'authz-updated', userId: s.user.id });
      }
    },
  };
  const api: RbacApi = {
    state: s,
    setUser,
    can,
    cannot,
    boot,
    refresh,
    onAuthChanged,
    dev,
  };
  return api;
}

export function useRbac(): RbacApi {
  const api = inject<RbacApi>(RBAC_KEY);
  if (!api)
    throw new Error('RBAC not provided. Call app.use(rbacPlugin(...)) first.');
  return api;
}
