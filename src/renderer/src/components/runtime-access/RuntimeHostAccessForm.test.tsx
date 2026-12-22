// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RuntimeHostAccessForm } from './RuntimeHostAccessForm'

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

function renderForm(onSubmit = vi.fn()): ReturnType<typeof vi.fn> {
  render(
    <RuntimeHostAccessForm
      name="build"
      accessLink={VALID_LINK}
      busy={false}
      failure={null}
      onNameChange={() => {}}
      onAccessLinkChange={() => {}}
      onCancel={() => {}}
      onSubmit={onSubmit}
    />
  )
  return onSubmit
}

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(window, '__ORCA_WEB_CLIENT__')
})

describe('RuntimeHostAccessForm per-host proxy', () => {
  it('validates the proxy, blocks invalid values, and normalizes a scheme-less HTTP proxy', () => {
    const onSubmit = renderForm()
    const proxyInput = screen.queryByLabelText(/proxy/i)
    expect(proxyInput).not.toBeNull()

    fireEvent.change(proxyInput!, { target: { value: 'socks4://127.0.0.1:1080' } })
    fireEvent.click(screen.getByRole('button', { name: /add server/i }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).not.toBeNull()

    fireEvent.change(proxyInput!, { target: { value: '127.0.0.1:7890' } })
    fireEvent.click(screen.getByRole('button', { name: /add server/i }))
    expect(onSubmit).toHaveBeenCalledWith(false, 'http://127.0.0.1:7890')

    fireEvent.change(proxyInput!, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: /add server/i }))
    expect(onSubmit).toHaveBeenLastCalledWith(false, undefined)
  })

  it('keeps the proxy field desktop-only', () => {
    Reflect.set(window, '__ORCA_WEB_CLIENT__', true)
    renderForm()
    expect(screen.queryByLabelText(/proxy/i)).toBeNull()
  })
})
