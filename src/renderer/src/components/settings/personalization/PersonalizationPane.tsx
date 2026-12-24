import { useId, useState } from 'react'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import {
  MAX_CONVERSATION_ROW_SCALE,
  MAX_CONVERSATION_WORKSPACE_GROUP_SCALE,
  MIN_CONVERSATION_ROW_SCALE,
  MIN_CONVERSATION_WORKSPACE_GROUP_SCALE,
  normalizeConversationDoneAfterHours,
  normalizeConversationRowScale,
  normalizeConversationWorkspaceGroupScale,
  parseConversationDoneAfterHoursInput
} from '../../../../../shared/settings/conversation-personalization'
import { useTranslate } from '@/i18n/use-translate'
import { Input } from '../../ui/input'
import { Slider } from '../../ui/slider'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { SettingsRow, SettingsSwitchRow } from '../form-controls/SettingsFormControls'

function ConversationScaleSlider({
  label,
  value,
  min,
  max,
  onChange
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}): React.JSX.Element {
  const [draft, setDraft] = useState({ saved: value, value })
  if (draft.saved !== value) {
    setDraft({ saved: value, value })
  }
  return (
    <div className="flex items-center gap-2">
      <div className="w-40">
        <Slider
          min={Math.round(min * 100)}
          max={Math.round(max * 100)}
          step={5}
          value={[Math.round(draft.value * 100)]}
          thumbLabels={[label]}
          thumbValueLabels={[`${Math.round(draft.value * 100)}%`]}
          onValueChange={([next]) => {
            if (next !== undefined) {
              setDraft({ saved: value, value: next / 100 })
            }
          }}
          onValueCommit={([next]) => {
            if (next !== undefined) {
              onChange(next / 100)
            }
          }}
        />
      </div>
      <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">
        {Math.round(draft.value * 100)}%
      </span>
    </div>
  )
}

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
  const workspaceGroupScale = normalizeConversationWorkspaceGroupScale(
    settings.conversationWorkspaceGroupScale
  )
  const rowScale = normalizeConversationRowScale(settings.conversationRowScale)
  const workspaceGroupLabel = t(
    'settings.personalization.workspaceGroupScale.title',
    'Workspace group size'
  )
  const rowScaleLabel = t('settings.personalization.rowScale.title', 'Conversation row size')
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
        label={workspaceGroupLabel}
        description={t(
          'settings.personalization.workspaceGroupScale.description',
          'Scale workspace icons and titles in the Conversations panel.'
        )}
        control={
          <ConversationScaleSlider
            label={workspaceGroupLabel}
            value={workspaceGroupScale}
            min={MIN_CONVERSATION_WORKSPACE_GROUP_SCALE}
            max={MAX_CONVERSATION_WORKSPACE_GROUP_SCALE}
            onChange={(value) => void updateSettings({ conversationWorkspaceGroupScale: value })}
          />
        }
      />
      <SettingsRow
        label={rowScaleLabel}
        description={t(
          'settings.personalization.rowScale.description',
          'Scale conversation titles, timestamps, and vertical spacing inside workspace groups.'
        )}
        control={
          <ConversationScaleSlider
            label={rowScaleLabel}
            value={rowScale}
            min={MIN_CONVERSATION_ROW_SCALE}
            max={MAX_CONVERSATION_ROW_SCALE}
            onChange={(value) => void updateSettings({ conversationRowScale: value })}
          />
        }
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
