// @orca-isolated-worker -- uses inline environment store and closes process-wide store owner.
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { removeTempDirs } from '../../../../shared/testing/remove-temp-dirs.test-support'
import { listEnvironments } from '../../../../shared/remote-runtime/host-store/runtime-environment-store'
import { getEnvironmentStorePath } from '../../../../shared/remote-runtime/host-store/runtime-environment-store-records'
import { getRuntimeEnvironmentSidecarPath } from '../../../../shared/remote-runtime/host-store/runtime-environment-sidecar'
import {
  closeEnvironmentStore,
  useInlineEnvironmentStoreForCli
} from '../../../../shared/remote-runtime/host-store/runtime-environment-store-worker-client'
import { encodePairingOffer } from '../../../../shared/remote-runtime/pairing/pairing'
import { pairedRuntimeConnectionToken } from '../../../../shared/remote-runtime/pairing/paired-runtime-connection'
import { RemoteRuntimeClientError } from '../../../../shared/remote-runtime/remote-runtime-client-error'
import {
  EXCHANGE_PAIRING_TICKET_METHOD,
  PAIRING_TICKET_EXCHANGE_RUNTIME_CAPABILITY
} from '../../../../shared/remote-runtime/pairing/ticket-exchange-capability'
import { ExchangePairingTicketParamsSchema } from '../../../../shared/remote-runtime/pairing/ticket-exchange-contract'
import { RUNTIME_PROTOCOL_VERSION } from '../../../../shared/remote-runtime/protocol/protocol-version'
import type { sendRemoteRuntimeRequestOnSocket } from '../../../../shared/remote-runtime/requests/remote-runtime-request-socket'
import { DeviceRegistry } from '../../../runtime/rpc/server/pairing/device-registry'
import {
  verifyAndAddRuntimeEnvironmentFromPairingCode,
  verifyAndRepairRuntimeEnvironmentFromPairingCode
} from './runtime-environment-pairing-verification'

const { send } = vi.hoisted(() => ({ send: vi.fn<typeof sendRemoteRuntimeRequestOnSocket>() }))
vi.mock('../../../../shared/remote-runtime/requests/remote-runtime-request-socket', () => ({
  sendRemoteRuntimeRequestOnSocket: send
}))

const tempDirs: string[] = []
const sent: { method: string; proxyUrl?: string }[] = []

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function proxyUrlOf(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return undefined
  }
  const proxyUrl = value.proxyUrl
  return typeof proxyUrl === 'string' ? proxyUrl : undefined
}

function pairingCode(seed: number, deviceToken: string): string {
  return encodePairingOffer({
    v: 2,
    endpoint: `wss://host-${seed}.example/runtime`,
    publicKeyB64: Buffer.alloc(32, seed).toString('base64'),
    deviceToken,
    scope: 'runtime'
  })
}

function nextDeviceLink(registry: DeviceRegistry) {
  const link = registry.getOrCreatePendingDevice('Runtime', 'runtime')
  registry.updateLastSeen(link.deviceId)
  return link
}

