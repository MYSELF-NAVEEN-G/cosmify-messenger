import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { auth, db, isFirebaseConfigured } from '../firebase';
import { onAuthStateChanged, signOut, getRedirectResult } from 'firebase/auth';
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';

const ChatContext = createContext();

// eslint-disable-next-line react-refresh/only-export-components
export const useChat = () => useContext(ChatContext);

const playNotificationChime = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(980, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
  } catch {
    // Audio playback may be blocked prior to user interaction
  }
};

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

  useEffect(() => {
    selectedChatIdRef.current = selectedChat?._id || null;
  }, [selectedChat?._id]);

  useEffect(() => {
    notificationSoundRef.current = user?.notificationSound !== false;
  }, [user?.notificationSound]);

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
    chats.forEach((c) => {
      const lm = c.lastMessage;
      if (!lm) return;
      const key = currentMap[c._id];
      const isNew = prevMap[c._id] !== key;
      const isFromOther = lm.senderId && lm.senderId !== user._id && lm.senderId !== 'system';
      const isBackgroundChat = selectedChatIdRef.current !== c._id;

      if (isNew && isFromOther && isBackgroundChat) {
        const senderTitle = c.isGroup
          ? c.groupName
          : (c.otherParticipant?.username || c.otherParticipant?.phone || 'New Message');
        const avatar = c.isGroup
          ? c.groupAvatar
          : c.otherParticipant?.avatar;

        const notifId = `${c._id}_${Date.now()}`;
        setNotification(prev => [
          ...prev.slice(-2),
          {
            id: notifId,
            chatId: c._id,
            title: senderTitle,
            text: lm.text || 'Sent an attachment',
            avatar,
            chat: c
          }
        ]);

        if (notificationSoundRef.current) {
          playNotificationChime();
        }

        setTimeout(() => {
          setNotification(prev => prev.filter(n => n.id !== notifId));
        }, 4500);
      }
    });

    prevLastMsgMapRef.current = currentMap;
  }, [chats, user?._id]);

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
