import { Loader2, Link2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { parseHostAccessLink } from '../../../../shared/remote-runtime/pairing/remote-pairing-address'
import { canUseRemoteRuntimeProxy } from '../../../../shared/remote-runtime/host-catalog/runtime-environments'
import {
  normalizeRemoteRuntimeProxyUrl,
  redactRemoteRuntimeProxyUrl
} from '../../../../shared/remote-runtime/proxy/remote-runtime-proxy-url'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import { translateHostAccessLinkError } from '@/lib/remote-pairing/remote-pairing-copy'
import { translateRemoteRuntimeProxyFailure } from '@/lib/remote-pairing/remote-runtime-proxy-copy'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { refreshRuntimeEnvironmentCatalog } from '@/runtime/rpc/environment-revisions/runtime-environment-pairing-refresh'
import { clearRuntimeCompatibilityCache } from '@/runtime/rpc/compatibility/runtime-compatibility-cache'
import { useAppStore } from '@/store/index'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import {
  RuntimeHostAccessFailureAlert,
  type RuntimeHostAccessFailure
} from './RuntimeHostAccessFailureAlert'

type RuntimeRepairDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  environmentId: string
  name: string
  onCloseAutoFocus?: (event: Event) => void
  onRepaired?: () => void
}

export function RuntimeRepairDialog({
  open,
  onOpenChange,
  environmentId,
  name,
  onCloseAutoFocus,
  onRepaired
}: RuntimeRepairDialogProps): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={onCloseAutoFocus}>
        {/* Unmount form content on close so reopening starts with an empty link. */}
        <RuntimeRepairForm
          environmentId={environmentId}
          name={name}
          busy={busy}
          setBusy={setBusy}
          onRepaired={onRepaired}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}

