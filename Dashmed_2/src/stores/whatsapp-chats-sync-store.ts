import { create } from 'zustand'

export type WhatsappChatsSyncPhase = 'idle' | 'syncing' | 'done' | 'error'

interface WhatsappChatsSyncState {
  workspaceId: string | null
  phase: WhatsappChatsSyncPhase
  /** 0–100: estimativa visual enquanto a API não envia progresso real */
  progress: number
  chatsCount: number
  detail: string
  error: string | null
}

interface WhatsappChatsSyncActions {
  reset: () => void
  setSyncing: (workspaceId: string) => void
  setProgress: (value: number) => void
  setDone: (chatsCount: number) => void
  setError: (message: string) => void
}

export type WhatsappChatsSyncStore = WhatsappChatsSyncState &
  WhatsappChatsSyncActions

const initialState: WhatsappChatsSyncState = {
  workspaceId: null,
  phase: 'idle',
  progress: 0,
  chatsCount: 0,
  detail: '',
  error: null,
}

let doneResetTimer: number | null = null

export const useWhatsAppChatsSyncStore = create<WhatsappChatsSyncStore>(
  (set, get) => ({
    ...initialState,
    reset: () => {
      if (doneResetTimer) window.clearTimeout(doneResetTimer)
      doneResetTimer = null
      set(initialState)
    },
    setSyncing: (workspaceId: string) => {
      if (doneResetTimer) window.clearTimeout(doneResetTimer)
      doneResetTimer = null
      set({
        workspaceId,
        phase: 'syncing',
        progress: 5,
        chatsCount: 0,
        error: null,
        detail:
          'Sincronizando conversas com o WhatsApp. Na primeira vez isso pode levar vários minutos.',
      })
    },
    setProgress: (value: number) => {
      if (get().phase !== 'syncing') return
      set({
        progress: Math.min(Math.max(Math.round(value), 0), 100),
      })
    },
    setDone: (chatsCount: number) => {
      if (doneResetTimer) window.clearTimeout(doneResetTimer)
      doneResetTimer = window.setTimeout(() => {
        get().reset()
        doneResetTimer = null
      }, 5500)

      const detail =
        chatsCount === 0
          ? 'Lista de conversas carregada (vazia por enquanto).'
          : `${chatsCount} conversas carregadas.`

      set({
        phase: 'done',
        progress: 100,
        chatsCount,
        detail,
        error: null,
      })
    },
    setError: (message: string) => {
      if (doneResetTimer) window.clearTimeout(doneResetTimer)
      doneResetTimer = null
      set({
        phase: 'error',
        progress: 0,
        chatsCount: 0,
        error: message,
        detail: '',
      })
    },
  })
)
