export const REMOTE_RUNTIME_PROXY_URL_FAILURE_COPY = {
  tooLong: 'Proxy URL is too long.',
  invalid: 'Enter a valid proxy URL.',
  unsupportedProtocol: 'Use an HTTP, HTTPS, or SOCKS5 proxy URL.',
  missingHost: 'Proxy URL must include a host.',
  invalidPort: 'Enter a valid proxy port.',
  credentialsTooLong: 'Proxy username or password is too long.'
} as const

export type RemoteRuntimeProxyUrlFailureCode = keyof typeof REMOTE_RUNTIME_PROXY_URL_FAILURE_COPY

export type RemoteRuntimeProxyUrlValidationResult =
  | { ok: true; value: string }
  | { ok: false; value: ''; code: RemoteRuntimeProxyUrlFailureCode; message: string }

export type RemoteRuntimeProxyUpdateResult =
  | { ok: true; value: string | undefined }
  | { ok: false; code: RemoteRuntimeProxyUrlFailureCode; message: string }

const MAX_PROXY_URL_LENGTH = 2048
const SUPPORTED_PROTOCOLS = new Set(['http:', 'https:', 'socks5:', 'socks5h:'])
const KNOWN_PROXY_PROTOCOLS = new Set([
  'http:',
  'https:',
  'socks:',
  'socks4:',
  'socks5:',
  'socks5h:'
])
const PROTOCOL_PREFIX_RE = /^([a-z][a-z0-9+.-]*):(\/\/)?/i

function failure(code: RemoteRuntimeProxyUrlFailureCode): RemoteRuntimeProxyUrlValidationResult {
  return {
    ok: false,
    value: '',
    code,
    message: REMOTE_RUNTIME_PROXY_URL_FAILURE_COPY[code]
  }
}

function withExplicitScheme(value: string): string {
  const match = PROTOCOL_PREFIX_RE.exec(value)
  if (!match) {
    return `http://${value}`
  }
  const protocol = `${match[1]!.toLowerCase()}:`
  if (match[2] === '//' || KNOWN_PROXY_PROTOCOLS.has(protocol)) {
    return value
  }
  return `http://${value}`
}

function formatProxyUrl(url: URL): string {
  const auth =
    url.username || url.password ? `${url.username}${url.password ? `:${url.password}` : ''}@` : ''
  return `${url.protocol}//${auth}${url.host}`
}

export function normalizeRemoteRuntimeProxyUrl(
  value: unknown
): RemoteRuntimeProxyUrlValidationResult {
  if (value === undefined || value === null) {
    return { ok: true, value: '' }
  }
  if (typeof value !== 'string') {
    return failure('invalid')
  }
  const trimmed = value.trim()
  if (!trimmed) {
    return { ok: true, value: '' }
  }
  if (trimmed.length > MAX_PROXY_URL_LENGTH) {
    return failure('tooLong')
  }

  let url: URL
  try {
    url = new URL(withExplicitScheme(trimmed))
  } catch {
    return failure('invalid')
  }
  if (!SUPPORTED_PROTOCOLS.has(url.protocol)) {
    return failure('unsupportedProtocol')
  }
  if (!url.hostname) {
    return failure('missingHost')
  }
  if (url.port !== '') {
    const port = Number(url.port)
    if (!Number.isInteger(port) || port < 1 || port > 65_535) {
      return failure('invalidPort')
    }
  }
  if (url.protocol === 'socks5:' || url.protocol === 'socks5h:') {
    try {
      const encoder = new TextEncoder()
      if (
        encoder.encode(decodeURIComponent(url.username)).byteLength > 255 ||
        encoder.encode(decodeURIComponent(url.password)).byteLength > 255
      ) {
        return failure('credentialsTooLong')
      }
    } catch {
      return failure('invalid')
    }
  }
  return { ok: true, value: formatProxyUrl(url) }
}

export function redactRemoteRuntimeProxyUrl(value: string): string {
  const normalized = normalizeRemoteRuntimeProxyUrl(value)
  if (!normalized.ok || !normalized.value) {
    return ''
  }
  const url = new URL(normalized.value)
  if (!url.username && !url.password) {
    return normalized.value
  }
  url.username = '***'
  url.password = url.password ? '***' : ''
  return formatProxyUrl(url)
}

/** Undefined keeps an existing proxy on replacement; an empty string explicitly clears it. */
export function resolveRemoteRuntimeProxyUpdate(
  existing: string | undefined,
  requested: string | undefined
): RemoteRuntimeProxyUpdateResult {
  if (requested !== undefined) {
    const normalized = normalizeRemoteRuntimeProxyUrl(requested)
    return normalized.ok
      ? { ok: true, value: normalized.value || undefined }
      : { ok: false, code: normalized.code, message: normalized.message }
  }
  if (!existing) {
    return { ok: true, value: undefined }
  }
  const normalized = normalizeRemoteRuntimeProxyUrl(existing)
  return normalized.ok
    ? { ok: true, value: normalized.value || undefined }
    : { ok: false, code: normalized.code, message: normalized.message }
}
