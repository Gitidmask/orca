import { createContext, useContext, type ReactNode } from 'react'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { useConversationAutoCompletion } from './use-conversation-auto-completion'
import { useConversationHistorySource } from './use-conversation-history-source'
import { useConversationTabCloseCompletion } from './use-conversation-tab-close-completion'
import { useConversationWorkspaceRemoval } from './use-conversation-workspace-removal'

type ConversationHistorySource = ReturnType<typeof useConversationHistorySource>

const ConversationHistoryContext = createContext<ConversationHistorySource | null>(null)

export function ConversationHistoryProvider({
  children
}: {
  children: ReactNode
}): React.JSX.Element {
  return isMainWindow() ? (
    <MainConversationHistoryProvider>{children}</MainConversationHistoryProvider>
  ) : (
    <>{children}</>
  )
}

function MainConversationHistoryProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const source = useConversationHistorySource()
  useConversationAutoCompletion(source.history)
  useConversationTabCloseCompletion(source.history)
  useConversationWorkspaceRemoval(source.history)
  return (
    <ConversationHistoryContext.Provider value={source}>
      {children}
    </ConversationHistoryContext.Provider>
  )
}

export function useConversationHistory(): ConversationHistorySource {
  const value = useContext(ConversationHistoryContext)
  if (!value) {
    throw new Error('useConversationHistory must be used inside ConversationHistoryProvider')
  }
  return value
}

export function useOptionalConversationHistory(): ConversationHistorySource | null {
  return useContext(ConversationHistoryContext)
}

export type { ConversationHistorySource }
