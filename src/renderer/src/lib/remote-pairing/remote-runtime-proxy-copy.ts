import type { RemoteRuntimeProxyUrlFailureCode } from '../../../../shared/remote-runtime/proxy/remote-runtime-proxy-url'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'

export function translateRemoteRuntimeProxyFailure(
  code: RemoteRuntimeProxyUrlFailureCode,
  t: Translate = translate
): string {
  switch (code) {
    case 'tooLong':
      return t('auto.lib.remoteRuntimeProxyCopy.tooLong', 'Proxy URL is too long.')
    case 'invalid':
      return t('auto.lib.remoteRuntimeProxyCopy.invalid', 'Enter a valid proxy URL.')
    case 'unsupportedProtocol':
      return t(
        'auto.lib.remoteRuntimeProxyCopy.unsupportedProtocol',
        'Use an HTTP, HTTPS, or SOCKS5 proxy URL.'
      )
    case 'missingHost':
      return t('auto.lib.remoteRuntimeProxyCopy.missingHost', 'Proxy URL must include a host.')
    case 'invalidPort':
      return t('auto.lib.remoteRuntimeProxyCopy.invalidPort', 'Enter a valid proxy port.')
    case 'credentialsTooLong':
      return t(
        'auto.lib.remoteRuntimeProxyCopy.credentialsTooLong',
        'Proxy username or password is too long.'
      )
  }
}
