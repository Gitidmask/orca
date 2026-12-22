import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { removeTempDirs } from '../../testing/remove-temp-dirs.test-support'
import {
  getPreferredPairedRuntimeConnection,
  redactRuntimeEnvironment
} from '../host-catalog/runtime-environments'
import { encodePairingOffer } from '../pairing/pairing'
import {
  addOrUpdateEnvironmentFromPairingCode,
  listEnvironments,
  markEnvironmentUsed,
  updateEnvironmentFromPairingCode
} from './runtime-environment-store-operations'
import { getEnvironmentStorePath } from './runtime-environment-store-records'
import { getRuntimeEnvironmentSidecarPath } from './runtime-environment-sidecar'

const tempDirs: string[] = []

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

function pairingCode(seed: number, deviceToken = `token-${seed}`): string {
  return encodePairingOffer({
    v: 2,
    endpoint: `ws://127.0.0.1:${41000 + seed}/runtime`,
    publicKeyB64: Buffer.alloc(32, seed).toString('base64'),
    deviceToken,
    scope: 'runtime'
  })
}

function sidecarEntryProxy(userDataPath: string, environmentId: string): unknown {
  const raw: unknown = JSON.parse(
    readFileSync(getRuntimeEnvironmentSidecarPath(userDataPath), 'utf8')
  )
  if (!isRecord(raw) || !isRecord(raw.entries)) {
    return undefined
  }
  const entry = raw.entries[environmentId]
  return isRecord(entry) ? entry.proxyUrl : undefined
}

describe('per-host proxy in the environment sidecar', () => {
  let userDataPath: string

  beforeEach(() => {
    userDataPath = mkdtempSync(join(tmpdir(), 'orca-environment-proxy-'))
    tempDirs.push(userDataPath)
  })

  afterEach(async () => {
    await removeTempDirs(tempDirs.splice(0))
  })

  it('stores the proxy only in the sidecar and keeps it through main-store writes', () => {
    const args = {
      name: 'home',
      pairingCode: pairingCode(1),
      proxyUrl: '127.0.0.1:7890'
    }
    const result = addOrUpdateEnvironmentFromPairingCode(userDataPath, args)

    expect(proxyUrlOf(result.environment)).toBe('http://127.0.0.1:7890')
    expect(sidecarEntryProxy(userDataPath, result.environment.id)).toBe('http://127.0.0.1:7890')
    expect(readFileSync(getEnvironmentStorePath(userDataPath), 'utf8')).not.toContain('proxyUrl')

    markEnvironmentUsed(userDataPath, result.environment.id, {
      runtimeId: 'runtime-2',
      now: 200
    })
    const listed = listEnvironments(userDataPath)
    expect(proxyUrlOf(listed[0])).toBe('http://127.0.0.1:7890')
    expect(proxyUrlOf(getPreferredPairedRuntimeConnection(listed[0]!))).toBe(
      'http://127.0.0.1:7890'
    )
    expect(readFileSync(getEnvironmentStorePath(userDataPath), 'utf8')).not.toContain('proxyUrl')
  })

  it('normalizes HTTP, HTTPS, and SOCKS5 proxies while redacting credentials from public views', () => {
    const httpArgs = {
      name: 'http-host',
      pairingCode: pairingCode(1),
      proxyUrl: 'http://alice:s3cret@127.0.0.1:7890'
    }
    const httpsArgs = {
      name: 'https-host',
      pairingCode: pairingCode(2),
      proxyUrl: 'https://proxy.example:8443'
    }
    const socksArgs = {
      name: 'socks-host',
      pairingCode: pairingCode(3),
      proxyUrl: 'socks5://bob:hunter2@127.0.0.1:1080'
    }

    const httpHost = addOrUpdateEnvironmentFromPairingCode(userDataPath, httpArgs).environment
    const httpsHost = addOrUpdateEnvironmentFromPairingCode(userDataPath, httpsArgs).environment
    const socksHost = addOrUpdateEnvironmentFromPairingCode(userDataPath, socksArgs).environment

    expect(proxyUrlOf(httpHost)).toBe('http://alice:s3cret@127.0.0.1:7890')
    expect(proxyUrlOf(httpsHost)).toBe('https://proxy.example:8443')
    expect(proxyUrlOf(socksHost)).toBe('socks5://bob:hunter2@127.0.0.1:1080')

    const publicHttp = proxyUrlOf(redactRuntimeEnvironment(httpHost))
    const publicSocks = proxyUrlOf(redactRuntimeEnvironment(socksHost))
    expect(publicHttp).toContain('127.0.0.1:7890')
    expect(publicHttp).not.toContain('alice')
    expect(publicHttp).not.toContain('s3cret')
    expect(publicSocks).toContain('127.0.0.1:1080')
    expect(publicSocks).not.toContain('bob')
    expect(publicSocks).not.toContain('hunter2')
  })

  it('keeps hosts isolated and preserves, updates, or clears the sidecar proxy on re-pair', () => {
    const hostAArgs = {
      name: 'host-a',
      pairingCode: pairingCode(1),
      proxyUrl: 'http://127.0.0.1:7890'
    }
    const hostA = addOrUpdateEnvironmentFromPairingCode(userDataPath, hostAArgs)
    const hostB = addOrUpdateEnvironmentFromPairingCode(userDataPath, {
      name: 'host-b',
      pairingCode: pairingCode(2)
    })

    const connectionA = getPreferredPairedRuntimeConnection(hostA.environment)
    const connectionB = getPreferredPairedRuntimeConnection(hostB.environment)
    expect(proxyUrlOf(connectionA)).toBe('http://127.0.0.1:7890')
    expect(proxyUrlOf(connectionB)).toBeUndefined()

    const preserved = updateEnvironmentFromPairingCode(userDataPath, hostA.environment.id, {
      pairingCode: pairingCode(1, 'token-renewed'),
      now: 300
    })
    expect(proxyUrlOf(preserved)).toBe('http://127.0.0.1:7890')
    expect(sidecarEntryProxy(userDataPath, hostA.environment.id)).toBe('http://127.0.0.1:7890')

    const updatedArgs = {
      pairingCode: pairingCode(1, 'token-updated'),
      now: 400,
      proxyUrl: 'socks5://127.0.0.1:1080'
    }
    const updated = updateEnvironmentFromPairingCode(
      userDataPath,
      hostA.environment.id,
      updatedArgs
    )
    expect(proxyUrlOf(updated)).toBe('socks5://127.0.0.1:1080')

    const clearedArgs = {
      pairingCode: pairingCode(1, 'token-direct'),
      now: 500,
      proxyUrl: ''
    }
    const cleared = updateEnvironmentFromPairingCode(
      userDataPath,
      hostA.environment.id,
      clearedArgs
    )
    expect(proxyUrlOf(cleared)).toBeUndefined()
    expect(sidecarEntryProxy(userDataPath, hostA.environment.id)).toBeUndefined()
    expect(proxyUrlOf(getPreferredPairedRuntimeConnection(hostB.environment))).toBeUndefined()
  })

  it('rejects unsupported proxy protocols before writing an environment', () => {
    const unsupported = {
      name: 'bad',
      pairingCode: pairingCode(1),
      proxyUrl: 'socks4://127.0.0.1:1080'
    }
    expect(() => addOrUpdateEnvironmentFromPairingCode(userDataPath, unsupported)).toThrow()
    expect(listEnvironments(userDataPath)).toEqual([])
  })
})
