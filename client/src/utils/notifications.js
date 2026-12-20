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

let notifSeq = 0;

const toAbsoluteUrl = (pathOrUrl) => {
  if (typeof window === 'undefined') return pathOrUrl;
  try {
    return new URL(pathOrUrl, window.location.origin).href;
  } catch {
    return pathOrUrl;
  }
};

const isUnsupportedNotificationIcon = (url) => {
  if (!url || typeof url !== 'string') return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (/^data:image\/svg\+xml/i.test(trimmed)) return true;
  if (/\.svg(\?|#|$)/i.test(trimmed)) return true;
  if (/api\.dicebear\.com\/.*\/svg/i.test(trimmed)) return true;
  return false;
};

/**
 * Resolves a notification icon that OS/browser toasts can always render (SVG icons fail on Windows/Android).
 */
export const resolveNotificationIcon = (icon) => {
  const defaultIcon = toAbsoluteUrl('/icon-192.png');
  if (isUnsupportedNotificationIcon(icon) || icon === '/logo.png') {
    return defaultIcon;
  }
  if (icon.startsWith('/')) {
    return toAbsoluteUrl(icon);
  }
  return icon;
};

/**
 * Displays a WhatsApp-style OS/device notification via Service Worker (preferred for PWA/mobile)
 * or falls back to window.Notification.
 */
export const showSystemNotification = async ({
  title,
  body,
  icon = '/icon-192.png',
  tag,
  chatId = '',
  requireInteraction = false
}) => {
  if (!isNotificationSupported() || window.Notification.permission !== 'granted') {
    return false;
  }

  // Unique tag per message prevents OS/browser from swallowing or overwriting rapid follow-up messages
  const resolvedTag = tag || `${chatId ? `chat_${chatId}` : 'cosmify_alert'}_${Date.now()}_${++notifSeq}`;
  const resolvedIcon = resolveNotificationIcon(icon);
  const resolvedBadge = toAbsoluteUrl('/notif-badge.png');

  const options = {
    body: body || 'New message',
    icon: resolvedIcon,
    badge: resolvedBadge,
    tag: resolvedTag,
    renotify: true,
    silent: false,
    timestamp: Date.now(),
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
