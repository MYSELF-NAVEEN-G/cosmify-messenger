import { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { auth, db, isFirebaseConfigured } from '../firebase';
import { onAuthStateChanged, signOut, getRedirectResult } from 'firebase/auth';
import { doc, onSnapshot, setDoc, deleteDoc, deleteField, serverTimestamp, collection, query, orderBy, limit } from 'firebase/firestore';
import {
  themes,
  playNotificationChime,
  normalizeCommunityTheme,
  applyThemeCssVariables
} from '../utils/themes';
import {
  WORLD_CHAT_CONVERSATION_ID,
  WORLD_CHAT_MAX_WARNINGS,
  ADMIN_MOD_ID,
  isModerator606,
  isSuperAdmin
} from '../utils/worldModeration';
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
  const [communityThemes, setCommunityThemes] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [adminOverridesMap, setAdminOverridesMap] = useState({});
  const [bannedWorldUserIds, setBannedWorldUserIds] = useState(() => new Set());
  const [bannedWorldUsers, setBannedWorldUsers] = useState([]);
  const [worldUnblockedMap, setWorldUnblockedMap] = useState({});
  const [mod606User, setMod606User] = useState(null);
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
        if (msg.conversationId === WORLD_CHAT_CONVERSATION_ID) return;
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

  // Subscribe to all Cosmify users, community themes, World Chat bans & 606/1234567890 admin overrides
  useEffect(() => {
    if (!user?._id || !db) {
      setCommunityThemes([]);
      setAllUsers([]);
      setAdminOverridesMap({});
      setBannedWorldUserIds(new Set());
      setBannedWorldUsers([]);
      setWorldUnblockedMap({});
      setMod606User(null);
      return;
    }

    const unsubCommunity = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const list = [];
        const allUserDocs = [];
        const unblockedMap = {};
        const mergedOverrides = {};
        let found606 = null;

        snap.forEach((docSnap) => {
          const data = docSnap.data();
          allUserDocs.push({ id: docSnap.id, data });

          if (isModerator606(data)) {
            if (!found606 || String(data.phone || '').trim() === ADMIN_MOD_ID) {
              found606 = { _id: docSnap.id, ...data };
            }
            const map = data.worldChatUnblockedIds;
            if (map && typeof map === 'object') {
              Object.entries(map).forEach(([uid, ts]) => {
                const num = Number(ts || 0);
                if (num > (unblockedMap[uid] || 0)) {
                  unblockedMap[uid] = num;
                }
              });
            }
            const overrides = data.adminOverrides;
            if (overrides && typeof overrides === 'object') {
              Object.entries(overrides).forEach(([uid, ov]) => {
                if (!ov || typeof ov !== 'object') return;
                const ts = Number(ov.updatedAtMs || 0);
                if (!mergedOverrides[uid] || ts >= Number(mergedOverrides[uid].updatedAtMs || 0)) {
                  mergedOverrides[uid] = ov;
                }
              });
            }
          }

          if (!data?.publishedTheme) return;
          const normalized = normalizeCommunityTheme(
            docSnap.id,
            data.username || data.publishedTheme.creatorName,
            data.publishedTheme
          );
          if (normalized) list.push(normalized);
        });

        const bannedSet = new Set();
        const bannedList = [];
        const effectiveUsers = [];

        allUserDocs.forEach(({ id, data }) => {
          const ov = mergedOverrides[id];
          const useOverride = ov && Number(ov.updatedAtMs || 0) >= Number(data?.adminOverrideAppliedAtMs || 0);
          const merged = useOverride ? { ...data, ...ov } : { ...data };

          // Clear expired temporary ban automatically in derived directory view
          if (
            merged.accountBan?.type === 'temporary' &&
            Number(merged.accountBan.expiresAtMs || 0) <= Date.now()
          ) {
            merged.accountBan = null;
            merged.isBanned = false;
          }

          effectiveUsers.push({ _id: id, ...merged });

          const banned = Boolean(merged?.worldChatBanned);
          const bannedAtMs = Number(merged?.worldChatBannedAtMs || 0);
          const unblockedAtMs = Number(unblockedMap[id] || 0);
          const overrideClearedWorld = useOverride && ov.worldChatBanned === false;
          const isStillBanned = banned && !(unblockedAtMs > bannedAtMs) && !overrideClearedWorld;
          if (isStillBanned) {
            bannedSet.add(id);
            bannedList.push({
              _id: id,
              username: merged.username || 'Cosmify User',
              avatar: merged.avatar || '',
              warnings: Number(merged.worldChatWarnings || 0),
              banReason: merged.worldChatBanReason || 'Policy violation',
              warningLog: Array.isArray(merged.worldChatWarningLog) ? merged.worldChatWarningLog : [],
              bannedAtMs
            });
          }
        });

        list.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
        bannedList.sort((a, b) => (b.bannedAtMs || 0) - (a.bannedAtMs || 0));
        effectiveUsers.sort((a, b) => (a.username || '').localeCompare(b.username || ''));

        setCommunityThemes(list);
        setAllUsers(effectiveUsers);
        setAdminOverridesMap(mergedOverrides);
        setBannedWorldUserIds(bannedSet);
        setBannedWorldUsers(bannedList);
        setWorldUnblockedMap(unblockedMap);
        setMod606User(found606);
      },
      (err) => {
        console.warn('Users directory listener error:', err?.message || err);
      }
    );

    return () => unsubCommunity();
  }, [user?._id]);

  const allUsersMap = useMemo(
    () => new Map(allUsers.map((u) => [u._id, u])),
    [allUsers]
  );

  // Self-sync user profile if ID 606 approved World Chat unblock or 606/1234567890 applied an admin override
  useEffect(() => {
    if (!user?._id || !db) return;

    const patch = {};
    const approvedAt = Number(worldUnblockedMap[user._id] || 0);
    const bannedAt = Number(user?.worldChatBannedAtMs || 0);
    if (user?.worldChatBanned && approvedAt > bannedAt) {
      patch.worldChatBanned = false;
      patch.worldChatWarnings = 0;
      patch.worldChatBanReason = '';
      patch.worldChatWarningLog = [];
      patch.worldChatUnblockedAtMs = approvedAt;
    }

    const ov = adminOverridesMap[user._id];
    const ovTs = Number(ov?.updatedAtMs || 0);
    const appliedTs = Number(user?.adminOverrideAppliedAtMs || 0);
    if (ov && ovTs > appliedTs) {
      if ('verificationBadge' in ov) patch.verificationBadge = ov.verificationBadge;
      if ('requestedVerificationBadge' in ov) patch.requestedVerificationBadge = ov.requestedVerificationBadge;
      if ('blueIdStatus' in ov) patch.blueIdStatus = ov.blueIdStatus;
      if ('isPremium' in ov) patch.isPremium = ov.isPremium;
      if ('accountBan' in ov) patch.accountBan = ov.accountBan;
      if ('isBanned' in ov) patch.isBanned = ov.isBanned;
      if ('groupChatBanned' in ov) patch.groupChatBanned = ov.groupChatBanned;
      if ('worldChatBanned' in ov) patch.worldChatBanned = ov.worldChatBanned;
      if ('worldChatWarnings' in ov) patch.worldChatWarnings = ov.worldChatWarnings;
      patch.adminOverrideAppliedAtMs = ovTs;
    }

    if (
      user?.accountBan?.type === 'temporary' &&
      Number(user.accountBan.expiresAtMs || 0) <= Date.now()
    ) {
      patch.accountBan = null;
      patch.isBanned = false;
    }

    if (Object.keys(patch).length > 0) {
      setUser((prev) => (prev ? { ...prev, ...patch } : prev));
      setDoc(doc(db, 'users', user._id), patch, { merge: true }).catch(() => {});
    }
  }, [
    user?._id,
    user?.worldChatBanned,
    user?.worldChatBannedAtMs,
    user?.adminOverrideAppliedAtMs,
    user?.accountBan,
    worldUnblockedMap,
    adminOverridesMap
  ]);

  const allThemes = useMemo(
    () => [...communityThemes, ...themes],
    [communityThemes]
  );

  const myCommunityTheme = useMemo(
    () => communityThemes.find((t) => t.creatorId === user?._id) || null,
    [communityThemes, user?._id]
  );

  // Theme application: Apply theme class & dynamic CSS variables for community themes
  useEffect(() => {
    const activeThemeId = selectedChat?.theme || user?.defaultTheme || 'default';
    const themeClass = `theme-${activeThemeId}`;

    const currentClasses = Array.from(document.body.classList);
    currentClasses.forEach(c => {
      if (c.startsWith('theme-')) document.body.classList.remove(c);
    });

    document.body.classList.add(themeClass);
    const activeCommunity = communityThemes.find((t) => t.id === activeThemeId);
    applyThemeCssVariables(activeCommunity || null);
  }, [selectedChat?.theme, user?.defaultTheme, user?._id, communityThemes]);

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

  const publishCommunityTheme = useCallback(async (draft, { applyImmediately = true } = {}) => {
    if (!user?._id || !db) {
      throw new Error('Please sign in to publish a theme.');
    }
    const cleanName = String(draft?.name || '').trim().slice(0, 30);
    if (!cleanName) {
      throw new Error('Theme name is required.');
    }

    const payload = {
      name: cleanName,
      tagline: String(draft?.tagline || '').trim().slice(0, 50) || `Custom Palette · by ${user.username || 'Creator'}`,
      creatorName: user.username || 'Cosmify Creator',
      type: draft?.type === 'light' ? 'light' : 'dark',
      bg: draft?.bg || '#070a14',
      surface: draft?.surface || '#0f1629',
      primary: draft?.primary || '#00e5ff',
      secondary: draft?.secondary || '#a855f7',
      msgOwn: draft?.msgOwn || '#1d4ed8',
      msgOther: draft?.msgOther || '#161f3b',
      text: draft?.text || (draft?.type === 'light' ? '#0f172a' : '#f8fafc'),
      bgImage: draft?.bgImage || '',
      updatedAtMs: Date.now()
    };

    const communityId = `community_${user._id}`;
    const userPatch = {
      publishedTheme: payload,
      ...(applyImmediately
        ? { defaultTheme: communityId, chatWallpaper: payload.bgImage ? 'auto' : 'none' }
        : {})
    };

    await setDoc(doc(db, 'users', user._id), userPatch, { merge: true });
    setUser((prev) => (prev ? { ...prev, ...userPatch } : prev));

    try {
      await setDoc(doc(db, 'communityThemes', user._id), { ...payload, creatorId: user._id }, { merge: true });
    } catch {
      // Optional mirror collection when Firestore rules have not been re-deployed
    }

    return normalizeCommunityTheme(user._id, payload.creatorName, payload);
  }, [user?._id, user?.username]);

  const deleteCommunityTheme = useCallback(async () => {
    if (!user?._id || !db) return;
    const communityId = `community_${user._id}`;
    const resetActive = user?.defaultTheme === communityId;

    await setDoc(
      doc(db, 'users', user._id),
      {
        publishedTheme: deleteField(),
        ...(resetActive ? { defaultTheme: 'taylor-swift', chatWallpaper: 'auto' } : {})
      },
      { merge: true }
    );
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev };
      delete next.publishedTheme;
      if (resetActive) {
        next.defaultTheme = 'taylor-swift';
        next.chatWallpaper = 'auto';
      }
      return next;
    });

    try {
      await deleteDoc(doc(db, 'communityThemes', user._id));
    } catch {
      // Optional mirror collection cleanup
    }
  }, [user?._id, user?.defaultTheme]);

  const acceptWorldChatRules = useCallback(async () => {
    if (!user?._id || !db) return;
    setUser((prev) => (prev ? { ...prev, worldChatRulesAccepted: true } : prev));
    try {
      await setDoc(doc(db, 'users', user._id), { worldChatRulesAccepted: true }, { merge: true });
    } catch (err) {
      console.error('Accept World Chat rules failed:', err);
    }
  }, [user?._id]);

  const issueWorldChatViolation = useCallback(async (reason = 'Policy violation', category = 'bad_word', contentPreview = '') => {
    if (!user?._id || !db) return { warnings: 0, banned: false };
    const prevWarnings = Number(user?.worldChatWarnings || 0);
    const nextWarnings = prevWarnings + 1;
    const shouldBan = nextWarnings > WORLD_CHAT_MAX_WARNINGS;
    const nowMs = Date.now();

    const prevLog = Array.isArray(user?.worldChatWarningLog) ? user.worldChatWarningLog.slice(-4) : [];
    const nextLog = [
      ...prevLog,
      {
        reason: String(reason).slice(0, 120),
        category,
        preview: String(contentPreview || '').slice(0, 80),
        atMs: nowMs
      }
    ];

    const patch = {
      worldChatWarnings: nextWarnings,
      worldChatWarningLog: nextLog,
      ...(shouldBan
        ? {
            worldChatBanned: true,
            worldChatBanReason: String(reason).slice(0, 120),
            worldChatBannedAtMs: nowMs,
            worldChatBannedAt: serverTimestamp()
          }
        : {})
    };

    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
    try {
      await setDoc(doc(db, 'users', user._id), patch, { merge: true });
    } catch (err) {
      console.error('Failed to record World Chat violation:', err);
    }

    return { warnings: nextWarnings, banned: shouldBan };
  }, [user?._id, user?.worldChatWarnings, user?.worldChatWarningLog]);

  const unblockWorldChatUser = useCallback(async (targetUserId) => {
    if (!user?._id || !db) return;
    if (!isModerator606(user)) {
      throw new Error('Only Cosmify ID 606 has permission to unblock users.');
    }
    if (!targetUserId) return;

    const nowMs = Date.now();
    const nextUnblockedMap = {
      ...(user?.worldChatUnblockedIds || {}),
      [targetUserId]: nowMs
    };

    await setDoc(
      doc(db, 'users', user._id),
      { worldChatUnblockedIds: nextUnblockedMap },
      { merge: true }
    );
    setUser((prev) => (prev ? { ...prev, worldChatUnblockedIds: nextUnblockedMap } : prev));

    try {
      await setDoc(
        doc(db, 'users', targetUserId),
        {
          worldChatBanned: false,
          worldChatWarnings: 0,
          worldChatBanReason: '',
          worldChatWarningLog: [],
          worldChatUnblockedAtMs: nowMs
        },
        { merge: true }
      );
    } catch {
      // Target profile will self-clear via worldChatUnblockedIds on next sync
    }
  }, [user]);

  const adminApplyUserAction = useCallback(async (targetUserId, action = {}) => {
    if (!user?._id || !db) return;
    if (!isSuperAdmin(user)) {
      throw new Error('Only Cosmify Admin IDs (606 or 1234567890) can perform admin actions.');
    }
    if (!targetUserId) return;

    const nowMs = Date.now();
    const existingOv = user?.adminOverrides?.[targetUserId] || adminOverridesMap[targetUserId] || {};
    const fields = { ...existingOv, updatedAtMs: nowMs };

    if (action.rejectVerificationRequest) {
      fields.verificationBadge = 'none';
      fields.blueIdStatus = 'rejected';
      fields.isPremium = false;
      fields.requestedVerificationBadge = '';
    } else if ('verificationBadge' in action) {
      const badge = ['blue', 'red', 'green'].includes(action.verificationBadge)
        ? action.verificationBadge
        : 'none';
      fields.verificationBadge = badge;
      fields.blueIdStatus = badge === 'none' ? 'none' : 'approved';
      fields.isPremium = badge !== 'none';
      if (badge !== 'none') {
        fields.requestedVerificationBadge = '';
      }
    }

    if ('accountBan' in action) {
      fields.accountBan = action.accountBan;
      fields.isBanned = Boolean(action.accountBan);
      if (action.accountBan?.type === 'permanent') {
        fields.worldChatBanned = true;
        fields.worldChatBanReason = action.accountBan.reason || 'Banned by Cosmify Admin';
      } else if (!action.accountBan) {
        fields.worldChatBanned = false;
        fields.worldChatWarnings = 0;
      }
    }

    if ('groupChatBanned' in action) {
      fields.groupChatBanned = Boolean(action.groupChatBanned);
    }

    if ('worldChatBanned' in action) {
      fields.worldChatBanned = Boolean(action.worldChatBanned);
      if (!action.worldChatBanned) {
        fields.worldChatWarnings = 0;
        fields.worldChatBanReason = '';
      } else {
        fields.worldChatBanReason = action.worldChatBanReason || 'Blocked by Cosmify Admin';
        fields.worldChatBannedAtMs = nowMs;
      }
    }

    const nextAdminOverrides = {
      ...(user?.adminOverrides || {}),
      [targetUserId]: fields
    };

    const adminDocPatch = { adminOverrides: nextAdminOverrides };
    if ('worldChatBanned' in action && !action.worldChatBanned) {
      adminDocPatch.worldChatUnblockedIds = {
        ...(user?.worldChatUnblockedIds || {}),
        [targetUserId]: nowMs
      };
    }

    await setDoc(doc(db, 'users', user._id), adminDocPatch, { merge: true });
    setUser((prev) => (prev ? { ...prev, ...adminDocPatch } : prev));

    try {
      await setDoc(
        doc(db, 'users', targetUserId),
        { ...fields, adminOverrideAppliedAtMs: nowMs },
        { merge: true }
      );
    } catch {
      // Target user profile will auto-sync via adminOverridesMap on next snapshot
    }
  }, [user, adminOverridesMap]);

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
        communityThemes,
        allThemes,
        allUsers,
        allUsersMap,
        myCommunityTheme,
        publishCommunityTheme,
        deleteCommunityTheme,
        bannedWorldUserIds,
        bannedWorldUsers,
        mod606User,
        acceptWorldChatRules,
        issueWorldChatViolation,
        unblockWorldChatUser,
        adminApplyUserAction,
        logout
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};