function RuntimeRepairForm({
  environmentId,
  name,
  busy,
  setBusy,
  onRepaired,
  onClose
}: {
  environmentId: string
  name: string
  busy: boolean
  setBusy: (busy: boolean) => void
  onRepaired?: () => void
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const environments = useAppStoreKey('runtimeEnvironments')
  const environment = environments.find((entry) => entry.id === environmentId)
  const showProxy =
    !isWebClientLocation() && environment !== undefined && canUseRemoteRuntimeProxy(environment)
  const currentProxy =
    showProxy && environment?.proxyUrl ? redactRemoteRuntimeProxyUrl(environment.proxyUrl) : ''
  const [accessLink, setAccessLink] = useState('')
  const [proxyInput, setProxyInput] = useState('')
  const [removeProxy, setRemoveProxy] = useState(false)
  const [proxyAttempted, setProxyAttempted] = useState(false)
  const [failure, setFailure] = useState<RuntimeHostAccessFailure | null>(null)
  const mountedRef = useMountedRef()
  const parsed = useMemo(() => parseHostAccessLink(accessLink), [accessLink])
  const [attempted, setAttempted] = useState(false)
  const inputError = (attempted || accessLink.trim() !== '') && !parsed.ok
  const proxyValidation = normalizeRemoteRuntimeProxyUrl(proxyInput)
  const proxyInvalid = showProxy && !removeProxy && proxyInput.trim() !== '' && !proxyValidation.ok

  const submit = async (): Promise<void> => {
    setProxyAttempted(true)
    if (!parsed.ok || busy) {
      return
    }
    let proxyUpdate: string | undefined
    if (showProxy) {
      if (removeProxy) {
        proxyUpdate = ''
      } else if (proxyInput.trim() !== '') {
        if (!proxyValidation.ok) {
          return
        }
        proxyUpdate = proxyValidation.value
      }
    }
    setBusy(true)
    setFailure(null)
    try {
      const result = await window.api.runtimeEnvironments.repairFromPairingCode({
        selector: environmentId,
        pairingCode: accessLink.trim(),
        ...(proxyUpdate !== undefined ? { proxyUrl: proxyUpdate } : {})
      })
      if (!result.ok) {
        if (mountedRef.current) {
          setFailure(result)
        }
        return
      }
      clearRuntimeCompatibilityCache(environmentId)
      await refreshRuntimeEnvironmentCatalog()
      await useAppStore.getState().readRuntimeHostStatusSnapshots()
      onRepaired?.()
      toast.success(
        t('auto.components.settings.RuntimeRepairDialog.success', 'Re-paired with {{name}}', {
          name
        })
      )
      if (mountedRef.current) {
        onClose()
      }
    } catch (error) {
      toast.error(
        readIpcErrorDetail(error) ??
          t('auto.components.settings.RuntimeRepairDialog.failed', 'Re-pair failed')
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        setAttempted(true)
        void submit()
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {t('auto.components.settings.RuntimeRepairDialog.title', 'Re-pair {{name}}', {
            name
          })}
        </DialogTitle>
        <DialogDescription>
          {t(
            'auto.components.settings.RuntimeRepairDialog.descriptionShareComputer',
            '{{name}} no longer accepts this computer. On {{name}}, open Settings → Remote Orca Servers → Share this computer, create a link for another Orca, then paste it here.',
            { name }
          )}
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-2">
        <Label htmlFor="runtime-repair-access-link">
          {t('auto.components.settings.RuntimeHostAccessForm.accessLink', 'Access link')}
        </Label>
        <Input
          id="runtime-repair-access-link"
          autoFocus
          value={accessLink}
          disabled={busy}
          aria-invalid={inputError || failure !== null}
          aria-describedby={
            failure
              ? 'runtime-repair-error'
              : inputError
                ? 'runtime-repair-access-link-error'
                : 'runtime-repair-access-link-help'
          }
          onChange={(event) => {
            setFailure(null)
            setAccessLink(event.target.value)
          }}
          placeholder={t(
            'auto.components.settings.RuntimeHostAccessForm.accessLinkPlaceholder',
            'orca://pair?code=...'
          )}
          className="min-w-0 font-mono"
        />
        {inputError && !parsed.ok ? (
          <p id="runtime-repair-access-link-error" className="text-xs text-destructive">
            {translateHostAccessLinkError(parsed.kind, t)}
          </p>
        ) : null}
        <p id="runtime-repair-access-link-help" className="text-xs text-muted-foreground">
          {t(
            'auto.components.settings.RuntimeRepairDialog.accessLinkHelp',
            'On a server with no screen, run `orca pair` there to get a link.'
          )}
        </p>
      </div>
      {showProxy ? (
        <div className="space-y-2">
          {currentProxy ? (
            <p id="runtime-repair-current-proxy" className="text-xs text-muted-foreground">
              {t(
                'auto.components.settings.RuntimeRepairDialog.currentProxy',
                'Current proxy: {{proxy}}',
                { proxy: currentProxy }
              )}
            </p>
          ) : null}
          <Label htmlFor="runtime-repair-proxy">
            {t('auto.components.settings.RuntimeHostAccessForm.proxyLabel', 'Proxy (optional)')}
          </Label>
          <Input
            id="runtime-repair-proxy"
            value={proxyInput}
            disabled={busy || removeProxy}
            aria-invalid={proxyAttempted && proxyInvalid}
            aria-describedby={
              proxyAttempted && proxyInvalid
                ? 'runtime-repair-proxy-error'
                : 'runtime-repair-proxy-help'
            }
            onChange={(event) => setProxyInput(event.target.value)}
            placeholder={t(
              'auto.components.settings.RuntimeHostAccessForm.proxyPlaceholder',
              'http://127.0.0.1:7890'
            )}
            className="min-w-0 font-mono"
          />
          <p id="runtime-repair-proxy-help" className="text-xs text-muted-foreground">
            {t(
              'auto.components.settings.RuntimeRepairDialog.proxyHelp',
              'Only this server’s direct connection uses this proxy. Leave blank to keep the current proxy.'
            )}
          </p>
          {proxyAttempted && proxyInvalid && !proxyValidation.ok ? (
            <p id="runtime-repair-proxy-error" role="alert" className="text-xs text-destructive">
              {translateRemoteRuntimeProxyFailure(proxyValidation.code, t)}
            </p>
          ) : null}
          {currentProxy ? (
            <label className="flex items-center gap-2 text-xs">
              <Checkbox
                checked={removeProxy}
                disabled={busy}
                onCheckedChange={(checked) => setRemoveProxy(checked === true)}
              />
              <span>
                {t('auto.components.settings.RuntimeRepairDialog.removeProxy', 'Remove proxy')}
              </span>
            </label>
          ) : null}
        </div>
      ) : null}
      {failure ? (
        <RuntimeHostAccessFailureAlert
          id="runtime-repair-error"
          failure={failure}
          endpoint={parsed.ok ? parsed.value.displayEndpoint : null}
        />
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
          {t('auto.components.settings.RuntimeHostAccessForm.cancel', 'Cancel')}
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Link2 />}
          {t('auto.components.settings.RuntimeRepairDialog.submit', 'Re-pair')}
        </Button>
      </DialogFooter>
    </form>
  )
}
