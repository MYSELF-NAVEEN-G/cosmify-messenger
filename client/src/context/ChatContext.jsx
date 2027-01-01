import { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { auth, db, isFirebaseConfigured } from '../firebase';
import { onAuthStateChanged, signOut, getRedirectResult } from 'firebase/auth';
import { doc, onSnapshot, setDoc, addDoc, getDocs, deleteDoc, deleteField, serverTimestamp, collection, query, orderBy, limit, where } from 'firebase/firestore';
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
  getAccountBanState,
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
  const [isAppUnlocked, setIsAppUnlocked] = useState(false);
  const [unlockedChatIds, setUnlockedChatIds] = useState(() => new Set());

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
  const lockedChatsRef = useRef([]);
  const welcomedUidRef = useRef('');
  const notifiedBanKeyRef = useRef('');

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
    lockedChatsRef.current = Array.isArray(user?.lockedChats) ? user.lockedChats : [];
  }, [user?.notificationSound, user?.notificationSoundStyle, user?.desktopNotifications, user?.mutedChats, user?.archivedChats, user?.blockedUsers, user?.lockedChats]);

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
    const isLockedChat = lockedChatsRef.current.includes(chat._id);
    const visibleBody = isLockedChat ? '🔒 Locked message' : bodyText;

    if (isBackgroundChat) {
      const notifId = `${chat._id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setNotification(prev => [
        ...prev.slice(-2),
        {
          id: notifId,
          chatId: chat._id,
          title: senderTitle,
          text: visibleBody,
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
        body: visibleBody,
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
        const likeCountsMap = new Map();
        const unblockedMap = {};
        const mergedOverrides = {};
        let found606 = null;

        snap.forEach((docSnap) => {
          const data = docSnap.data();
          allUserDocs.push({ id: docSnap.id, data });

          if (Array.isArray(data?.likedCommunityThemes)) {
            data.likedCommunityThemes.forEach((tid) => {
              if (typeof tid === 'string' && tid) {
                likeCountsMap.set(tid, (likeCountsMap.get(tid) || 0) + 1);
              }
            });
          }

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
          const merged = { ...data };
          if (ov) {
            if ('accountBan' in ov) merged.accountBan = ov.accountBan;
            if ('isBanned' in ov) merged.isBanned = ov.isBanned;
            if ('groupChatBanned' in ov) merged.groupChatBanned = ov.groupChatBanned;
            if ('worldChatBanned' in ov) merged.worldChatBanned = ov.worldChatBanned;
            if ('worldChatBanReason' in ov) merged.worldChatBanReason = ov.worldChatBanReason;
            if ('worldChatBannedAtMs' in ov) merged.worldChatBannedAtMs = ov.worldChatBannedAtMs;
            if ('worldChatWarnings' in ov) merged.worldChatWarnings = ov.worldChatWarnings;
            if ('adminBanNoticeSentAtMs' in ov) merged.adminBanNoticeSentAtMs = ov.adminBanNoticeSentAtMs;
            if (Number(ov.updatedAtMs || 0) >= Number(data?.adminOverrideAppliedAtMs || 0)) {
              if ('verificationBadge' in ov) merged.verificationBadge = ov.verificationBadge;
              if ('requestedVerificationBadge' in ov) merged.requestedVerificationBadge = ov.requestedVerificationBadge;
              if ('blueIdStatus' in ov) merged.blueIdStatus = ov.blueIdStatus;
              if ('isPremium' in ov) merged.isPremium = ov.isPremium;
            }
          }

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
          const overrideClearedWorld = Boolean(ov && ov.worldChatBanned === false);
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

        const enrichedThemes = list
          .map((theme) => ({
            ...theme,
            likeCount: likeCountsMap.get(theme.id) || 0
          }))
          .sort((a, b) => (b.likeCount - a.likeCount) || ((b.updatedAtMs || 0) - (a.updatedAtMs || 0)));
        bannedList.sort((a, b) => (b.bannedAtMs || 0) - (a.bannedAtMs || 0));
        effectiveUsers.sort((a, b) => (a.username || '').localeCompare(b.username || ''));

        setCommunityThemes(enrichedThemes);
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

  const effectiveUser = useMemo(() => {
    if (!user) return user;
    const fromDir = user._id ? allUsersMap.get(user._id) : null;
    const ov = user._id ? adminOverridesMap[user._id] : null;
    const base = fromDir ? { ...user, ...fromDir } : { ...user };
    if (ov) {
      if ('accountBan' in ov) base.accountBan = ov.accountBan;
      if ('isBanned' in ov) base.isBanned = ov.isBanned;
      if ('groupChatBanned' in ov) base.groupChatBanned = ov.groupChatBanned;
      if ('worldChatBanned' in ov) base.worldChatBanned = ov.worldChatBanned;
      if ('worldChatBanReason' in ov) base.worldChatBanReason = ov.worldChatBanReason;
      if ('worldChatBannedAtMs' in ov) base.worldChatBannedAtMs = ov.worldChatBannedAtMs;
      if ('worldChatWarnings' in ov) base.worldChatWarnings = ov.worldChatWarnings;
      if ('adminBanNoticeSentAtMs' in ov) base.adminBanNoticeSentAtMs = ov.adminBanNoticeSentAtMs;
      if (Number(ov.updatedAtMs || 0) >= Number(base.adminOverrideAppliedAtMs || 0)) {
        if ('verificationBadge' in ov) base.verificationBadge = ov.verificationBadge;
        if ('requestedVerificationBadge' in ov) base.requestedVerificationBadge = ov.requestedVerificationBadge;
        if ('blueIdStatus' in ov) base.blueIdStatus = ov.blueIdStatus;
        if ('isPremium' in ov) base.isPremium = ov.isPremium;
      }
    }
    if (base.accountBan?.type === 'temporary' && Number(base.accountBan.expiresAtMs || 0) <= Date.now()) {
      base.accountBan = null;
      base.isBanned = false;
    }
    return base;
  }, [user, allUsersMap, adminOverridesMap]);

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
      if ('adminBanNoticeSentAtMs' in ov) patch.adminBanNoticeSentAtMs = ov.adminBanNoticeSentAtMs;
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
    if (settings && (settings.pinLockHash || settings.appLockEnabled === true)) {
      setIsAppUnlocked(true);
    }
    setUser(prev => ({ ...prev, ...settings }));
    try {
      await setDoc(doc(db, 'users', user._id), settings, { merge: true });
    } catch (err) {
      console.error("Update settings failure:", err);
    }
  }, [user?._id]);

  const unlockAppSession = useCallback(() => {
    setIsAppUnlocked(true);
  }, []);

  const lockAppNow = useCallback(() => {
    setIsAppUnlocked(false);
    setUnlockedChatIds(new Set());
    setSelectedChat(null);
  }, []);

  const unlockChatSession = useCallback((chatId) => {
    if (!chatId) return;
    setUnlockedChatIds((prev) => {
      const next = new Set(prev);
      next.add(chatId);
      return next;
    });
  }, []);

  const toggleChatLock = useCallback(async (chatId) => {
    if (!user?._id || !db || !chatId) return false;
    const prevLocked = Array.isArray(user?.lockedChats) ? user.lockedChats : [];
    const isCurrentlyLocked = prevLocked.includes(chatId);
    const nextLocked = isCurrentlyLocked
      ? prevLocked.filter((id) => id !== chatId)
      : [...prevLocked, chatId];
    await updateSettings({ lockedChats: nextLocked });
    if (!isCurrentlyLocked) {
      setUnlockedChatIds((prev) => {
        if (!prev.has(chatId)) return prev;
        const next = new Set(prev);
        next.delete(chatId);
        return next;
      });
      if (selectedChatIdRef.current === chatId) {
        setSelectedChat(null);
      }
    }
    return !isCurrentlyLocked;
  }, [user?._id, user?.lockedChats, updateSettings]);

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

  const toggleLikeCommunityTheme = useCallback(async (themeId) => {
    if (!user?._id || !db || !themeId) return;
    const prevLiked = Array.isArray(user?.likedCommunityThemes) ? user.likedCommunityThemes : [];
    const exists = prevLiked.includes(themeId);
    const nextLiked = exists ? prevLiked.filter((id) => id !== themeId) : [...prevLiked, themeId];
    setUser((prev) => (prev ? { ...prev, likedCommunityThemes: nextLiked } : prev));
    try {
      await setDoc(doc(db, 'users', user._id), { likedCommunityThemes: nextLiked }, { merge: true });
    } catch (err) {
      console.error('Failed to update theme like:', err);
    }
  }, [user?._id, user?.likedCommunityThemes]);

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

    // If ID 606 issued an account ban, immediately send an official DM notice to the banned user
    if ('accountBan' in action && action.accountBan && String(user.phone || '').trim() === ADMIN_MOD_ID && targetUserId !== user._id) {
      try {
        const q = query(collection(db, 'conversations'), where('participantIds', 'array-contains', user._id));
        const snap = await getDocs(q);
        let convId = '';
        let prevUnread = 0;
        snap.forEach((d) => {
          const data = d.data();
          if (!data.isGroup && data.participantIds?.includes(targetUserId)) {
            convId = d.id;
            prevUnread = data.unreadCounts?.[targetUserId] || 0;
          }
        });

        const banText = `🚫 Account ${action.accountBan.type === 'temporary' ? 'Temporarily Banned' : 'Permanently Banned'}: ${action.accountBan.reason || 'Policy violation'}.\n\nRight now you can ONLY chat with ID 606. Reply here explaining the reason for your ban and what you did to request an unban.`;

        if (!convId) {
          const created = await addDoc(collection(db, 'conversations'), {
            isGroup: false,
            participantIds: [user._id, targetUserId],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            unreadCounts: { [user._id]: 0, [targetUserId]: 1 },
            lastMessage: { text: banText, senderId: user._id, status: 'sent', createdAt: serverTimestamp() }
          });
          convId = created.id;
        } else {
          await setDoc(
            doc(db, 'conversations', convId),
            {
              updatedAt: serverTimestamp(),
              unreadCounts: { [targetUserId]: prevUnread + 1 },
              lastMessage: { text: banText, senderId: user._id, status: 'sent', createdAt: serverTimestamp() }
            },
            { merge: true }
          );
        }

        await addDoc(collection(db, 'messages'), {
          conversationId: convId,
          senderId: user._id,
          text: banText,
          type: 'text',
          status: 'sent',
          isSystem606Notice: true,
          readBy: [user._id],
          createdAt: serverTimestamp()
        });

        const updatedWithNotice = {
          ...nextAdminOverrides,
          [targetUserId]: { ...fields, adminBanNoticeSentAtMs: action.accountBan.atMs || nowMs }
        };
        await setDoc(doc(db, 'users', user._id), { adminOverrides: updatedWithNotice }, { merge: true });
      } catch (err) {
        console.warn('Could not send 606 ban notice DM:', err);
      }
    }
  }, [user, adminOverridesMap]);

  const ensureConversationWith606 = useCallback(async () => {
    if (!user?._id || !db) return null;
    let target606 = mod606User;
    if (!target606?._id) {
      const snap606 = await getDocs(query(collection(db, 'users'), where('phone', '==', ADMIN_MOD_ID)));
      if (!snap606.empty) {
        const d = snap606.docs[0];
        target606 = { _id: d.id, ...d.data() };
      }
    }
    if (!target606?._id || target606._id === user._id) return null;

    const existing = chatsRef.current.find((c) => !c.isGroup && c.participantIds?.includes(target606._id));
    if (existing) return { chat: existing, modUser: target606 };

    const snap = await getDocs(query(collection(db, 'conversations'), where('participantIds', 'array-contains', user._id)));
    let foundChat = null;
    snap.forEach((d) => {
      const data = d.data();
      if (!data.isGroup && data.participantIds?.includes(target606._id)) {
        foundChat = { _id: d.id, ...data, otherParticipant: target606 };
      }
    });
    if (foundChat) return { chat: foundChat, modUser: target606 };

    const newChat = {
      isGroup: false,
      participantIds: [user._id, target606._id],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      unreadCounts: { [user._id]: 0, [target606._id]: 0 },
      lastMessage: {
        text: 'Cosmify Support (ID 606)',
        senderId: target606._id,
        createdAt: serverTimestamp()
      }
    };
    const docRef = await addDoc(collection(db, 'conversations'), newChat);
    return { chat: { _id: docRef.id, ...newChat, otherParticipant: target606 }, modUser: target606 };
  }, [user?._id, mod606User]);

  const openChatWith606 = useCallback(async () => {
    const res = await ensureConversationWith606();
    if (res?.chat) {
      setSelectedChat(res.chat);
      return res.chat;
    }
    return null;
  }, [ensureConversationWith606]);

  // Auto-message new users from ID 606 with brief features, rules & support note
  useEffect(() => {
    if (
      !user?._id ||
      !db ||
      !user.profileComplete ||
      user.welcome606Sent ||
      isSuperAdmin(user) ||
      !mod606User?._id ||
      user._id === mod606User._id
    ) {
      return;
    }
    if (welcomedUidRef.current === user._id) return;
    welcomedUidRef.current = user._id;

    (async () => {
      try {
        await setDoc(doc(db, 'users', user._id), { welcome606Sent: true }, { merge: true });
        setUser((prev) => (prev ? { ...prev, welcome606Sent: true } : prev));

        const res = await ensureConversationWith606();
        if (!res?.chat?._id) return;

        const welcomeText =
          `👋 Welcome to Cosmify! You are connected with Official Admin & Support (ID 606).\n\n` +
          `✨ Key Features:\n` +
          `• Private & Group Chats, Audio/Video Calls, Stickers, Doodles & 9 Arcade Games\n` +
          `• World Chat (Global public room shielded by all-language AI Moderation)\n` +
          `• Theme Studio (Apply celeb/hero themes or publish 1 custom theme for all users)\n` +
          `• Verification Badges (Blue, Red & Green) & Full Privacy Controls\n\n` +
          `🛡️ Rules to Follow:\n` +
          `• No bad words, harassment, or unsafe photos in World Chat (ban after 2 warnings)\n` +
          `• Never share mobile numbers or spam links in World Chat\n` +
          `• Only ID 606 reviews unblock appeals, bans & badge requests\n\n` +
          `💬 Need help, have any query, or want an update/modification? Message ID 606 right here anytime!`;

        await addDoc(collection(db, 'messages'), {
          conversationId: res.chat._id,
          senderId: user._id,
          displayAs606: true,
          senderName: res.modUser?.username || 'Cosmify Support (606)',
          senderAvatar: res.modUser?.avatar || '',
          text: welcomeText,
          type: 'text',
          status: 'sent',
          isSystem606Notice: true,
          readBy: [user._id],
          createdAt: serverTimestamp()
        });

        await setDoc(
          doc(db, 'conversations', res.chat._id),
          {
            updatedAt: serverTimestamp(),
            unreadCounts: { [user._id]: 1 },
            lastMessage: {
              text: '👋 Welcome to Cosmify! Features & Rules from ID 606',
              senderId: res.modUser._id,
              status: 'sent',
              createdAt: serverTimestamp()
            }
          },
          { merge: true }
        );
      } catch (err) {
        console.warn('Auto welcome 606 DM skipped:', err);
      }
    })();
  }, [user, mod606User?._id, ensureConversationWith606]);

  // Auto-message account-banned user from ID 606 & switch/open 606 appeal chat automatically
  useEffect(() => {
    if (!effectiveUser?._id || !db || isSuperAdmin(effectiveUser) || !mod606User?._id || effectiveUser._id === mod606User._id) return;
    const banState = getAccountBanState(effectiveUser);
    if (!banState.banned) return;

    const banAtMs = Number(effectiveUser?.accountBan?.atMs || 1);
    const alreadySentByAdmin = Number(effectiveUser?.adminBanNoticeSentAtMs || 0) >= banAtMs;
    const alreadyNotified = Number(effectiveUser?.notifiedBanAtMs || 0) >= banAtMs;
    const guardKey = `${effectiveUser._id}:${banAtMs}`;

    (async () => {
      try {
        const res = await ensureConversationWith606();
        if (!res?.chat?._id) return;

        if (!alreadySentByAdmin && !alreadyNotified && notifiedBanKeyRef.current !== guardKey) {
          notifiedBanKeyRef.current = guardKey;
          await setDoc(doc(db, 'users', effectiveUser._id), { notifiedBanAtMs: banAtMs }, { merge: true }).catch(() => {});
          setUser((prev) => (prev ? { ...prev, notifiedBanAtMs: banAtMs } : prev));

          const banMsg = `🚫 Your account is ${banState.type === 'temporary' ? 'temporarily banned' : 'permanently banned'}${banState.reason ? ` (${banState.reason})` : ''}.\n\nYou can ONLY chat with ID 606 right now. Tell 606 the reason for your ban and what you did to request unban permission.`;
          await addDoc(collection(db, 'messages'), {
            conversationId: res.chat._id,
            senderId: effectiveUser._id,
            displayAs606: true,
            senderName: res.modUser?.username || 'Cosmify Support (606)',
            senderAvatar: res.modUser?.avatar || '',
            text: banMsg,
            type: 'text',
            status: 'sent',
            isSystem606Notice: true,
            readBy: [effectiveUser._id],
            createdAt: serverTimestamp()
          });

          await setDoc(
            doc(db, 'conversations', res.chat._id),
            {
              updatedAt: serverTimestamp(),
              unreadCounts: { [effectiveUser._id]: 1 },
              lastMessage: {
                text: '🚫 Account Banned · Only chat with ID 606',
                senderId: res.modUser._id,
                status: 'sent',
                createdAt: serverTimestamp()
              }
            },
            { merge: true }
          );
        }

        if (!selectedChatIdRef.current || selectedChatIdRef.current !== res.chat._id) {
          setSelectedChat(res.chat);
        }
      } catch (err) {
        console.warn('Auto ban 606 DM skipped:', err);
      }
    })();
  }, [effectiveUser, mod606User?._id, ensureConversationWith606]);

  const is606AiEnabled = useMemo(() => {
    const modEntry = allUsers.find((u) => String(u.phone || '').trim() === ADMIN_MOD_ID);
    if (typeof modEntry?.ai606Enabled === 'boolean') return modEntry.ai606Enabled;
    if (typeof mod606User?.ai606Enabled === 'boolean') return mod606User.ai606Enabled;
    return true;
  }, [allUsers, mod606User]);

  const toggle606AI = useCallback(async () => {
    if (!user?._id || !db || !isSuperAdmin(user)) return;
    const next = !is606AiEnabled;
    setUser((prev) => (prev ? { ...prev, ai606Enabled: next } : prev));
    try {
      await setDoc(doc(db, 'users', user._id), { ai606Enabled: next }, { merge: true });
      if (mod606User?._id && mod606User._id !== user._id) {
        await setDoc(doc(db, 'users', mod606User._id), { ai606Enabled: next }, { merge: true }).catch(() => {});
      }
    } catch (err) {
      console.error('Toggle 606 AI failed:', err);
    }
  }, [user, is606AiEnabled, mod606User?._id]);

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
      setIsAppUnlocked(false);
      setUnlockedChatIds(new Set());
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
        user: effectiveUser,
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
        toggleLikeCommunityTheme,
        bannedWorldUserIds,
        bannedWorldUsers,
        mod606User,
        is606AiEnabled,
        toggle606AI,
        acceptWorldChatRules,
        issueWorldChatViolation,
        unblockWorldChatUser,
        adminApplyUserAction,
        openChatWith606,
        isAppUnlocked,
        unlockAppSession,
        lockAppNow,
        unlockedChatIds,
        unlockChatSession,
        toggleChatLock,
        logout
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};
