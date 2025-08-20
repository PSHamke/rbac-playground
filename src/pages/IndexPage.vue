<!-- eslint-disable @typescript-eslint/no-explicit-any -->
<template>
  <q-page class="q-pa-lg column q-gutter-md">
    <!-- ------- Auth controls ------- -->
    <div class="row q-gutter-sm items-center">
      <q-input
        dense
        outlined
        style="max-width: 260px"
        v-model="userId"
        label="User ID (e.g., admin / user)"
      />
      <q-btn color="primary" label="Login / Switch User" @click="login" />
      <q-btn
        color="secondary"
        label="Refresh Perms (API)"
        @click="refresh"
        :disable="!state.user"
      />
      <q-badge outline :label="state.ready ? 'RBAC ready' : 'loading…'" />
    </div>

    <!-- ------- Current state ------- -->
    <q-card>
      <q-card-section>
        <div class="text-subtitle2">User</div>
        <div class="text-body2">{{ state.user?.id ?? '-' }}</div>
      </q-card-section>
      <q-separator />
      <q-card-section>
        <div class="text-subtitle2">Permissions ({{ state.perms.size }})</div>
        <div class="text-body2">
          {{ Array.from(state.perms).join(', ') || '-' }}
        </div>
      </q-card-section>
      <q-separator />
      <q-card-section class="text-caption">
        source: {{ state.source ?? '-' }} | updatedAt:
        {{ state.updatedAt ?? '-' }}
      </q-card-section>
    </q-card>

    <!-- ------- Directive: default (hide until ready, then respect mode) ------- -->
    <div class="row q-gutter-sm">
      <!-- SIMPLE: single perm -->
      <q-btn
        color="primary"
        label="Button X (v-can)"
        v-can="'auth_see_button_x'"
      />
      <!-- ANY: any of listed perms -->
      <q-btn
        color="secondary"
        label="Any(X|Y)"
        v-can="{ any: ['auth_see_button_x', 'auth_see_button_y'] }"
      />
      <!-- ALL: must have both -->
      <q-btn
        color="accent"
        label="All(X&Y)"
        v-can="{ all: ['auth_see_button_x', 'auth_see_button_y'] }"
      />
      <!-- NOT: must NOT have -->
      <q-btn
        color="negative"
        label="Not(BANNED)"
        v-can="{ not: ['auth_banned'] }"
      />
      <!-- CONDITION: extra runtime predicate -->
      <q-btn
        color="positive"
        label="Condition(ctx)"
        v-can="{ condition: cond }"
      />
    </div>

    <!-- ------- Modes: hide / disable / remove (deferred) ------- -->
    <div class="row q-gutter-sm">
      <q-btn
        color="primary"
        label="Hide if no 'auth_manage'"
        v-can.hide="'auth_manage'"
      />
      <q-btn
        color="warning"
        label="Disable if no 'auth_approve'"
        v-can.disable="'auth_approve'"
      />
      <q-btn
        color="negative"
        label="Remove if no 'auth_dangerous'"
        v-can.remove="'auth_dangerous'"
      />
      <!-- NOTE: 'remove' acts like 'hide' until RBAC state.ready === true -->
    </div>

    <!-- ------- Script API (useRbac) ------- -->
    <q-card>
      <q-card-section class="row items-center q-gutter-sm">
        <q-badge
          color="primary"
          :label="can('auth_manage') ? 'can: manage' : 'cannot: manage'"
        />
        <q-badge
          color="orange"
          :label="
            can({ all: ['auth_see_button_x', 'auth_reports'] })
              ? 'can: all(X & reports)'
              : 'cannot: all(X & reports)'
          "
        />
        <q-btn color="primary" label="Run guarded action" @click="runAction" />
      </q-card-section>
    </q-card>

    <!-- ------- Global $can (Options API-style example) ------- -->
    <q-card>
      <q-card-section>
        <div class="text-subtitle2">Global $can example</div>
        <div>{{ globalCanExample }}</div>
      </q-card-section>
    </q-card>
  </q-page>
</template>

<script setup lang="ts">
import { computed, ref, getCurrentInstance } from 'vue';
import { useRbac } from '../rbac/engine';
import type { UserIdentity } from '../rbac/types';

const { state, setUser, can, cannot, refresh } = useRbac();

const userId = ref('admin'); // try 'admin' or 'user' based on your mock/API

async function login() {
  const u: UserIdentity = { id: userId.value };
  setUser(u); // triggers boot (cache -> background refresh), defer-remove safe
  await refresh(); // force immediate API refresh (optional)
}

// Condition function example (receives optional ctx you pass from template)
function cond() {
  // any runtime predicate you want (time, app state, etc.)
  return can('auth_see_button_x') && !can('auth_banned');
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function runAction(this: any) {
  if (
    cannot({ all: ['auth_see_button_x', 'auth_reports'], not: ['auth_banned'] })
  ) {
    this.$q?.notify?.({ type: 'negative', message: 'Not allowed' });
    return;
  }
  this.$q?.notify?.({ type: 'positive', message: 'Action executed' });
}

// Global $can usage (like in Options API)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const app = getCurrentInstance()!.appContext.config.globalProperties as any;
const globalCanExample = computed(() =>
  app.$can?.('auth_see_button_x')
    ? 'this.$can says: allowed'
    : 'this.$can says: not allowed'
);
</script>
