import { Agent } from 'node:http'
import type { LookupFunction } from 'node:net'
import type { Duplex } from 'node:stream'
import {
  invokeConnectError,
  parseExplicitPort,
  unbracketHost,
  type ConnectRequestOptions
} from '../../network/websocket/http-connect-tunnel'
import { openSocks5ConnectTunnel } from './socks5-proxy-tunnel'

export class Socks5ProxyAgent extends Agent {
  readonly protocol: 'http:' | 'https:'
  readonly defaultPort: 80 | 443
  private readonly proxyUrl: URL
  private readonly targetUrl: URL
  private readonly proxyLookup: LookupFunction | undefined
  private readonly timeoutMs: number | undefined
  private readonly pendingAborts = new Set<() => void>()
  private destroyed = false

  constructor(proxyUrl: URL, targetUrl: URL, proxyLookup?: LookupFunction, timeoutMs?: number) {
    super({ keepAlive: false, maxSockets: Infinity })
    this.proxyUrl = proxyUrl
    this.targetUrl = targetUrl
    this.proxyLookup = proxyLookup
    this.timeoutMs = timeoutMs
    this.protocol =
      targetUrl.protocol === 'wss:' || targetUrl.protocol === 'https:' ? 'https:' : 'http:'
    this.defaultPort = this.protocol === 'https:' ? 443 : 80
  }

  override destroy(): void {
    this.destroyed = true
    const aborts = [...this.pendingAborts]
    this.pendingAborts.clear()
    for (const abort of aborts) {
      abort()
    }
    super.destroy()
  }

  override createConnection(
    options: ConnectRequestOptions,
    callback?: (err: Error | null, stream: Duplex) => void
  ): Duplex | null | undefined {
    if (!callback) {
      return undefined
    }
    if (this.destroyed) {
      invokeConnectError(callback, new Error('SOCKS5 proxy CONNECT aborted.'))
      return undefined
    }
    const isSecure = options.protocol ? options.protocol === 'https:' : this.protocol === 'https:'
    const targetHost = unbracketHost(options.host || this.targetUrl.hostname)
    const defaultTargetPort = parseExplicitPort(this.targetUrl.port, isSecure ? 443 : 80)
    const targetPort = parseExplicitPort(options.port, defaultTargetPort)
    let done = false
    let cancel: () => void = () => undefined
    cancel = openSocks5ConnectTunnel(
      {
        proxyUrl: this.proxyUrl,
        isSecure,
        targetHost,
        targetPort,
        options,
        timeoutMs:
          this.timeoutMs ??
          (typeof options.timeout === 'number' && options.timeout > 0
            ? options.timeout
            : undefined),
        ...(this.proxyLookup ? { proxyLookup: this.proxyLookup } : {})
      },
      (err, stream) => {
        done = true
        this.pendingAborts.delete(cancel)
        callback(err, stream)
      }
    )
    if (!done) {
      this.pendingAborts.add(cancel)
    }
    return undefined
  }
}
