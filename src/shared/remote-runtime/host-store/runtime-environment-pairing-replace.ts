import type { PairingOffer } from '../pairing/mobile-relay-pairing-offer'
import {
  createEnvironmentFromPairingOffer,
  PersistedRuntimeEnvironmentSchema,
  type KnownRuntimeEnvironment
} from '../host-catalog/runtime-environments'
import {
  normalizeRemoteRuntimeProxyUrl,
  resolveRemoteRuntimeProxyUpdate
} from '../proxy/remote-runtime-proxy-url'
import {
  getPairingConnectionDependency,
  resolveEnvironmentFromStore
} from './runtime-environment-selection'
import {
  readEnvironmentStore,
  readPersistedEnvironmentStore,
  writeEnvironmentStore
} from './runtime-environment-store-file'
import { RuntimeEnvironmentStoreError } from './runtime-environment-store-records'
import {
  readCurrentRuntimeEnvironmentSidecarEntry,
  writeRuntimeEnvironmentSidecarEntry
} from './runtime-environment-sidecar'
import { findEnvironmentWithHostKey } from '../host-catalog/runtime-environment-host-key-match'

export function validateRequestedProxyUrl(proxyUrl: string | undefined): string | undefined {
  if (proxyUrl === undefined) {
    return undefined
  }
  const normalized = normalizeRemoteRuntimeProxyUrl(proxyUrl)
  if (!normalized.ok) {
    throw new RuntimeEnvironmentStoreError('invalid_argument', normalized.message)
  }
  return normalized.value
}

/** Swaps a saved server's pairing in place, keeping its id, name and history. */
export function replaceEnvironmentPairing(
  userDataPath: string,
  selector: string,
  offer: PairingOffer,
  args: {
    now: number
    runtimeId?: string
    hostPlatform?: NodeJS.Platform
    connectionDependency?: 'ssh-tunnel'
    proxyUrl?: string
    expectedPairingRevision?: number
  }
): KnownRuntimeEnvironment {
  const requestedProxyUrl = validateRequestedProxyUrl(args.proxyUrl)
  const store = readPersistedEnvironmentStore(userDataPath)
  const existing = resolveEnvironmentFromStore(store, selector)
  const previousPairingRevision = existing.pairingRevision ?? existing.createdAt
  if (
    args.expectedPairingRevision !== undefined &&
    previousPairingRevision !== args.expectedPairingRevision
  ) {
    throw new RuntimeEnvironmentStoreError(
      'invalid_argument',
      'Environment pairing changed before the update could be saved.'
    )
  }
  const existingEntry = readCurrentRuntimeEnvironmentSidecarEntry(userDataPath, existing)
  const proxyUpdate = resolveRemoteRuntimeProxyUpdate(existingEntry?.proxyUrl, requestedProxyUrl)
  if (!proxyUpdate.ok) {
    throw new RuntimeEnvironmentStoreError('invalid_argument', proxyUpdate.message)
  }
  const proxyUrl = proxyUpdate.value
  const environment = createEnvironmentFromPairingOffer({
    id: existing.id,
    name: existing.name,
    now: existing.createdAt,
    offer,
    runtimeId: args.runtimeId ?? existing.runtimeId,
    hostPlatform:
      args.hostPlatform ?? findEnvironmentWithHostKey([existing], offer.publicKeyB64)?.hostPlatform,
    ...(existing.source ? { source: existing.source } : {}),
    ...getPairingConnectionDependency(args.connectionDependency, offer)
  })
  const next = {
    ...environment,
    createdAt: existing.createdAt,
    updatedAt: args.now,
    pairingRevision: Math.max(args.now, previousPairingRevision + 1),
    lastUsedAt: existing.lastUsedAt
  }
  const persistedNext = PersistedRuntimeEnvironmentSchema.parse(next)
  const environments = store.environments
    .map((entry) => (entry.id === existing.id ? persistedNext : entry))
    .sort((a, b) => a.name.localeCompare(b.name))
  const { binding: _binding, proxyUrl: _existingProxyUrl, ...sidecarRest } = existingEntry ?? {}
  const nextSidecarState = {
    ...sidecarRest,
    ...(proxyUrl !== undefined ? { proxyUrl } : {})
  }
  const rebindsSidecar = existingEntry !== undefined || proxyUrl !== undefined
  if (rebindsSidecar) {
    writeRuntimeEnvironmentSidecarEntry(
      userDataPath,
      store.environments,
      existing,
      nextSidecarState,
      persistedNext
    )
  }
  writeEnvironmentStore(userDataPath, {
    version: 1,
    environments
  })
  if (rebindsSidecar) {
    writeRuntimeEnvironmentSidecarEntry(userDataPath, environments, persistedNext, nextSidecarState)
  }
  return resolveEnvironmentFromStore(readEnvironmentStore(userDataPath), existing.id)
}
