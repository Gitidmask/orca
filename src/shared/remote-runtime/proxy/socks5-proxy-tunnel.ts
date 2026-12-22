import { connect as netConnect, isIP, type LookupFunction, type Socket } from 'node:net'
import type { Duplex } from 'node:stream'
import { connect as tlsConnect } from 'node:tls'
import {
  invokeConnectError,
  isValidPort,
  parseExplicitPort,
  targetTlsOptions,
  unbracketHost,
  type ConnectRequestOptions
} from '../../network/websocket/http-connect-tunnel'
import { unrefTimer } from '../../timers/unref-timer'
import {
  resolveSocks5TargetAddress,
  socks5AuthRequest,
  socks5ConnectRequest,
  socks5Credentials,
  socks5Greeting,
  socks5ReplyError
} from './socks5-protocol'

const DEFAULT_PROXY_CONNECT_TIMEOUT_MS = 15_000

export type Socks5ConnectTunnelParams = {
  proxyUrl: URL
  isSecure: boolean
  targetHost: string
  targetPort: number
  options: ConnectRequestOptions
  proxyLookup?: LookupFunction
  timeoutMs?: number
}

function normalizeError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error))
}

export function openSocks5ConnectTunnel(
  params: Socks5ConnectTunnelParams,
  callback: (err: Error | null, stream: Duplex) => void
): () => void {
  const { proxyUrl, isSecure, targetHost, targetPort, options } = params
  if (!targetHost || /[\s\r\n]/.test(targetHost) || !isValidPort(targetPort)) {
    invokeConnectError(callback, new Error('Invalid proxy target'))
    return () => undefined
  }
  if (proxyUrl.protocol !== 'socks5:' && proxyUrl.protocol !== 'socks5h:') {
    invokeConnectError(callback, new Error('Invalid SOCKS5 proxy URL'))
    return () => undefined
  }
  const proxyHost = unbracketHost(proxyUrl.hostname)
  const proxyPort = parseExplicitPort(proxyUrl.port, 1080)
  if (!proxyHost || /[\s\r\n]/.test(proxyHost) || !isValidPort(proxyPort)) {
    invokeConnectError(callback, new Error('Invalid SOCKS5 proxy address'))
    return () => undefined
  }
  const credentials = socks5Credentials(proxyUrl)
  if (!credentials) {
    invokeConnectError(callback, new Error('SOCKS5 proxy credentials are too long.'))
    return () => undefined
  }

  let socket: Socket
  try {
    socket = netConnect({ host: proxyHost, port: proxyPort, lookup: params.proxyLookup })
  } catch (error) {
    invokeConnectError(callback, normalizeError(error))
    return () => undefined
  }

  let settled = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let incoming: Buffer = Buffer.alloc(0)
  let wake: { resolve: () => void; reject: (error: Error) => void } | null = null
  let socketFailure: Error | null = null
  let socketEnded = false

  const cleanup = (): void => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    socket.off('data', onData)
    socket.off('end', onEnd)
    socket.off('close', onEnd)
    socket.off('error', onSocketError)
  }

  const fail = (error: unknown): void => {
    if (settled) {
      return
    }
    settled = true
    const current = wake
    wake = null
    current?.reject(normalizeError(error))
    cleanup()
    socket.destroy()
    invokeConnectError(callback, normalizeError(error))
  }

  const onData = (chunk: Buffer): void => {
    incoming = incoming.length === 0 ? chunk : Buffer.concat([incoming, chunk])
    const current = wake
    wake = null
    current?.resolve()
  }

  const onEnd = (): void => {
    socketEnded = true
    const current = wake
    wake = null
    current?.reject(new Error('SOCKS5 proxy closed the connection.'))
  }

  const onSocketError = (error: Error): void => {
    socketFailure = error
    const current = wake
    wake = null
    current?.reject(error)
    fail(error)
  }

  socket.pause()
  socket.on('data', onData)
  socket.on('end', onEnd)
  socket.on('close', onEnd)
  socket.on('error', onSocketError)
  socket.resume()

  const timeoutMs =
    typeof params.timeoutMs === 'number' &&
    Number.isFinite(params.timeoutMs) &&
    params.timeoutMs > 0
      ? params.timeoutMs
      : DEFAULT_PROXY_CONNECT_TIMEOUT_MS
  timer = setTimeout(() => {
    fail(new Error(`SOCKS5 proxy handshake timed out after ${timeoutMs}ms.`))
  }, timeoutMs)
  unrefTimer(timer)

  const waitForConnect = (): Promise<void> =>
    new Promise<void>((resolve, reject) => {
      if (settled) {
        reject(new Error('SOCKS5 proxy CONNECT aborted.'))
        return
      }
      if (!socket.connecting) {
        resolve()
        return
      }
      const onConnect = (): void => {
        cleanup()
        resolve()
      }
      const onClose = (): void => {
        cleanup()
        reject(new Error('SOCKS5 proxy closed the connection.'))
      }
      const cleanup = (): void => {
        socket.off('connect', onConnect)
        socket.off('close', onClose)
        socket.off('end', onClose)
      }
      socket.once('connect', onConnect)
      socket.once('close', onClose)
      socket.once('end', onClose)
    })

  const readExact = async (size: number): Promise<Buffer> => {
    while (incoming.length < size) {
      if (settled) {
        throw new Error('SOCKS5 proxy CONNECT aborted.')
      }
      if (socketFailure) {
        throw socketFailure
      }
      if (socketEnded) {
        throw new Error('SOCKS5 proxy closed the connection.')
      }
      await new Promise<void>((resolve, reject) => {
        wake = { resolve, reject }
      })
    }
    const result = incoming.subarray(0, size)
    incoming = incoming.subarray(size)
    return result
  }

  const finish = (error?: unknown): void => {
    if (error !== undefined) {
      fail(error)
      return
    }
    cleanup()
    try {
      socket.pause()
      if (incoming.length > 0) {
        socket.unshift(incoming)
        incoming = Buffer.alloc(0)
      }
    } catch (unshiftError) {
      fail(unshiftError)
      return
    }
    settled = true
    if (!isSecure) {
      callback(null, socket)
      process.nextTick(() => {
        if (!socket.destroyed) {
          socket.resume()
        }
      })
      return
    }
    const rawServername =
      typeof options.servername === 'string' && options.servername.length > 0
        ? options.servername
        : targetHost
    let tlsSocket: Duplex
    try {
      tlsSocket = tlsConnect({
        socket,
        host: targetHost,
        servername: isIP(rawServername) ? '' : rawServername,
        ...targetTlsOptions(options)
      })
    } catch (tlsError) {
      socket.destroy()
      invokeConnectError(callback, normalizeError(tlsError))
      return
    }
    callback(null, tlsSocket)
  }

  const run = async (): Promise<void> => {
    await waitForConnect()
    socket.write(socks5Greeting(credentials))
    const greeting = await readExact(2)
    if (greeting[0] !== 0x05) {
      throw new Error('SOCKS5 proxy returned an invalid greeting.')
    }
    const method = greeting[1]
    if (method === 0x02) {
      if (!credentials.usesAuth) {
        throw new Error('SOCKS5 proxy requires username/password authentication.')
      }
      socket.write(socks5AuthRequest(credentials))
      const authReply = await readExact(2)
      if (authReply[0] !== 0x01 || authReply[1] !== 0x00) {
        throw new Error('SOCKS5 proxy authentication failed.')
      }
    } else if (method === 0xff) {
      throw new Error('SOCKS5 proxy rejected the authentication methods.')
    } else if (method !== 0x00) {
      throw new Error('SOCKS5 proxy selected an unsupported authentication method.')
    }

    const address = await resolveSocks5TargetAddress(proxyUrl.protocol, targetHost)
    socket.write(socks5ConnectRequest(address, targetPort))
    const header = await readExact(4)
    if (header[0] !== 0x05) {
      throw new Error('SOCKS5 proxy returned an invalid reply.')
    }
    const reply = header[1] ?? 0
    if (reply !== 0x00) {
      throw socks5ReplyError(reply)
    }
    const addressType = header[3]
    let addressLength: number
    if (addressType === 0x01) {
      addressLength = 4
    } else if (addressType === 0x04) {
      addressLength = 16
    } else if (addressType === 0x03) {
      const length = await readExact(1)
      addressLength = length[0] ?? 0
    } else {
      throw new Error('SOCKS5 proxy returned an unsupported address type.')
    }
    await readExact(addressLength + 2)
    finish()
  }

  void run().catch((error: unknown) => finish(error))
  return () => {
    fail(new Error('SOCKS5 proxy CONNECT aborted.'))
  }
}
