import WebSocket, { type ClientOptions } from 'ws'
import { HttpConnectProxyAgent } from '../../network/websocket/env-proxy-websocket-agent'
import type { PairedRuntimeConnection } from '../pairing/paired-runtime-connection'
import {
  normalizeRemoteRuntimeProxyUrl,
  REMOTE_RUNTIME_PROXY_URL_FAILURE_COPY
} from '../proxy/remote-runtime-proxy-url'
import { Socks5ProxyAgent } from '../proxy/socks5-proxy-agent'
import { RemoteRuntimeClientError } from '../remote-runtime-client-error'

export function createRemoteRuntimeWebSocket(
  connection: PairedRuntimeConnection,
  options: ClientOptions
): WebSocket {
  const proxyUrl = connection.proxyUrl
  if (!proxyUrl) {
    return new WebSocket(connection.endpoint, options)
  }
  const normalized = normalizeRemoteRuntimeProxyUrl(proxyUrl)
  if (!normalized.ok) {
    throw new RemoteRuntimeClientError('invalid_argument', normalized.message)
  }
  let targetUrl: URL
  try {
    targetUrl = new URL(connection.endpoint)
  } catch {
    throw new RemoteRuntimeClientError('invalid_argument', 'Invalid remote endpoint.')
  }
  let parsedProxyUrl: URL
  try {
    parsedProxyUrl = new URL(normalized.value)
  } catch {
    throw new RemoteRuntimeClientError(
      'invalid_argument',
      REMOTE_RUNTIME_PROXY_URL_FAILURE_COPY.invalid
    )
  }
  const timeoutMs =
    typeof options.handshakeTimeout === 'number' && options.handshakeTimeout > 0
      ? options.handshakeTimeout
      : undefined
  const agent =
    parsedProxyUrl.protocol === 'socks5:' || parsedProxyUrl.protocol === 'socks5h:'
      ? new Socks5ProxyAgent(parsedProxyUrl, targetUrl, undefined, timeoutMs)
      : new HttpConnectProxyAgent(parsedProxyUrl, targetUrl)
  try {
    const ws = new WebSocket(connection.endpoint, { ...options, agent })
    let destroyed = false
    const destroyAgent = (): void => {
      if (destroyed) {
        return
      }
      destroyed = true
      agent.destroy()
    }
    ws.once('close', destroyAgent)
    ws.once('error', destroyAgent)
    return ws
  } catch (error) {
    agent.destroy()
    throw error
  }
}
