export type Perm = string; // e.g. "auth_see_button_x"

export type RbacExpr =
  | Perm
  | Perm[]
  | {
      any?: Perm[]; // pass if has ANY
      all?: Perm[]; // pass if has ALL
      not?: Perm[]; // fail if has ANY of these
      condition?: (ctx?: unknown) => boolean;
    };

export interface UserIdentity {
  id: string | number;
}

export interface PermissionBundle {
  userId: string | number;
  perms: Perm[];
  updatedAt: number; // epoch ms
  ttlMs?: number; // cache trusted window
}

export interface RbacOptions {
  getUser?: () => UserIdentity | null;
  preferCache?: boolean; // default: true
  defaultTtlMs?: number; // default: 10 * 60 * 1000
}

export interface PermissionSource {
  name: 'api' | 'indexeddb' | 'memory';
  load(opts: { userId: string | number }): Promise<PermissionBundle | null>;
  save?(bundle: PermissionBundle): Promise<void>;
  invalidate?(userId: string | number): Promise<void>;
}
