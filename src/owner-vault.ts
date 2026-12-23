import type { User } from 'firebase/auth';
import { doc, getDoc, type Firestore } from 'firebase/firestore';

export const OWNER_VAULT_APP_NAME = 'harsh-bet-owner-vault-v1';
export const OWNER_VAULT_SCHEMA_VERSION = 1 as const;

export interface OwnerVaultMembership {
  readonly vaultId: string;
  readonly schemaVersion: 1;
  readonly status: 'active';
}

export class OwnerVaultAccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OwnerVaultAccessError';
  }
}

export function parseOwnerVaultMembership(value: unknown): OwnerVaultMembership | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  if (candidate.schemaVersion !== OWNER_VAULT_SCHEMA_VERSION || candidate.status !== 'active') return null;
  if (typeof candidate.vaultId !== 'string' || !/^[A-Za-z0-9_-]{12,128}$/.test(candidate.vaultId)) {
    return null;
  }
  return {
    vaultId: candidate.vaultId,
    schemaVersion: OWNER_VAULT_SCHEMA_VERSION,
    status: 'active',
  };
}

/**
 * Copy, never move, an existing Firebase Auth session into the shared named
 * app. Keeping the legacy value provides a rollback path for older routes.
 */
export function adoptSharedAuthSession(
  apiKey: string,
  legacyAppNames: readonly string[],
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = typeof localStorage === 'undefined'
    ? undefined
    : localStorage,
): void {
  if (!storage) return;
  try {
    const prefix = `firebase:authUser:${apiKey}`;
    const sharedKey = `${prefix}:${OWNER_VAULT_APP_NAME}`;
    if (storage.getItem(sharedKey)) return;
    for (const legacyName of legacyAppNames) {
      const session = storage.getItem(`${prefix}:${legacyName}`);
      if (!session) continue;
      storage.setItem(sharedKey, session);
      return;
    }
  } catch {
    // Browsers that block persistence simply require another sign-in.
  }
}

/** Resolve a verified Google session before any private recipe data is read. */
export async function resolveOwnerVault(
  firestore: Firestore,
  user: User,
): Promise<OwnerVaultMembership> {
  let token;
  try {
    token = await user.getIdTokenResult();
  } catch {
    throw new OwnerVaultAccessError(
      'Couldn’t verify that sign-in. Try again.',
    );
  }

  if (
    token.signInProvider !== 'google.com'
    || typeof token.claims.email !== 'string'
    || token.claims.email_verified !== true
  ) {
    throw new OwnerVaultAccessError(
      'Sign in with Google again to sync.',
    );
  }

  const snapshot = await getDoc(doc(firestore, 'owner_vault_members', user.uid));
  const membership = snapshot.exists() ? parseOwnerVaultMembership(snapshot.data()) : null;
  if (!membership) {
    throw new OwnerVaultAccessError(
      'Sync is only set up for the site owner. What you save here stays in this browser.',
    );
  }
  return membership;
}