// The host side is the real registry; only the socket between the two is in-process.
function serveFrom(registry: DeviceRegistry): void {
  send.mockImplementation(async (connection, method, params) => {
    sent.push({ method, proxyUrl: proxyUrlOf(connection) })
    const token = pairedRuntimeConnectionToken(connection)
    const device = registry.validateToken(token)
    if (!device) {
      throw new RemoteRuntimeClientError('unauthorized', 'unauthorized')
    }
    if (method === EXCHANGE_PAIRING_TICKET_METHOD) {
      const { deviceToken } = ExchangePairingTicketParamsSchema.parse(params)
      registry.exchangePairingTicket(device.deviceId, token, deviceToken)
    }
    const status = {
      runtimeId: 'host-runtime',
      rendererGraphEpoch: 0,
      graphStatus: 'ready',
      authoritativeWindowId: null,
      liveTabCount: 0,
      liveLeafCount: 0,
      runtimeProtocolVersion: RUNTIME_PROTOCOL_VERSION,
      minCompatibleRuntimeClientVersion: RUNTIME_PROTOCOL_VERSION,
      capabilities: [PAIRING_TICKET_EXCHANGE_RUNTIME_CAPABILITY],
      deviceId: device.deviceId
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: callers read status.get or only `ok` of the exchange reply.
    return { id: '1', ok: true, result: status as never, _meta: { runtimeId: 'host-runtime' } }
  })
}

function readSidecarProxy(userDataPath: string, environmentId: string): unknown {
  const raw: unknown = JSON.parse(
    readFileSync(getRuntimeEnvironmentSidecarPath(userDataPath), 'utf8')
  )
  if (!isRecord(raw) || !isRecord(raw.entries)) {
    return undefined
  }
  const entry = raw.entries[environmentId]
  return isRecord(entry) ? entry.proxyUrl : undefined
}

beforeAll(() => {
  useInlineEnvironmentStoreForCli()
})

beforeEach(() => {
  send.mockReset()
  sent.length = 0
})

afterEach(async () => {
  await removeTempDirs(tempDirs.splice(0))
})

afterAll(async () => {
  await closeEnvironmentStore()
})

it('uses the host proxy for verification, ticket exchange, saving, and later connection resolution', async () => {
  const clientDir = mkdtempSync(join(tmpdir(), 'orca-pairing-proxy-client-'))
  const hostDir = mkdtempSync(join(tmpdir(), 'orca-pairing-proxy-host-'))
  tempDirs.push(clientDir, hostDir)
  const registry = new DeviceRegistry(hostDir)
  const link = nextDeviceLink(registry)
  serveFrom(registry)
  const addArgs = {
    name: 'build',
    pairingCode: pairingCode(1, link.token),
    proxyUrl: '127.0.0.1:7890'
  }

  const result = await verifyAndAddRuntimeEnvironmentFromPairingCode(clientDir, addArgs)

  expect(result.ok).toBe(true)
  expect(sent.map((entry) => entry.method)).toEqual([
    'status.get',
    EXCHANGE_PAIRING_TICKET_METHOD,
    'status.get'
  ])
  expect(sent.map((entry) => entry.proxyUrl)).toEqual([
    'http://127.0.0.1:7890',
    'http://127.0.0.1:7890',
    'http://127.0.0.1:7890'
  ])
  const saved = (await listEnvironments(clientDir))[0]
  expect(proxyUrlOf(saved)).toBe('http://127.0.0.1:7890')
  expect(sidecarEntryProxy(clientDir, saved?.id ?? '')).toBe('http://127.0.0.1:7890')
  expect(readFileSync(getEnvironmentStorePath(clientDir), 'utf8')).not.toContain('proxyUrl')
})

it('rejects an invalid proxy before verification opens a socket or saves the host', async () => {
  const clientDir = mkdtempSync(join(tmpdir(), 'orca-pairing-proxy-client-'))
  const hostDir = mkdtempSync(join(tmpdir(), 'orca-pairing-proxy-host-'))
  tempDirs.push(clientDir, hostDir)
  const registry = new DeviceRegistry(hostDir)
  const link = nextDeviceLink(registry)
  serveFrom(registry)
  const addArgs = {
    name: 'build',
    pairingCode: pairingCode(1, link.token),
    proxyUrl: 'socks4://127.0.0.1:1080'
  }

  const result = await verifyAndAddRuntimeEnvironmentFromPairingCode(clientDir, addArgs)

  expect(result.ok).toBe(false)
  expect(sent).toEqual([])
  expect(await listEnvironments(clientDir)).toEqual([])
})

it('preserves, updates, and clears the proxy when repairing a host', async () => {
  const clientDir = mkdtempSync(join(tmpdir(), 'orca-pairing-proxy-client-'))
  const hostDir = mkdtempSync(join(tmpdir(), 'orca-pairing-proxy-host-'))
  tempDirs.push(clientDir, hostDir)
  const registry = new DeviceRegistry(hostDir)
  serveFrom(registry)

  const firstLink = nextDeviceLink(registry)
  const firstAddArgs = {
    name: 'build',
    pairingCode: pairingCode(1, firstLink.token),
    proxyUrl: 'http://127.0.0.1:7890'
  }
  const added = await verifyAndAddRuntimeEnvironmentFromPairingCode(clientDir, firstAddArgs)
  expect(added.ok).toBe(true)
  const environmentId = added.ok ? added.environment.id : ''
  sent.length = 0

  const secondLink = nextDeviceLink(registry)
  const preservedArgs = {
    selector: environmentId,
    pairingCode: pairingCode(1, secondLink.token)
  }
  const preserved = await verifyAndRepairRuntimeEnvironmentFromPairingCode(clientDir, preservedArgs)
  expect(preserved.ok).toBe(true)
  expect(sent.map((entry) => entry.proxyUrl)).toEqual([
    'http://127.0.0.1:7890',
    'http://127.0.0.1:7890',
    'http://127.0.0.1:7890'
  ])
  expect(sidecarEntryProxy(clientDir, environmentId)).toBe('http://127.0.0.1:7890')

  sent.length = 0
  const thirdLink = nextDeviceLink(registry)
  const updatedArgs = {
    selector: environmentId,
    pairingCode: pairingCode(1, thirdLink.token),
    proxyUrl: 'socks5://127.0.0.1:1080'
  }
  const updated = await verifyAndRepairRuntimeEnvironmentFromPairingCode(clientDir, updatedArgs)
  expect(updated.ok).toBe(true)
  expect(sent.map((entry) => entry.proxyUrl)).toEqual([
    'socks5://127.0.0.1:1080',
    'socks5://127.0.0.1:1080',
    'socks5://127.0.0.1:1080'
  ])
  expect(sidecarEntryProxy(clientDir, environmentId)).toBe('socks5://127.0.0.1:1080')

  sent.length = 0
  const fourthLink = nextDeviceLink(registry)
  const clearedArgs = {
    selector: environmentId,
    pairingCode: pairingCode(1, fourthLink.token),
    proxyUrl: ''
  }
  const cleared = await verifyAndRepairRuntimeEnvironmentFromPairingCode(clientDir, clearedArgs)
  expect(cleared.ok).toBe(true)
  expect(sent.map((entry) => entry.proxyUrl)).toEqual([undefined, undefined, undefined])
  expect(sidecarEntryProxy(clientDir, environmentId)).toBeUndefined()
})

it('reuses a saved host proxy when the same host is added again without a new proxy', async () => {
  const clientDir = mkdtempSync(join(tmpdir(), 'orca-pairing-proxy-client-'))
  const hostDir = mkdtempSync(join(tmpdir(), 'orca-pairing-proxy-host-'))
  tempDirs.push(clientDir, hostDir)
  const registry = new DeviceRegistry(hostDir)
  serveFrom(registry)

  const firstLink = nextDeviceLink(registry)
  const firstAddArgs = {
    name: 'build',
    pairingCode: pairingCode(1, firstLink.token),
    proxyUrl: 'http://127.0.0.1:7890'
  }
  const added = await verifyAndAddRuntimeEnvironmentFromPairingCode(clientDir, firstAddArgs)
  expect(added.ok).toBe(true)
  sent.length = 0

  const secondLink = nextDeviceLink(registry)
  const reAdded = await verifyAndAddRuntimeEnvironmentFromPairingCode(clientDir, {
    name: 'build',
    pairingCode: pairingCode(1, secondLink.token)
  })
  expect(reAdded.ok).toBe(true)
  expect(sent.map((entry) => entry.proxyUrl)).toEqual([
    'http://127.0.0.1:7890',
    'http://127.0.0.1:7890',
    'http://127.0.0.1:7890'
  ])
  const saved = (await listEnvironments(clientDir))[0]
  expect(proxyUrlOf(saved)).toBe('http://127.0.0.1:7890')
})

function sidecarEntryProxy(userDataPath: string, environmentId: string): unknown {
  return readSidecarProxy(userDataPath, environmentId)
}
