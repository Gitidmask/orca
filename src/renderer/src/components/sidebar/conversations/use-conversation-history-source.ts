import { useStructuredChatTabNames } from '@/runtime/native-chat/naming/structured-chat-name-observation'
import { useBots } from '@/lib/bot-catalog'
import { useBotGroups } from '@/lib/bot-group-list'
import { findBotByWorkspace } from '../../bots/bot-workspace'
import { selectFolderAncestorsByIdentity } from '../../bots/use-worktree-bot'
import { useRuntimeStatusByEnvironmentId } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { getWorktreeHostIdentity } from '../../../../../shared/worktree/host-qualified-identity'
import { isBotHome } from '../../../../../shared/bots/bot-homes'
import { physicalWorkspaceOf } from '../../../../../shared/workspace/identity/person-workspace-key'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { useCallback, useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { useAllAgentPaneThreads } from '../../activity/threads/use-agent-pane-threads'
import { useThreadHistory } from '../threads/thread-history'
import type { Worktree } from '../../../../../shared/worktree/types'
import { sidebarThreads } from '../threads/sidebar-threads'

export type ConversationHistory = ReturnType<typeof useThreadHistory>

export function useConversationHistorySource() {
  const t = useTranslate()
  const { allThreads, storeData } = useAllAgentPaneThreads({ inbox: true })
  const bots = useBots()
  const groups = useBotGroups()
  const statuses = useRuntimeStatusByEnvironmentId()
  const ancestors = useAppStoreFields(
    [
      'worktreesByRepo',
      'worktreeLineageById',
      'crossStoreLineageByStoreKey',
      'ownLineageInstallationId',
      'removedRuntimeEnvironmentIds',
      'pendingSidebarParents',
      'workspaceLineageByChildKey',
      'folderWorkspaces'
    ],
    (state) => selectFolderAncestorsByIdentity(state, statuses)
  )
  const botsByHomeFolder = useMemo(() => Map.groupBy(bots, (bot) => bot.folderWorkspaceId), [bots])
  const groupHomes = useMemo(
    () => new Set<string>(groups.map((group) => folderWorkspaceKey(group.folderWorkspaceId))),
    [groups]
  )
  const isBotWorkspace = useCallback(
    (workspace: Worktree) =>
      Boolean(
        findBotByWorkspace(bots, workspace.id, workspace.hostId) ||
        groupHomes.has(physicalWorkspaceOf(workspace.id)) ||
        (bots.length > 0 &&
          ancestors
            .get(getWorktreeHostIdentity(workspace))
            ?.some((folder) =>
              botsByHomeFolder.get(folder.id)?.some((bot) => isBotHome(folder, bot))
            ))
      ),
    [bots, botsByHomeFolder, groupHomes, ancestors]
  )
  const names = useStructuredChatTabNames()
  const live = useMemo(
    () =>
      sidebarThreads(
        { allThreads, storeData },
        names,
        t('threads.untitled', 'New thread'),
        isBotWorkspace
      ),
    [allThreads, storeData, names, t, isBotWorkspace]
  )
  const history = useThreadHistory(live, storeData, isBotWorkspace, allThreads)
  return { history, storeData }
}
