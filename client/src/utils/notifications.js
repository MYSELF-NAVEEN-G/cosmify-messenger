/**
 * Checks whether browser Notifications API is available.
 */
export const isNotificationSupported = () =>
  typeof window !== 'undefined' && 'Notification' in window;

/**
 * Returns current Notification permission or 'unsupported'.
 */
export const getNotificationPermission = () => {
  if (!isNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
};

/**
 * Requests OS/browser notification permission cleanly on user gesture.
 */
export const requestBrowserNotificationPermission = async () => {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return window.Notification.permission || 'default';
  }
};

/**
 * Displays a WhatsApp-style OS/device notification via Service Worker (preferred for PWA/mobile)
 * or falls back to window.Notification.
 */
export const showSystemNotification = async ({
  title,
  body,
  icon = '/logo.png',
  tag,
  chatId = '',
  requireInteraction = false
}) => {
  if (!isNotificationSupported() || window.Notification.permission !== 'granted') {
    return false;
  }

  const resolvedTag = tag || (chatId ? `chat_${chatId}` : 'cosmify_alert');
  const options = {
    body: body || 'New message',
    icon: icon || '/logo.png',
    badge: '/logo.png',
    tag: resolvedTag,
    renotify: true,
    vibrate: [180, 70, 180],
    requireInteraction,
    data: {
      chatId,
      url: chatId ? `/?chat=${encodeURIComponent(chatId)}` : '/'
    }
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title || 'Cosmify', options);
        return true;
      }
    }
  } catch {
    // Fall back to direct window.Notification below
  }

  try {
    const n = new window.Notification(title || 'Cosmify', options);
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus restriction
      }
      if (chatId) {
        window.dispatchEvent(new CustomEvent('cosmify-open-chat', { detail: { chatId } }));
      }
      n.close();
    };
    return true;
  } catch {
    return false;
  }
};
