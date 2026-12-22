import { createServer as createHttpServer, type IncomingMessage, type Server } from 'node:http'
import { createServer as createNetServer, connect as netConnect, type Socket } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { WebSocketServer, type WebSocket } from 'ws'
import { RemoteRuntimeSharedControlConnection } from '../control/remote-runtime-shared-control-connection'
import type { PairedRuntimeConnection } from '../pairing/paired-runtime-connection'
import { RemoteRuntimeRequestConnection } from './remote-runtime-request-connection'
import { sendRemoteRuntimeRequestOnSocket } from './remote-runtime-request-socket'
import { openRemoteRuntimeWebSocket } from './remote-runtime-request-websocket'
import { subscribeRemoteRuntimeTransport } from './remote-runtime-subscription-transport'
import {
  listeningPort,
  startConnectProxy
} from '../../network/websocket/connect-proxy.test-fixture'

type WsServer = {
  port: number
  requests: IncomingMessage[]
  close: () => Promise<void>
}

type Socks5Connection = {
  host: string
  port: number
  username?: string
  password?: string
}

function baseConnection(endpoint: string): PairedRuntimeConnection {
  return {
    endpoint,
    hostPublicKeyB64: Buffer.alloc(32, 1).toString('base64'),
    credential: { kind: 'token', deviceToken: 'tok-1' }
  }
}

function connectionWithProxy(endpoint: string, proxyUrl?: string): PairedRuntimeConnection {
  const connection = baseConnection(endpoint)
  return proxyUrl === undefined ? connection : Object.assign(connection, { proxyUrl })
}

function openOnce(connection: PairedRuntimeConnection): Promise<void> {
  return new Promise((resolve, reject) => {
    const opened = openRemoteRuntimeWebSocket(
      connection,
      {
        onOpen: (ws) => {
          ws.terminate()
          resolve()
        },
        onClose: () => {},
        onError: (_ws, error) => reject(error),
        onFrame: () => {}
      },
      1_000
    )
    if (!opened.ok) {
      reject(opened.error)
    }
  })
}

async function startWsServer(options: { closeOnConnect?: boolean } = {}): Promise<WsServer> {
  const requests: IncomingMessage[] = []
  const server: Server = createHttpServer()
  const wss = new WebSocketServer({ server })
  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    requests.push(req)
    if (options.closeOnConnect) {
      ws.terminate()
      return
    }
    ws.on('message', (data, isBinary) => ws.send(data, { binary: isBinary }))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    port: listeningPort(server),
    requests,
    close: async () => {
      for (const client of wss.clients) {
        client.terminate()
      }
      await new Promise<void>((resolve) => wss.close(() => resolve()))
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  }
}

function createSocketReader(socket: Socket): {
  read: (size: number) => Promise<Buffer>
  detach: () => Buffer
} {
  let buffered = Buffer.alloc(0)
  let pending: {
    size: number
    resolve: (value: Buffer) => void
    reject: (error: Error) => void
  } | null = null
  let closed = false

  const flush = (): void => {
    if (!pending || buffered.length < pending.size) {
      return
    }
    const current = pending
    pending = null
    const value = buffered.subarray(0, current.size)
    buffered = buffered.subarray(current.size)
    current.resolve(value)
  }

  const failPending = (): void => {
    if (!pending) {
      return
    }
    const current = pending
    pending = null
    current.reject(new Error('SOCKS5 client closed'))
  }

  const onData = (chunk: Buffer): void => {
    buffered = Buffer.concat([buffered, chunk])
    flush()
  }
  const onEnd = (): void => {
    closed = true
    failPending()
  }

  socket.on('data', onData)
  socket.once('end', onEnd)
  socket.once('close', onEnd)

  return {
    read: (size) =>
      new Promise<Buffer>((resolve, reject) => {
        if (closed) {
          reject(new Error('SOCKS5 client closed'))
          return
        }
        pending = { size, resolve, reject }
        flush()
      }),
    detach: () => {
      socket.off('data', onData)
      socket.off('end', onEnd)
      socket.off('close', onEnd)
      const remaining = buffered
      buffered = Buffer.alloc(0)
      return remaining
    }
  }
}

