import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { auth, db, isFirebaseConfigured } from '../firebase';
import { onAuthStateChanged, signOut, getRedirectResult } from 'firebase/auth';
import { doc, onSnapshot, setDoc, serverTimestamp, collection, query, orderBy, limit } from 'firebase/firestore';
import { playNotificationChime } from '../utils/themes';
import { showSystemNotification } from '../utils/notifications';
import { getBlueIdStatus } from '../utils/chatActions';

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
  const chatsRef = useRef([]);
  const prevLastMsgMapRef = useRef(null);
  const notifiedMsgIdsRef = useRef(new Set());
  const msgStreamReadyRef = useRef(false);
  const msgStreamFailedRef = useRef(false);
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
    chatsRef.current = chats;
  }, [chats]);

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
    let unsubBlueRequest = null;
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
        if (unsubBlueRequest) {
          unsubBlueRequest();
          unsubBlueRequest = null;
        }

        if (firebaseUser) {
          const userRef = doc(db, 'users', firebaseUser.uid);
          const blueReqRef = doc(db, 'blueStatusRequests', firebaseUser.uid);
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

          // Sync manual admin decision from blueStatusRequests/{uid} onto user profile
          unsubBlueRequest = onSnapshot(blueReqRef, (reqSnap) => {
            if (!reqSnap.exists()) return;
            const reqData = reqSnap.data() || {};
            const normalized = getBlueIdStatus({ blueIdStatus: reqData.status });
            if (normalized === 'approved') {
              setDoc(userRef, { blueIdStatus: 'approved', isPremium: true }, { merge: true }).catch(console.error);
            } else if (normalized === 'rejected') {
              setDoc(userRef, { blueIdStatus: 'rejected', isPremium: false }, { merge: true }).catch(console.error);
            } else if (normalized === 'pending') {
              setDoc(userRef, { blueIdStatus: 'pending', isPremium: false }, { merge: true }).catch(console.error);
            }
          }, (err) => {
            if (err?.code !== 'permission-denied') {
              console.error('Blue request listener error:', err);
            }
          });
        } else {
          setUser(null);
          setSelectedChat(null);
          setChats([]);
          prevLastMsgMapRef.current = null;
          notifiedMsgIdsRef.current.clear();
          msgStreamReadyRef.current = false;
          setLoading(false);
        }
      });
    };

    init();

    return () => {
      if (unsubAuth) unsubAuth();
      if (unsubUser) unsubUser();
      if (unsubBlueRequest) unsubBlueRequest();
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

  const dispatchIncomingNotification = useCallback((chat, senderId, bodyText, uniqueTag) => {
    if (!user?._id || !chat?._id) return;
    if (!senderId || senderId === user._id || senderId === 'system') return;

    const isWindowInactive = typeof document !== 'undefined' && (document.hidden || !document.hasFocus());
    const isBackgroundChat = selectedChatIdRef.current !== chat._id;
    const isMuted = mutedChatsRef.current.includes(chat._id);
    const isArchived = archivedChatsRef.current.includes(chat._id);
    const isBlockedSender = !chat.isGroup && blockedUsersRef.current.includes(senderId);

    if (isMuted || isArchived || isBlockedSender || (!isBackgroundChat && !isWindowInactive)) {
      return;
    }

    const senderTitle = chat.isGroup
      ? chat.groupName
      : (chat.otherParticipant?.username || chat.otherParticipant?.phone || 'New Message');
    const avatar = chat.isGroup
      ? chat.groupAvatar
      : chat.otherParticipant?.avatar;

    if (isBackgroundChat) {
      const notifId = `${chat._id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setNotification(prev => [
        ...prev.slice(-2),
        {
          id: notifId,
          chatId: chat._id,
          title: senderTitle,
          text: bodyText,
          avatar,
          chat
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
        icon: avatar || '/icon-192.png',
        chatId: chat._id,
        tag: uniqueTag
      });
    }
  }, [user?._id]);

  // Direct message stream so rapid multi-message bursts from the same user each fire an alert
  useEffect(() => {
    if (!user?._id || !db) return;

    notifiedMsgIdsRef.current.clear();
    msgStreamReadyRef.current = false;
    msgStreamFailedRef.current = false;

    const q = query(collection(db, 'messages'), orderBy('createdAt', 'desc'), limit(30));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (!msgStreamReadyRef.current) {
        snapshot.docs.forEach((d) => notifiedMsgIdsRef.current.add(d.id));
        msgStreamReadyRef.current = true;
        return;
      }

      const added = snapshot
        .docChanges()
        .filter((change) => change.type === 'added' && !notifiedMsgIdsRef.current.has(change.doc.id))
        .sort((a, b) => {
          const sa = a.doc.data().createdAt?.seconds || 0;
          const sb = b.doc.data().createdAt?.seconds || 0;
          return sa - sb;
        });

      added.forEach((change) => {
        const msgId = change.doc.id;
        notifiedMsgIdsRef.current.add(msgId);
        if (notifiedMsgIdsRef.current.size > 300) {
          const first = notifiedMsgIdsRef.current.values().next().value;
          notifiedMsgIdsRef.current.delete(first);
        }

        const msg = change.doc.data();
        const chat = chatsRef.current.find((c) => c._id === msg.conversationId);
        if (!chat) return;

        const trimmedText = typeof msg.text === 'string' ? msg.text.trim() : '';
        const bodyText = msg.ghostSeconds
          ? '👻 Secret message'
          : trimmedText ||
            (msg.stickerUrl
              ? '🧩 Sent a sticker'
              : msg.imageUrl
                ? '📷 Photo'
                : msg.audioUrl
                  ? '🎤 Voice message'
                  : msg.game
                    ? '🎮 Mini-game challenge'
                    : msg.poll
                      ? '📊 Poll'
                      : msg.location
                        ? '📍 Location'
                        : 'New message');

        dispatchIncomingNotification(chat, msg.senderId, bodyText, `msg_${msgId}`);
      });
    }, (err) => {
      console.error('Incoming message stream error:', err);
      msgStreamFailedRef.current = true;
    });

    return () => unsubscribe();
  }, [user?._id, dispatchIncomingNotification]);

  // Fallback detector for brand-new conversations not yet in chatsRef when first message arrives
  useEffect(() => {
    if (!user?._id || chats.length === 0) return;

    const currentMap = {};
    chats.forEach((c) => {
      const lm = c.lastMessage;
      if (lm) {
        const tsSec = lm.createdAt?.seconds ?? '';
        const tsNano = lm.createdAt?.nanoseconds ?? '';
        const unread = c.unreadCounts?.[user._id] ?? 0;
        currentMap[c._id] = `${lm.senderId}:${lm.text}:${tsSec}.${tsNano}:${unread}`;
      }
    });

    if (prevLastMsgMapRef.current === null) {
      prevLastMsgMapRef.current = currentMap;
      return;
    }

    const prevMap = prevLastMsgMapRef.current;

    chats.forEach((c) => {
      const lm = c.lastMessage;
      if (!lm) return;
      const key = currentMap[c._id];
      const isNewChat = !(c._id in prevMap);
      const isNewMsg = prevMap[c._id] !== key;

      if (isNewMsg && (isNewChat || !msgStreamReadyRef.current || msgStreamFailedRef.current)) {
        const bodyText = lm.text || 'Sent an attachment';
        dispatchIncomingNotification(c, lm.senderId, bodyText);
      }
    });

    prevLastMsgMapRef.current = currentMap;
  }, [chats, user?._id, dispatchIncomingNotification]);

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
      notifiedMsgIdsRef.current.clear();
      msgStreamReadyRef.current = false;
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
