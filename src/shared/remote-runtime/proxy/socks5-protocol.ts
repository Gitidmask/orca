import { lookup as dnsLookup } from 'node:dns'
import { isIP } from 'node:net'

export type Socks5TargetAddress = {
  type: 1 | 3 | 4
  bytes: Buffer
}

export type Socks5Credentials = {
  usesAuth: boolean
  usernameBytes: Buffer
  passwordBytes: Buffer
}

function decodeCredential(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function encodeIpv4(host: string): Buffer | null {
  const octets = host.split('.').map(Number)
  return octets.length === 4 &&
    octets.every((octet) => Number.isInteger(octet) && octet >= 0 && octet <= 255)
    ? Buffer.from(octets)
    : null
}

function encodeIpv6(host: string): Buffer | null {
  const address = host.split('%', 1)[0] ?? ''
  if (isIP(address) !== 6) {
    return null
  }
  const sections = address.split('::')
  if (sections.length > 2) {
    return null
  }
  const parseGroups = (value: string): number[] | null => {
    if (!value) {
      return []
    }
    const groups: number[] = []
    const parts = value.split(':')
    for (let index = 0; index < parts.length; index += 1) {
      const part = parts[index]!
      if (part.includes('.')) {
        if (index !== parts.length - 1) {
          return null
        }
        const octets = encodeIpv4(part)
        if (!octets) {
          return null
        }
        groups.push(octets.readUInt16BE(0), octets.readUInt16BE(2))
        continue
      }
      if (!/^[0-9a-f]{1,4}$/i.test(part)) {
        return null
      }
      groups.push(Number.parseInt(part, 16))
    }
    return groups
  }
  const left = parseGroups(sections[0] ?? '')
  const right = parseGroups(sections[1] ?? '')
  if (!left || !right) {
    return null
  }
  let groups: number[]
  if (sections.length === 2) {
    const missing = 8 - left.length - right.length
    if (missing < 1) {
      return null
    }
    groups = [...left, ...Array.from({ length: missing }, () => 0), ...right]
  } else {
    if (left.length !== 8) {
      return null
    }
    groups = left
  }
  if (groups.length !== 8) {
    return null
  }
  const bytes = Buffer.alloc(16)
  groups.forEach((group, index) => bytes.writeUInt16BE(group, index * 2))
  return bytes
}

function literalTargetAddress(host: string): Socks5TargetAddress | null {
  const family = isIP(host)
  if (family === 4) {
    const bytes = encodeIpv4(host)
    return bytes ? { type: 1, bytes } : null
  }
  if (family === 6) {
    const bytes = encodeIpv6(host)
    return bytes ? { type: 4, bytes } : null
  }
  return null
}

function domainTargetAddress(host: string): Socks5TargetAddress {
  const bytes = Buffer.from(host, 'utf8')
  if (bytes.length === 0 || bytes.length > 255) {
    throw new Error('SOCKS5 proxy target host is invalid.')
  }
  return { type: 3, bytes }
}

export function socks5Credentials(proxyUrl: URL): Socks5Credentials | null {
  const usernameBytes = Buffer.from(decodeCredential(proxyUrl.username), 'utf8')
  const passwordBytes = Buffer.from(decodeCredential(proxyUrl.password), 'utf8')
  if (usernameBytes.length > 255 || passwordBytes.length > 255) {
    return null
  }
  return {
    usesAuth: proxyUrl.username.length > 0 || proxyUrl.password.length > 0,
    usernameBytes,
    passwordBytes
  }
}

export function socks5Greeting(credentials: Socks5Credentials): Buffer {
  const methods = credentials.usesAuth ? [0x00, 0x02] : [0x00]
  return Buffer.from([0x05, methods.length, ...methods])
}

export function socks5AuthRequest(credentials: Socks5Credentials): Buffer {
  return Buffer.concat([
    Buffer.from([0x01, credentials.usernameBytes.length]),
    credentials.usernameBytes,
    Buffer.from([credentials.passwordBytes.length]),
    credentials.passwordBytes
  ])
}

export async function resolveSocks5TargetAddress(
  proxyProtocol: string,
  targetHost: string
): Promise<Socks5TargetAddress> {
  const literal = literalTargetAddress(targetHost)
  if (literal) {
    return literal
  }
  if (proxyProtocol === 'socks5h:') {
    return domainTargetAddress(targetHost)
  }
  const resolved = await new Promise<string>((resolve, reject) => {
    dnsLookup(targetHost, (error, address) => {
      if (error) {
        reject(new Error('Could not resolve the SOCKS5 target host.'))
        return
      }
      resolve(address)
    })
  })
  const resolvedLiteral = literalTargetAddress(resolved)
  if (!resolvedLiteral) {
    throw new Error('Could not resolve the SOCKS5 target host.')
  }
  return resolvedLiteral
}

export function socks5ConnectRequest(address: Socks5TargetAddress, port: number): Buffer {
  const portBytes = Buffer.alloc(2)
  portBytes.writeUInt16BE(port, 0)
  const header =
    address.type === 3
      ? Buffer.from([0x05, 0x01, 0x00, address.type, address.bytes.length])
      : Buffer.from([0x05, 0x01, 0x00, address.type])
  return Buffer.concat([header, address.bytes, portBytes])
}

export function socks5ReplyError(reply: number): Error {
  const reasons: Record<number, string> = {
    1: 'general failure',
    2: 'connection not allowed',
    3: 'network unreachable',
    4: 'host unreachable',
    5: 'connection refused',
    6: 'TTL expired',
    7: 'command not supported',
    8: 'address type not supported'
  }
  const reason = reasons[reply] ?? `reply code ${reply}`
  return new Error(`SOCKS5 proxy connection failed: ${reason}.`)
}