async function startSocks5Proxy(options: {
  forwardPort: number
  username?: string
  password?: string
}): Promise<{
  port: number
  connections: Socks5Connection[]
  close: () => Promise<void>
}> {
  const connections: Socks5Connection[] = []
  const sockets = new Set<Socket>()
  const server = createNetServer((client) => {
    sockets.add(client)
    client.once('close', () => sockets.delete(client))
    client.on('error', () => client.destroy())
    void (async () => {
      const reader = createSocketReader(client)
      const greeting = await reader.read(2)
      if (greeting[0] !== 5) {
        throw new Error('Expected SOCKS5 greeting')
      }
      const methods = await reader.read(greeting[1] ?? 0)
      const requiresAuth = options.username !== undefined
      const method = requiresAuth ? 2 : 0
      if (!methods.includes(method)) {
        client.end(Buffer.from([5, 0xff]))
        return
      }
      client.write(Buffer.from([5, method]))

      let username: string | undefined
      let password: string | undefined
      if (requiresAuth) {
        const authHeader = await reader.read(2)
        const userBytes = await reader.read(authHeader[1] ?? 0)
        const passLength = await reader.read(1)
        const passBytes = await reader.read(passLength[0] ?? 0)
        username = userBytes.toString('utf8')
        password = passBytes.toString('utf8')
        const accepted = username === options.username && password === options.password
        client.write(Buffer.from([1, accepted ? 0 : 1]))
        if (!accepted) {
          client.end()
          return
        }
      }

      const request = await reader.read(4)
      let host: string
      if (request[3] === 1) {
        const address = await reader.read(4)
        host = Array.from(address).join('.')
      } else if (request[3] === 3) {
        const length = await reader.read(1)
        host = (await reader.read(length[0] ?? 0)).toString('utf8')
      } else if (request[3] === 4) {
        const address = await reader.read(16)
        const groups: string[] = []
        for (let offset = 0; offset < 16; offset += 2) {
          groups.push(address.readUInt16BE(offset).toString(16))
        }
        host = groups.join(':')
      } else {
        throw new Error('Unsupported SOCKS5 address type')
      }
      const portBytes = await reader.read(2)
      const targetPort = portBytes.readUInt16BE(0)
      connections.push({ host, port: targetPort, username, password })

      const upstream = netConnect(options.forwardPort, '127.0.0.1')
      await new Promise<void>((resolve, reject) => {
        upstream.once('connect', resolve)
        upstream.once('error', reject)
      })
      const leftover = reader.detach()
      client.write(
        Buffer.from([
          5,
          0,
          0,
          1,
          127,
          0,
          0,
          1,
          (options.forwardPort >> 8) & 0xff,
          options.forwardPort & 0xff
        ])
      )
      if (leftover.length > 0) {
        upstream.write(leftover)
      }
      client.pipe(upstream)
      upstream.pipe(client)
    })().catch(() => client.destroy())
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    port: listeningPort(server),
    connections,
    close: async () => {
      for (const socket of sockets) {
        socket.destroy()
      }
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  }
}

describe('per-host remote-runtime proxy routing', () => {
  const cleanups: (() => Promise<void>)[] = []
  const savedEnv: Record<string, string | undefined> = {}
  const PROXY_KEYS = [
    'HTTPS_PROXY',
    'https_proxy',
    'HTTP_PROXY',
    'http_proxy',
    'ALL_PROXY',
    'all_proxy',
    'NO_PROXY',
    'no_proxy'
  ] as const

  const withProcessProxyEnv = (overrides: Record<string, string | undefined>): void => {
    for (const key of PROXY_KEYS) {
      if (!(key in savedEnv)) {
        savedEnv[key] = process.env[key]
      }
      delete process.env[key]
    }
    for (const key of PROXY_KEYS) {
      const next = overrides[key]
      if (next !== undefined) {
        process.env[key] = next
      }
    }
  }

  afterEach(async () => {
    for (const key of Object.keys(savedEnv)) {
      const previous = savedEnv[key]
      if (previous === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = previous
      }
      delete savedEnv[key]
    }
    while (cleanups.length > 0) {
      await cleanups.pop()!()
    }
  })

  it('routes direct WebSockets, requests, subscriptions, cached requests, and shared control through the host proxy', async () => {
    const wsServer = await startWsServer({ closeOnConnect: true })
    cleanups.push(wsServer.close)
    const explicitProxy = await startConnectProxy({ forwardPort: wsServer.port })
    cleanups.push(explicitProxy.close)
    const ambientProxy = await startConnectProxy({ rejectStatus: 403 })
    cleanups.push(ambientProxy.close)
    withProcessProxyEnv({
      HTTP_PROXY: `http://127.0.0.1:${ambientProxy.port}`,
      NO_PROXY: '<-loopback>'
    })

    const endpoint = `ws://127.0.0.1:${wsServer.port}/rpc`
    const connection = connectionWithProxy(endpoint, `http://127.0.0.1:${explicitProxy.port}`)

    const opened = openRemoteRuntimeWebSocket(
      connection,
      {
        onOpen: (ws) => ws.terminate(),
        onClose: () => {},
        onError: () => {},
        onFrame: () => {}
      },
      500
    )
    if (!opened.ok) {
      throw opened.error
    }
    await new Promise<void>((resolve) => opened.socket.ws.once('close', () => resolve()))

    await expect(
      sendRemoteRuntimeRequestOnSocket(connection, 'status.get', undefined, 500)
    ).rejects.toThrow()

    await expect(
      subscribeRemoteRuntimeTransport(connection, 'status.get', {}, 500, {
        onResponse: () => {},
        onError: () => {}
      })
    ).rejects.toThrow()

    const requestConnection = new RemoteRuntimeRequestConnection(connection)
    try {
      await expect(requestConnection.request('status.get', {}, 500)).rejects.toThrow()
    } finally {
      requestConnection.close()
    }

    const sharedControl = new RemoteRuntimeSharedControlConnection(connection)
    try {
      await expect(sharedControl.request('status.get', {}, 500)).rejects.toThrow()
    } finally {
      sharedControl.close()
    }

    expect(explicitProxy.connects.map((entry) => entry.url)).toEqual([
      `127.0.0.1:${wsServer.port}`,
      `127.0.0.1:${wsServer.port}`,
      `127.0.0.1:${wsServer.port}`,
      `127.0.0.1:${wsServer.port}`,
      `127.0.0.1:${wsServer.port}`
    ])
    expect(ambientProxy.connects).toEqual([])
  })

  it('sends HTTP proxy authentication from the host proxy URL', async () => {
    const wsServer = await startWsServer()
    cleanups.push(wsServer.close)
    const proxy = await startConnectProxy({ forwardPort: wsServer.port })
    cleanups.push(proxy.close)

    await openOnce(
      connectionWithProxy(
        `ws://127.0.0.1:${wsServer.port}/rpc`,
        `http://alice:s3cret@127.0.0.1:${proxy.port}`
      )
    )

    expect(proxy.connects).toEqual([
      {
        url: `127.0.0.1:${wsServer.port}`,
        host: `127.0.0.1:${wsServer.port}`,
        proxyAuthorization: `Basic ${Buffer.from('alice:s3cret').toString('base64')}`
      }
    ])
  })

  it('routes a SOCKS5 host proxy with username and password authentication', async () => {
    const wsServer = await startWsServer()
    cleanups.push(wsServer.close)
    const socks = await startSocks5Proxy({
      forwardPort: wsServer.port,
      username: 'alice',
      password: 's3cret'
    })
    cleanups.push(socks.close)

    await openOnce(
      connectionWithProxy(
        `ws://127.0.0.1:${wsServer.port}/rpc`,
        `socks5://alice:s3cret@127.0.0.1:${socks.port}`
      )
    )

    expect(socks.connections).toEqual([
      {
        host: '127.0.0.1',
        port: wsServer.port,
        username: 'alice',
        password: 's3cret'
      }
    ])
    expect(wsServer.requests).toHaveLength(1)
  })

  it('sends socks5h target hostnames to the proxy without local DNS', async () => {
    const wsServer = await startWsServer()
    cleanups.push(wsServer.close)
    const socks = await startSocks5Proxy({ forwardPort: wsServer.port })
    cleanups.push(socks.close)

    await openOnce(
      connectionWithProxy(
        `ws://proxy-target.invalid:${wsServer.port}/rpc`,
        `socks5h://127.0.0.1:${socks.port}`
      )
    )

    expect(socks.connections).toEqual([
      {
        host: 'proxy-target.invalid',
        port: wsServer.port,
        username: undefined,
        password: undefined
      }
    ])
    expect(wsServer.requests).toHaveLength(1)
  })

  it('keeps a host without a proxy direct while another host uses its own proxy', async () => {
    const proxiedServer = await startWsServer()
    cleanups.push(proxiedServer.close)
    const directServer = await startWsServer()
    cleanups.push(directServer.close)
    const hostProxy = await startConnectProxy({ forwardPort: proxiedServer.port })
    cleanups.push(hostProxy.close)
    const ambientProxy = await startConnectProxy({ rejectStatus: 403 })
    cleanups.push(ambientProxy.close)
    withProcessProxyEnv({
      HTTP_PROXY: `http://127.0.0.1:${ambientProxy.port}`,
      NO_PROXY: '<-loopback>'
    })

    await openOnce(
      connectionWithProxy(
        `ws://127.0.0.1:${proxiedServer.port}/rpc`,
        `http://127.0.0.1:${hostProxy.port}`
      )
    )
    await openOnce(connectionWithProxy(`ws://127.0.0.1:${directServer.port}/rpc`))

    expect(hostProxy.connects.map((entry) => entry.url)).toEqual([
      `127.0.0.1:${proxiedServer.port}`
    ])
    expect(proxiedServer.requests).toHaveLength(1)
    expect(directServer.requests).toHaveLength(1)
    expect(ambientProxy.connects).toEqual([])
  })
})
