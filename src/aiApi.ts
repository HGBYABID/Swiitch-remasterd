import { invoke } from '@tauri-apps/api/core'

export type AiProvider = 'qwen' | 'deepseek'

export interface AiPaneBounds {
  provider: AiProvider
  x: number
  y: number
  width: number
  height: number
  visible: boolean
}

export const AI_PROVIDERS: Record<
  AiProvider,
  { name: string; host: string; url: string; accent: string }
> = {
  qwen: {
    name: 'Qwen',
    host: 'chat.qwen.ai',
    url: 'https://chat.qwen.ai/',
    accent: '#8b5cf6'
  },
  deepseek: {
    name: 'DeepSeek',
    host: 'chat.deepseek.com',
    url: 'https://chat.deepseek.com/',
    accent: '#38bdf8'
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export async function syncAiPanes(panes: AiPaneBounds[]): Promise<boolean> {
  if (!isTauriRuntime()) return false
  try {
    await invoke('ai_pane_sync', { panes })
    return true
  } catch (err) {
    console.error('Failed to sync AI panes:', err)
    return false
  }
}

export async function reloadAiPane(provider: AiProvider): Promise<void> {
  if (!isTauriRuntime()) return
  try {
    await invoke('ai_pane_reload', { provider })
  } catch (err) {
    console.error('Failed to reload AI pane:', err)
  }
}

export async function clearAiSession(provider: AiProvider): Promise<void> {
  if (!isTauriRuntime()) return
  try {
    await invoke('ai_pane_clear_session', { provider })
  } catch (err) {
    console.error('Failed to clear AI session:', err)
  }
}

export async function fillAiPrompt(
  provider: AiProvider,
  prompt: string,
  send: boolean
): Promise<void> {
  if (!isTauriRuntime()) return
  try {
    await invoke('ai_pane_fill_prompt', { provider, prompt, send })
  } catch (err) {
    console.error('Failed to fill AI prompt:', err)
  }
}

export function hiddenAiPanes(): AiPaneBounds[] {
  return (['qwen', 'deepseek'] as AiProvider[]).map((provider) => ({
    provider,
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    visible: false
  }))
}
