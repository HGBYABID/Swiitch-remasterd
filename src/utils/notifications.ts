// Cross-environment desktop notification helper (Tauri native + Web Notification API fallback)

export async function sendStudyNotification(title: string, body: string): Promise<void> {
  try {
    if (window.api?.sendDesktopNotification) {
      const sent = await window.api.sendDesktopNotification(title, body)
      if (sent) return
    }
  } catch {
    // Fall through to Web Notification API
  }

  try {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') {
        new Notification(title, { body })
      } else if (Notification.permission === 'default') {
        const perm = await Notification.requestPermission()
        if (perm === 'granted') {
          new Notification(title, { body })
        }
      }
    }
  } catch {
    // Notifications unavailable in this environment
  }
}
