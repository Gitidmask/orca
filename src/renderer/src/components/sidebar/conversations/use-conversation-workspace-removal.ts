import { useEffect, useRef } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { writerForProfile } from '../threads/thread-history-writer'
import {
  registerConversationWorkspaceRemoval,
  type RemovedConversationWorkspace
} from './conversation-workspace-removal'
import type { ConversationHistory } from './use-conversation-history-source'

type PendingWorkspaceRemoval = {
  workspaceId: string
  executionHostId: NonNullable<RemovedConversationWorkspace['executionHostId']>
}

export function useConversationWorkspaceRemoval(history: ConversationHistory): void {
  const profile = useAppStoreKey('activeOrcaProfileId')
  const historyRef = useRef(history)
  const pending = useRef<PendingWorkspaceRemoval[]>([])

  useEffect(() => {
    historyRef.current = history
  }, [history])

  useEffect(() => {
    const pendingRemovals = pending.current
    const unregister = registerConversationWorkspaceRemoval((removal) => {
      if (removal.profile !== profile) {
        return false
      }
      if (!removal.executionHostId) {
        return true
      }
      const current = historyRef.current
      if (!current.ready) {
        pendingRemovals.push({
          workspaceId: removal.workspaceId,
          executionHostId: removal.executionHostId
        })
        return true
      }
      void current.removeWorkspace(removal.workspaceId, removal.executionHostId).catch((error) => {
        console.warn('Could not remove conversations for the deleted workspace', error)
      })
      return true
    })
    return () => {
      unregister()
      const remaining = pendingRemovals.splice(0)
      if (!profile) {
        return
      }
      for (const target of remaining) {
        void writerForProfile(profile)
          .removeWorkspace(target.workspaceId, target.executionHostId)
          .catch((error) => {
            console.warn(
              'Could not remove persisted conversations for the deleted workspace',
              error
            )
          })
      }
    }
  }, [profile])

  useEffect(() => {
    if (!history.ready) {
      return
    }
    const queued = pending.current.splice(0)
    for (const target of queued) {
      void historyRef.current
        .removeWorkspace(target.workspaceId, target.executionHostId)
        .catch((error) => {
          console.warn('Could not remove conversations for the deleted workspace', error)
        })
    }
  }, [history.ready])
}
