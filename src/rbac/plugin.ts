/* eslint-disable @typescript-eslint/no-explicit-any */
import type { App, DirectiveBinding } from 'vue';
import { watch } from 'vue';
import { createRbac, RBAC_KEY } from './engine';
import type { RbacApi } from './engine';
import type { RbacOptions, RbacExpr, PermissionSource, Perm } from './types';

function normalize(binding: DirectiveBinding): RbacExpr {
  return binding.value as RbacExpr;
}

function ensureOriginalDisplayStored(el: HTMLElement) {
  if (!(el as any)._rbacOriginalDisplay) {
    const cs = getComputedStyle(el);
    (el as any)._rbacOriginalDisplay =
      cs.display === 'none' ? '' : cs.display || '';
  }
  return (el as any)._rbacOriginalDisplay as string;
}

function apply(
  el: HTMLElement,
  allowed: boolean,
  mode: 'remove' | 'hide' | 'disable'
) {
  const original = ensureOriginalDisplayStored(el);

  switch (mode) {
    case 'disable': {
      // NEVER hide in disable mode; always restore display
      el.style.display = original;
      (el as any).disabled = !allowed;
      el.setAttribute('aria-disabled', String(!allowed));
      if (!allowed) el.classList.add('is-disabled');
      else el.classList.remove('is-disabled');
      break;
    }
    case 'remove': {
      // If not allowed: remove once. If allowed: ensure visible.
      if (!allowed && el.parentNode) {
        el.parentNode.removeChild(el);
      } else {
        el.style.display = original;
      }
      break;
    }
    case 'hide':
    default: {
      el.style.display = allowed ? original : 'none';
      break;
    }
  }
}

type RbacForDirective = Pick<RbacApi, 'can' | 'onAuthChanged' | 'state'>;

function vCanDirective(rbac: RbacForDirective) {
  return {
    mounted(el: HTMLElement, binding: DirectiveBinding) {
      ensureOriginalDisplayStored(el);

      const expr = normalize(binding);
      const requested: 'remove' | 'hide' | 'disable' = binding.modifiers.remove
        ? 'remove'
        : binding.modifiers.disable
        ? 'disable'
        : 'hide';

      // Defer ONLY for remove; disable should not hide pre-ready
      const actualMode = (): 'remove' | 'hide' | 'disable' =>
        !rbac.state.ready && requested === 'remove' ? 'hide' : requested;

      apply(el, rbac.can(expr), actualMode());

      const offUser = rbac.onAuthChanged(() => {
        apply(el, rbac.can(expr), actualMode());
      });

      const stopWatch = watch(
        () => [rbac.state.updatedAt, rbac.state.perms.size, rbac.state.ready],
        () => apply(el, rbac.can(expr), actualMode())
      );

      (el as any)._rbacClean = () => {
        offUser();
        stopWatch();
      };
    },

    updated(el: HTMLElement, binding: DirectiveBinding) {
      ensureOriginalDisplayStored(el);
      const expr = normalize(binding);
      const requested: 'remove' | 'hide' | 'disable' = binding.modifiers.remove
        ? 'remove'
        : binding.modifiers.disable
        ? 'disable'
        : 'hide';
      const mode =
        !rbac.state.ready && requested === 'remove' ? 'hide' : requested;
      apply(el, rbac.can(expr), mode);
    },

    unmounted(el: HTMLElement) {
      (el as any)._rbacClean?.();
      delete (el as any)._rbacClean;
    },
  };
}

export function createRbacPlugin(
  options: RbacOptions,
  sources: {
    api?: PermissionSource;
    cache?: PermissionSource;
    memory?: PermissionSource;
  }
) {
  const rbac = createRbac(options, sources);

  return {
    install(app: App) {
      app.provide(RBAC_KEY, rbac);
      app.directive('can', vCanDirective(rbac));
      app.config.globalProperties.$can = rbac.can;

      // 🔧 Expose to console
      const g = globalThis as any;
      g.rbac = rbac; // full API if you need it

      // Shorthands
      g.addAuthz = (perms: Perm | Perm[], opts?: { persist?: boolean }) =>
        rbac.dev.addAuthz(perms, opts);
      g.removeAuthz = (perms: Perm | Perm[], opts?: { persist?: boolean }) =>
        rbac.dev.removeAuthz(perms, opts);
      g.clearAuthz = (opts?: { persist?: boolean }) =>
        rbac.dev.clearAuthz(opts);

      // Optional: keep a typed handle for boot/refresh
      (app as any)._rbac = rbac;
    },
  };
}

declare global {
  // eslint-disable-next-line no-var
  var rbac: RbacApi | undefined;
  // eslint-disable-next-line no-var
  var addAuthz:
    | ((
        perms: string | string[],
        opts?: { persist?: boolean }
      ) => Promise<void>)
    | undefined;
  // eslint-disable-next-line no-var
  var removeAuthz:
    | ((
        perms: string | string[],
        opts?: { persist?: boolean }
      ) => Promise<void>)
    | undefined;
  // eslint-disable-next-line no-var
  var clearAuthz: ((opts?: { persist?: boolean }) => Promise<void>) | undefined;
}

// Optional typing for this.$can
declare module 'vue' {
  interface ComponentCustomProperties {
    $can: (expr: RbacExpr, ctx?: unknown) => boolean;
  }
}
