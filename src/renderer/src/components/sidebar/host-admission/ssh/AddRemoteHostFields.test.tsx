// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseHostAccessLink } from '../../../../../../shared/remote-runtime/pairing/remote-pairing-address'
import { RemoteServerFields } from './AddRemoteHostFields'

function encodeOffer(payload: Record<string, unknown>): string {
  return `orca://pair?code=${btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')}`
}

const VALID_LINK = encodeOffer({
  v: 2,
  endpoint: 'ws://192.168.1.25:41000/runtime',
  deviceToken: 'sample-token',
  publicKeyB64: btoa('0123456789abcdef0123456789abcdef'),
  scope: 'runtime'
})
const PARSED_LINK = parseHostAccessLink(VALID_LINK)

type RemoteServerFieldsProps = Parameters<typeof RemoteServerFields>[0]

function Harness({ onSubmit }: { onSubmit: () => void }): React.JSX.Element {
  const [proxyUrl, setProxyUrl] = useState('')
  const props = {
    attempted: false,
    name: 'Home',
    pairingCode: VALID_LINK,
    parsedLink: PARSED_LINK,
    disabled: false,
    onNameChange: () => {},
    onPairingCodeChange: () => {},
    allowLoopback: false,
    onAllowLoopbackChange: () => {},
    onSubmit,
    proxyUrl,
    onProxyUrlChange: setProxyUrl,
    showProxy: true
  } satisfies RemoteServerFieldsProps
  return <RemoteServerFields {...props} />
}

afterEach(() => {
  cleanup()
})

describe('RemoteServerFields per-host proxy', () => {
  it('shows validation errors and blocks invalid proxy submission', () => {
    const onSubmit = vi.fn()
    render(<Harness onSubmit={onSubmit} />)
    const proxyInput = screen.queryByLabelText(/proxy/i)
    expect(proxyInput).not.toBeNull()

    fireEvent.change(proxyInput!, { target: { value: 'ftp://127.0.0.1:21' } })
    const form = proxyInput!.closest('form')
    expect(form).not.toBeNull()
    fireEvent.submit(form!)

    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).not.toBeNull()

    fireEvent.change(proxyInput!, { target: { value: '127.0.0.1:7890' } })
    fireEvent.submit(form!)
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })
})
