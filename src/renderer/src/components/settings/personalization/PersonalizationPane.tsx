import { useId, useState } from 'react'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import {
  normalizeConversationDoneAfterHours,
  parseConversationDoneAfterHoursInput
} from '../../../../../shared/settings/conversation-personalization'
import { useTranslate } from '@/i18n/use-translate'
import { Input } from '../../ui/input'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { SettingsRow, SettingsSwitchRow } from '../form-controls/SettingsFormControls'

export function PersonalizationPane({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void | Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const inputId = useId()
  const threshold = normalizeConversationDoneAfterHours(settings.conversationDoneAfterHours)
  const [draft, setDraft] = useState(String(threshold))
  const [previousThreshold, setPreviousThreshold] = useState(threshold)
  const [invalid, setInvalid] = useState(false)
  if (threshold !== previousThreshold) {
    setPreviousThreshold(threshold)
    setDraft(String(threshold))
    setInvalid(false)
  }

  const commitThreshold = (): void => {
    const parsed = parseConversationDoneAfterHoursInput(draft)
    if (parsed === null) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    if (parsed !== threshold) {
      void updateSettings({ conversationDoneAfterHours: parsed })
    }
  }

  const notifications = settings.notifications
  return (
    <SettingsGroup>
      <SettingsSwitchRow
        label={t(
          'settings.personalization.notificationClick.title',
          'Open conversations from notifications'
        )}
        description={t(
          'settings.personalization.notificationClick.description',
          'Desktop notification clicks open the Conversations panel instead of the workspace.'
        )}
        checked={notifications.openConversationsOnClick === true}
        onChange={(checked) =>
          void updateSettings({
            notifications: {
              ...notifications,
              openConversationsOnClick: checked
            }
          })
        }
      />
      <SettingsSwitchRow
        label={t('settings.personalization.showOriginal.title', 'Show original conversations')}
        description={t(
          'settings.personalization.showOriginal.description',
          'Restore the original conversation panel in workspaces.'
        )}
        checked={settings.showOriginalConversationPanel === true}
        onChange={(checked) => void updateSettings({ showOriginalConversationPanel: checked })}
      />
      <SettingsSwitchRow
        label={t('settings.personalization.revealCurrent.title', 'Show Reveal current')}
        description={t(
          'settings.personalization.revealCurrent.description',
          'Show the Reveal current button in the Conversations panel.'
        )}
        checked={settings.showConversationRevealCurrent !== false}
        onChange={(checked) => void updateSettings({ showConversationRevealCurrent: checked })}
      />
      <SettingsRow
        label={t('settings.personalization.doneAfter.title', 'Done after')}
        description={t(
          'settings.personalization.doneAfter.description',
          'Hours without a new user message before a conversation moves to Done.'
        )}
        htmlFor={inputId}
        note={
          invalid ? (
            <p className="text-xs text-destructive">
              {t('settings.personalization.doneAfter.invalid', 'Enter a number greater than 0.')}
            </p>
          ) : undefined
        }
        control={
          <div className="flex items-center gap-2">
            <Input
              id={inputId}
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={draft}
              aria-invalid={invalid || undefined}
              onChange={(event) => {
                setDraft(event.target.value)
                setInvalid(false)
              }}
              onBlur={commitThreshold}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  commitThreshold()
                }
              }}
              className="w-24 text-right"
            />
            <span className="text-xs text-muted-foreground">
              {t('settings.personalization.doneAfter.hours', 'hours')}
            </span>
          </div>
        }
      />
    </SettingsGroup>
  )
}
