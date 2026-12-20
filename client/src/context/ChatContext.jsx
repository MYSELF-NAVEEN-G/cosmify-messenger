import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { auth, db, isFirebaseConfigured } from '../firebase';
import { onAuthStateChanged, signOut, getRedirectResult } from 'firebase/auth';
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { playNotificationChime } from '../utils/themes';
import { showSystemNotification } from '../utils/notifications';

const ChatContext = createContext();

// eslint-disable-next-line react-refresh/only-export-components
export const useChat = () => useContext(ChatContext);

export const ChatProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(isFirebaseConfigured);
  const [selectedChat, setSelectedChat] = useState(null);
  const [chats, setChats] = useState([]);
  const [notification, setNotification] = useState([]);
  const [authError, setAuthError] = useState('');

  const selectedChatIdRef = useRef(null);
  const prevLastMsgMapRef = useRef(null);
  const notificationSoundRef = useRef(true);
  const notificationSoundStyleRef = useRef('classic');
  const desktopNotificationsRef = useRef(true);
  const mutedChatsRef = useRef([]);
  const archivedChatsRef = useRef([]);
  const blockedUsersRef = useRef([]);

  useEffect(() => {
    selectedChatIdRef.current = selectedChat?._id || null;
  }, [selectedChat?._id]);

  useEffect(() => {
    notificationSoundRef.current = user?.notificationSound !== false;
    notificationSoundStyleRef.current = user?.notificationSoundStyle || 'classic';
    desktopNotificationsRef.current = user?.desktopNotifications !== false;
    mutedChatsRef.current = Array.isArray(user?.mutedChats) ? user.mutedChats : [];
    archivedChatsRef.current = Array.isArray(user?.archivedChats) ? user.archivedChats : [];
    blockedUsersRef.current = Array.isArray(user?.blockedUsers) ? user.blockedUsers : [];
  }, [user?.notificationSound, user?.notificationSoundStyle, user?.desktopNotifications, user?.mutedChats, user?.archivedChats, user?.blockedUsers]);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth || !db) {
      setLoading(false);
      return;
    }

    let unsubUser = null;
    let unsubAuth = null;

    const init = async () => {
      try {
        await getRedirectResult(auth);
      } catch (err) {
        console.error("Auth redirect error:", err);
        setAuthError(err?.code ? `Sign-in failed (${err.code}).` : 'Redirect sign-in failed.');
      }

      unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
        if (unsubUser) {
          unsubUser();
          unsubUser = null;
        }

        if (firebaseUser) {
          const userRef = doc(db, 'users', firebaseUser.uid);
          const isPasswordProvider = firebaseUser.providerData?.some(p => p.providerId === 'password')
            && !firebaseUser.providerData?.some(p => p.providerId !== 'password');

          unsubUser = onSnapshot(userRef, (docSnap) => {
            if (docSnap.exists()) {
              const userData = docSnap.data();
              const needsEmailVerification = isPasswordProvider && !firebaseUser.emailVerified && !userData.phone;
              setUser({
                ...firebaseUser,
                ...userData,
                _id: firebaseUser.uid,
                profileComplete: !!userData.phone,
                needsEmailVerification
              });
            } else {
              const needsEmailVerification = isPasswordProvider && !firebaseUser.emailVerified;
              setUser({
                ...firebaseUser,
                _id: firebaseUser.uid,
                profileComplete: false,
                needsEmailVerification
              });
            }
            setLoading(false);
          }, (error) => {
            console.error("User listener error:", error);
            setUser({
              ...firebaseUser,
              _id: firebaseUser.uid,
              profileComplete: false,
              needsEmailVerification: isPasswordProvider && !firebaseUser.emailVerified
            });
            setLoading(false);
          });
        } else {
          setUser(null);
          setSelectedChat(null);
          setChats([]);
          prevLastMsgMapRef.current = null;
          setLoading(false);
        }
      });
    };

    init();

    return () => {
      if (unsubAuth) unsubAuth();
      if (unsubUser) unsubUser();
    };
  }, []);

  // State Synchronization: Keep selectedChat in sync with the live chats array
  useEffect(() => {
    if (chats.length === 0) return;

    setSelectedChat(prev => {
      if (!prev?._id) return prev;
      const updatedChat = chats.find(c => c._id === prev._id);
      if (!updatedChat) return prev;
      if (JSON.stringify(updatedChat) !== JSON.stringify(prev)) {
        return updatedChat;
      }
      return prev;
    });
  }, [chats]);

  // In-app notification detector for incoming background messages
  useEffect(() => {
    if (!user?._id || chats.length === 0) return;

    const currentMap = {};
    chats.forEach((c) => {
      const lm = c.lastMessage;
      if (lm) {
        const ts = lm.createdAt?.seconds || lm.createdAt || '';
        currentMap[c._id] = `${lm.senderId}:${lm.text}:${ts}`;
      }
    });

    if (prevLastMsgMapRef.current === null) {
      prevLastMsgMapRef.current = currentMap;
      return;
    }

    const prevMap = prevLastMsgMapRef.current;
    const isWindowInactive = typeof document !== 'undefined' && (document.hidden || !document.hasFocus());

    chats.forEach((c) => {
      const lm = c.lastMessage;
      if (!lm) return;
      const key = currentMap[c._id];
      const isNew = prevMap[c._id] !== key;
      const isFromOther = lm.senderId && lm.senderId !== user._id && lm.senderId !== 'system';
      const isBackgroundChat = selectedChatIdRef.current !== c._id;
      const isMuted = mutedChatsRef.current.includes(c._id);
      const isArchived = archivedChatsRef.current.includes(c._id);
      const isBlockedSender = !c.isGroup && blockedUsersRef.current.includes(lm.senderId);

      if (isNew && isFromOther && !isMuted && !isArchived && !isBlockedSender && (isBackgroundChat || isWindowInactive)) {
        const senderTitle = c.isGroup
          ? c.groupName
          : (c.otherParticipant?.username || c.otherParticipant?.phone || 'New Message');
        const avatar = c.isGroup
          ? c.groupAvatar
          : c.otherParticipant?.avatar;
        const bodyText = lm.text || 'Sent an attachment';

        if (isBackgroundChat) {
          const notifId = `${c._id}_${Date.now()}`;
          setNotification(prev => [
            ...prev.slice(-2),
            {
              id: notifId,
              chatId: c._id,
              title: senderTitle,
              text: bodyText,
              avatar,
              chat: c
            }
          ]);

          setTimeout(() => {
            setNotification(prev => prev.filter(n => n.id !== notifId));
          }, 5000);
        }

        if (notificationSoundRef.current) {
          playNotificationChime(notificationSoundStyleRef.current);
        }

        if (desktopNotificationsRef.current) {
          showSystemNotification({
            title: senderTitle,
            body: bodyText,
            icon: avatar || '/logo.png',
            chatId: c._id
          });
        }
      }
    });

    prevLastMsgMapRef.current = currentMap;
  }, [chats, user?._id]);

  // Update browser tab title with live unread message count like WhatsApp Web
  useEffect(() => {
    if (!user?._id) {
      document.title = 'Cosmify';
      return;
    }
    const archived = new Set(user.archivedChats || []);
    const unreadTotal = chats.reduce((sum, c) => {
      if (archived.has(c._id)) return sum;
      return sum + (c.unreadCounts?.[user._id] || 0);
    }, 0);
    document.title = unreadTotal > 0 ? `(${unreadTotal > 99 ? '99+' : unreadTotal}) Cosmify` : 'Cosmify';
  }, [chats, user?._id, user?.archivedChats]);

  // Open target conversation when user clicks an OS / Service Worker notification
  useEffect(() => {
    if (chats.length === 0) return;

    const openChatById = (chatId) => {
      if (!chatId) return;
      const found = chats.find((c) => c._id === chatId);
      if (found) {
        setSelectedChat(found);
      }
    };

    try {
      const params = new URLSearchParams(window.location.search);
      const queryChat = params.get('chat');
      if (queryChat) {
        openChatById(queryChat);
        params.delete('chat');
        const nextUrl = params.toString() ? `${window.location.pathname}?${params.toString()}` : window.location.pathname;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // Ignore URL parse error
    }

    const handleCustomOpen = (e) => openChatById(e.detail?.chatId);
    const handleSwMessage = (e) => {
      if (e.data?.type === 'OPEN_CHAT') openChatById(e.data.chatId);
    };

    window.addEventListener('cosmify-open-chat', handleCustomOpen);
    navigator.serviceWorker?.addEventListener?.('message', handleSwMessage);
    return () => {
      window.removeEventListener('cosmify-open-chat', handleCustomOpen);
      navigator.serviceWorker?.removeEventListener?.('message', handleSwMessage);
    };
  }, [chats]);

  // Theme application: Apply theme class to document.body
  useEffect(() => {
    const activeThemeId = selectedChat?.theme || user?.defaultTheme || 'default';
    const themeClass = `theme-${activeThemeId}`;

    const currentClasses = Array.from(document.body.classList);
    currentClasses.forEach(c => {
      if (c.startsWith('theme-')) document.body.classList.remove(c);
    });

    document.body.classList.add(themeClass);
  }, [selectedChat?.theme, user?.defaultTheme, user?._id]);

  // Presence logic: Update online/offline status & lastSeen
  useEffect(() => {
    if (!user?._id || !db) return;

    const userRef = doc(db, 'users', user._id);

    const setOnline = () => {
      setDoc(userRef, { status: 'online', lastSeen: serverTimestamp() }, { merge: true }).catch(console.error);
    };

    const setOffline = () => {
      setDoc(userRef, { status: 'offline', lastSeen: serverTimestamp() }, { merge: true }).catch(console.error);
    };

    setOnline();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setOnline();
      } else {
        setOffline();
      }
    };

    window.addEventListener('beforeunload', setOffline);
    window.addEventListener('pagehide', setOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('beforeunload', setOffline);
      window.removeEventListener('pagehide', setOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
      setOffline();
    };
  }, [user?._id]);

  const dismissNotification = useCallback((id) => {
    setNotification(prev => prev.filter(n => n.id !== id));
  }, []);

  const refreshAuthUser = useCallback(async () => {
    if (!auth?.currentUser) return false;
    await auth.currentUser.reload();
    const fresh = auth.currentUser;
    const isPasswordProvider = fresh.providerData?.some(p => p.providerId === 'password')
      && !fresh.providerData?.some(p => p.providerId !== 'password');
    setUser(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        emailVerified: fresh.emailVerified,
        needsEmailVerification: isPasswordProvider && !fresh.emailVerified && !prev.phone
      };
    });
    return fresh.emailVerified;
  }, []);

  const updateSettings = useCallback(async (settings) => {
    if (!user?._id || !db) return;
    setUser(prev => ({ ...prev, ...settings }));
    try {
      await setDoc(doc(db, 'users', user._id), settings, { merge: true });
    } catch (err) {
      console.error("Update settings failure:", err);
    }
  }, [user?._id]);

  const logout = useCallback(async () => {
    try {
      if (user?._id && db) {
        await setDoc(doc(db, 'users', user._id), { status: 'offline', lastSeen: serverTimestamp() }, { merge: true });
      }
      if (auth) {
        await signOut(auth);
      }
      setSelectedChat(null);
      setChats([]);
      prevLastMsgMapRef.current = null;
    } catch (error) {
      console.error("Error signing out:", error);
    }
  }, [user?._id]);

  return (
    <ChatContext.Provider
      value={{
        user,
        setUser,
        loading,
        selectedChat,
        setSelectedChat,
        chats,
        setChats,
        notification,
        setNotification,
        dismissNotification,
        authError,
        setAuthError,
        refreshAuthUser,
        updateSettings,
        logout
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};
