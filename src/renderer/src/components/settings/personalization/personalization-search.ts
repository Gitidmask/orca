import { translate } from '@/i18n/i18n'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translateSearchKeyword } from '../search/settings-search-keywords'

export const getPersonalizationPaneSearchEntries = createLocalizedCatalog(() => [
  {
    title: translate(
      'settings.personalization.notificationClick.title',
      'Open conversations from notifications'
    ),
    description: translate(
      'settings.personalization.notificationClick.description',
      'Desktop notification clicks open the Conversations panel instead of the workspace.'
    ),
    keywords: [
      ...translateSearchKeyword('settings.personalization.keywords.notification', 'notification'),
      ...translateSearchKeyword('settings.personalization.keywords.click', 'click'),
      ...translateSearchKeyword('settings.personalization.keywords.conversations', 'conversations')
    ]
  },
  {
    title: translate('settings.personalization.showOriginal.title', 'Show original conversations'),
    description: translate(
      'settings.personalization.showOriginal.description',
      'Restore the original conversation panel in workspaces.'
    ),
    keywords: [
      ...translateSearchKeyword('settings.personalization.keywords.original', 'original'),
      ...translateSearchKeyword('settings.personalization.keywords.workspace', 'workspace')
    ]
  },
  {
    title: translate('settings.personalization.revealCurrent.title', 'Show Reveal current'),
    description: translate(
      'settings.personalization.revealCurrent.description',
      'Show the Reveal current button in the Conversations panel.'
    ),
    keywords: [
      ...translateSearchKeyword(
        'settings.personalization.keywords.revealCurrent',
        'reveal current'
      ),
      ...translateSearchKeyword('settings.personalization.keywords.conversations', 'conversations')
    ]
  },
  {
    title: translate('settings.personalization.workspaceGroupScale.title', 'Workspace group size'),
    description: translate(
      'settings.personalization.workspaceGroupScale.description',
      'Scale workspace icons and titles in the Conversations panel.'
    ),
    keywords: [
      ...translateSearchKeyword(
        'settings.personalization.keywords.workspaceGroupScale',
        'workspace group size'
      ),
      ...translateSearchKeyword('settings.personalization.keywords.scale', 'scale'),
      ...translateSearchKeyword('settings.personalization.keywords.workspace', 'workspace')
    ]
  },
  {
    title: translate('settings.personalization.rowScale.title', 'Conversation row size'),
    description: translate(
      'settings.personalization.rowScale.description',
      'Scale conversation titles, timestamps, and vertical spacing inside workspace groups.'
    ),
    keywords: [
      ...translateSearchKeyword(
        'settings.personalization.keywords.rowScale',
        'conversation row size'
      ),
      ...translateSearchKeyword('settings.personalization.keywords.scale', 'scale'),
      ...translateSearchKeyword('settings.personalization.keywords.conversations', 'conversations')
    ]
  },
  {
    title: translate('settings.personalization.doneAfter.title', 'Done after'),
    description: translate(
      'settings.personalization.doneAfter.description',
      'Hours without a new user message before a conversation moves to Done.'
    ),
    keywords: [
      ...translateSearchKeyword('settings.personalization.keywords.done', 'done'),
      ...translateSearchKeyword('settings.personalization.keywords.completed', 'completed'),
      ...translateSearchKeyword('settings.personalization.keywords.hours', 'hours')
    ]
  }
])
