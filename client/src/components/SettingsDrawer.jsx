import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Camera,
  Check,
  Pencil,
  RotateCcw,
  LogOut,
  Search,
  Key,
  Lock,
  Users,
  MessageSquare,
  ChevronRight,
  ShieldCheck,
  UserX,
  Palette,
  Image as ImageIcon,
  Palette as PaletteIcon,
  CornerDownRight,
  Download,
  Zap,
  Activity,
  CheckCircle2,
  Clock,
  XCircle,
  Copy,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { useChat } from '../context/ChatContext';
import { db } from '../firebase';
import { doc, updateDoc, setDoc, deleteDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { uploadImageWithFallback } from '../utils/mediaUpload';
import ThemeSelector from './ThemeSelector';
import WallpaperPicker from './WallpaperPicker';
import VerificationBadge from './VerificationBadge';
import PinLockModal from './PinLockModal';
import { themes, wallpapers, nameColors, soundStyles, playNotificationChime, getThemeSettingsPatch } from '../utils/themes';
import { isNumberUnique } from '../utils/NumberGenerator';
import { toggleUserBlock, getBlueIdStatus, getVerificationMeta, hasBlueId, VERIFICATION_BADGES } from '../utils/chatActions';
import {
  getNotificationPermission,
  requestBrowserNotificationPermission,
  showSystemNotification
} from '../utils/notifications';

const SettingsItem = ({ icon: Icon, title, description, onClick, rightElement }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full flex items-center gap-6 px-6 py-4 hover:bg-neo-surface transition-colors group text-left"
  >
    <div className="text-neo-text-dim group-hover:text-neo-purple transition-colors">
      <Icon size={22} strokeWidth={1.5} />
    </div>
    <div className="flex-1 border-b border-neo-border pb-4 group-last:border-none flex items-center justify-between">
      <div>
        <h3 className="text-[16px] text-neo-text font-medium tracking-tight mb-0.5">{title}</h3>
        <p className="text-[13px] text-neo-text-dim font-light leading-tight pr-4">{description}</p>
      </div>
      {rightElement || <ChevronRight size={18} className="text-neo-text-dim/30 group-hover:text-neo-text-dim/70 transition-colors" />}
    </div>
  </button>
);

const SettingsDrawer = ({ isOpen, onClose }) => {
  const { user, logout, updateSettings, allThemes = themes, allUsersMap } = useChat();
  const [view, setView] = useState('main'); // main, profile, account, privacy, chats, features
  const [name, setName] = useState(user?.username || '');
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const [bio, setBio] = useState(user?.bio || 'Available');
  const [isEditingName, setIsEditingName] = useState(false);
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [loading, setLoading] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarUploadProgress, setAvatarUploadProgress] = useState(0);
  const [avatarError, setAvatarError] = useState('');
  const [canInstall, setCanInstall] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [pendingQuickTheme, setPendingQuickTheme] = useState(null);
  const [showWallpaperPicker, setShowWallpaperPicker] = useState(false);
  const [showNameColorPicker, setShowNameColorPicker] = useState(false);
  const [showSettingsSearch, setShowSettingsSearch] = useState(false);
  const [settingsQuery, setSettingsQuery] = useState('');
  const [copiedId, setCopiedId] = useState(false);
  const [pinModal, setPinModal] = useState({ open: false, mode: 'setup', onAfterVerify: null });
  const [blueIdReason, setBlueIdReason] = useState(user?.blueIdReason || '');
  const [requestedBadgeTier, setRequestedBadgeTier] = useState(user?.requestedVerificationBadge || 'blue');
  const [blueIdSubmitting, setBlueIdSubmitting] = useState(false);
  const [blueIdError, setBlueIdError] = useState('');
  const fileInputRef = useRef();

  const effectiveBadgeUser = user?._id && allUsersMap?.has(user._id)
    ? { ...user, ...allUsersMap.get(user._id) }
    : user;
  const blueIdStatus = getBlueIdStatus(effectiveBadgeUser);
  const verificationMeta = getVerificationMeta(effectiveBadgeUser);
  const isBlueVerified = hasBlueId(effectiveBadgeUser);

  const badgeToneMap = {
    blue: {
      cardCls: 'bg-blue-500/10 border-blue-500/30',
      textCls: 'text-blue-400',
      pillCls: 'bg-blue-500/20 text-blue-400 border-blue-500/30'
    },
    red: {
      cardCls: 'bg-rose-500/10 border-rose-500/30',
      textCls: 'text-rose-400',
      pillCls: 'bg-rose-500/20 text-rose-400 border-rose-500/30'
    },
    green: {
      cardCls: 'bg-emerald-500/10 border-emerald-500/30',
      textCls: 'text-emerald-400',
      pillCls: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
    }
  };
  const activeBadgeTone = badgeToneMap[verificationMeta?.type] || badgeToneMap.blue;
  const activeBadgeLabel = verificationMeta ? `${verificationMeta.shortLabel} ID` : 'Verification ID';

  // Account settings
  const [secondaryPhone, setSecondaryPhone] = useState(user?.secondaryPhone || '');
  const [isEditingSecondary, setIsEditingSecondary] = useState(false);
  const [secondaryError, setSecondaryError] = useState('');

  // Blocked users data
  const [blockedUserDetails, setBlockedUserDetails] = useState([]);

  useEffect(() => {
    if (user) {
      setName(user.username || '');
      setAvatar(user.avatar || '');
      setBio(user.bio || 'Available');
      setSecondaryPhone(user.secondaryPhone || '');
    }

    const checkInstallation = () => {
      const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
      const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
      setIsIOS(iOS);

      if (!isStandalone && (window.deferredPrompt || iOS)) {
        setCanInstall(true);
      }
    };

    checkInstallation();
    const handlePrompt = () => setCanInstall(true);
    window.addEventListener('beforeinstallprompt', handlePrompt);
    return () => window.removeEventListener('beforeinstallprompt', handlePrompt);
  }, [user]);

  useEffect(() => {
    if (view === 'privacy' && user?.blockedUsers?.length > 0) {
      const fetchBlockedDetails = async () => {
        const details = await Promise.all(
          user.blockedUsers.map(async (uid) => {
            const docSnap = await getDoc(doc(db, 'users', uid));
            return docSnap.exists() ? { id: uid, ...docSnap.data() } : { id: uid, username: 'Unknown User' };
          })
        );
        setBlockedUserDetails(details);
      };
      fetchBlockedDetails();
    } else {
      setBlockedUserDetails([]);
    }
  }, [view, user?.blockedUsers]);

  const handleApplyBlueId = async () => {
    if (!user?._id || !db || isBlueVerified) return;
    setBlueIdSubmitting(true);
    setBlueIdError('');
    const chosenTier = ['blue', 'red', 'green'].includes(requestedBadgeTier) ? requestedBadgeTier : 'blue';
    const tierLabel = VERIFICATION_BADGES[chosenTier]?.description || 'Verification ID';
    const reasonText = blueIdReason.trim() || `Requesting ${tierLabel}`;
    const nowMs = Date.now();
    try {
      await setDoc(
        doc(db, 'users', user._id),
        {
          blueIdStatus: 'pending',
          verificationBadge: 'none',
          requestedVerificationBadge: chosenTier,
          blueIdReason: reasonText,
          blueIdAppliedAt: serverTimestamp(),
          blueIdApplicantName: user.username || '',
          blueIdApplicantPhone: user.phone || '',
          adminOverrideAppliedAtMs: nowMs,
          isPremium: false
        },
        { merge: true }
      );
      try {
        await setDoc(doc(db, 'blueStatusRequests', user._id), {
          userId: user._id,
          username: user.username || '',
          phone: user.phone || '',
          avatar: user.avatar || '',
          requestedBadge: chosenTier,
          reason: reasonText,
          status: 'pending',
          appliedAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } catch {
        // Admin panel reads pending requests directly from users collection
      }
    } catch (err) {
      console.error('Verification application error:', err);
      setBlueIdError('Failed to submit application. Please try again.');
    } finally {
      setBlueIdSubmitting(false);
    }
  };

  const handleWithdrawBlueId = async () => {
    if (!user?._id || !db || blueIdStatus !== 'pending') return;
    setBlueIdSubmitting(true);
    setBlueIdError('');
    try {
      await deleteDoc(doc(db, 'blueStatusRequests', user._id)).catch(() => {});
      await updateDoc(doc(db, 'users', user._id), {
        blueIdStatus: 'none',
        requestedVerificationBadge: '',
        blueIdReason: '',
        adminOverrideAppliedAtMs: Date.now()
      });
      setBlueIdReason('');
    } catch (err) {
      console.error('Withdraw Blue ID error:', err);
      setBlueIdError('Could not withdraw application.');
    } finally {
      setBlueIdSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      setConfirmLogout(false);
      onClose();
      await logout();
    } catch (err) {
      console.error("Logout failure:", err);
    }
  };

  const handleUpdateField = async (field, value) => {
    if (typeof value === 'string' && !value.trim() && field !== 'secondaryPhone') return;
    setLoading(true);
    try {
      await updateDoc(doc(db, 'users', user._id), { [field]: typeof value === 'string' ? value.trim() : value });
      if (field === 'username') setIsEditingName(false);
      if (field === 'bio') setIsEditingBio(false);
    } catch (error) {
      console.error(`Error updating ${field}:`, error);
    } finally {
      setLoading(false);
    }
  };

  const handleUnblock = async (uid) => {
    try {
      await toggleUserBlock(user, uid);
    } catch (err) {
      console.error("Error unblocking:", err);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !user?._id) return;
    setAvatarError('');
    if (!file.type.startsWith('image/')) {
      setAvatarError('Please select a valid image file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('Profile image must be under 5MB.');
      return;
    }

    setIsUploadingAvatar(true);
    setAvatarUploadProgress(0);

    try {
      const downloadURL = await uploadImageWithFallback(
        file,
        `avatars/${user._id}`,
        (progress) => setAvatarUploadProgress(progress)
      );
      await updateDoc(doc(db, 'users', user._id), { avatar: downloadURL });
      setAvatar(downloadURL);
    } catch (error) {
      console.error("Error uploading avatar:", error);
      setAvatarError(error.message || 'Could not upload image.');
    } finally {
      setIsUploadingAvatar(false);
    }
    e.target.value = '';
  };

  const handleInstallApp = async () => {
    const promptEvent = window.deferredPrompt;
    if (!promptEvent) return;
    promptEvent.prompt();
    await promptEvent.userChoice;
    window.deferredPrompt = null;
    setCanInstall(false);
  };

  const handleCopyId = () => {
    if (!user?.phone) return;
    navigator.clipboard.writeText(user.phone);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const renderHeader = (title, backTo = 'main') => (
    <div className="bg-neo-surface border-b border-neo-border flex-shrink-0">
      <div className="h-[72px] flex items-center px-5">
        <div className="flex items-center gap-3.5 text-neo-text w-full">
          <button
            type="button"
            onClick={() => backTo === 'close' ? onClose() : setView(backTo)}
            className="hover:bg-neo-text/10 p-2 rounded-full transition-colors text-neo-text"
          >
            <ArrowLeft size={22} />
          </button>
          <h2 className="text-lg font-semibold tracking-tight text-neo-text flex-1">{title}</h2>
          {view === 'main' && (
            <button
              type="button"
              onClick={() => {
                setShowSettingsSearch(prev => !prev);
                setSettingsQuery('');
              }}
              className={`p-2 hover:bg-neo-text/10 rounded-full transition-colors ${showSettingsSearch ? 'text-neo-primary' : 'text-neo-text-dim'}`}
              title="Search Settings"
            >
              <Search size={20} strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>
      {view === 'main' && showSettingsSearch && (
        <div className="px-6 pb-3">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-neo-bg border border-neo-border">
            <Search size={14} className="text-neo-text-dim" />
            <input
              type="text"
              value={settingsQuery}
              onChange={(e) => setSettingsQuery(e.target.value)}
              placeholder="Filter settings..."
              autoFocus
              className="flex-1 bg-transparent outline-none text-xs text-neo-text placeholder:text-neo-text-dim"
            />
            {settingsQuery && (
              <button type="button" onClick={() => setSettingsQuery('')} className="text-neo-text-dim hover:text-neo-text">
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  const mainMenuItems = [
    { id: 'account', icon: Key, title: 'Account', description: 'Security notifications, permanent identity' },
    { id: 'privacy', icon: Lock, title: 'Privacy', description: 'Block contacts, disappearing messages, last seen' },
    {
      id: 'blueId',
      icon: CheckCircle2,
      title: isBlueVerified ? `${activeBadgeLabel} Verification` : 'Verification ID',
      description: isBlueVerified
        ? `Verified ${verificationMeta?.shortLabel || 'Blue'} badge active (${verificationMeta?.label || 'Verified User'})`
        : blueIdStatus === 'pending'
          ? 'Application pending admin review'
          : blueIdStatus === 'rejected'
            ? 'Application disagreed — tap to re-apply'
            : 'Apply for Blue, Red, or Green ID badge',
      rightElement: (
        <span
          className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider flex-shrink-0 ${
            isBlueVerified
              ? activeBadgeTone.pillCls
              : blueIdStatus === 'pending'
                ? 'bg-amber-500/20 text-amber-300'
                : blueIdStatus === 'rejected'
                  ? 'bg-red-500/20 text-red-400'
                  : 'bg-neo-primary/15 text-neo-primary'
          }`}
        >
          {isBlueVerified
            ? activeBadgeLabel
            : blueIdStatus === 'pending'
              ? 'Pending'
              : blueIdStatus === 'rejected'
                ? 'Declined'
                : 'Apply'}
        </span>
      )
    },
    { id: 'features', icon: Users, title: 'Features', description: 'Identity status, live sync, encryption' },
    { id: 'chats', icon: MessageSquare, title: 'Chats', description: 'Theme, wallpapers, name color, sounds' }
  ].filter(item => {
    const q = settingsQuery.trim().toLowerCase();
    if (!q) return true;
    return item.title.toLowerCase().includes(q) || item.description.toLowerCase().includes(q);
  });

  const activeWallpaper = user?.chatWallpaper || 'auto';

  return (
    <motion.div
      initial={{ x: '-100%' }}
      animate={{ x: isOpen ? 0 : '-100%' }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      className="absolute inset-0 z-50 bg-neo-bg flex flex-col shadow-2xl overflow-hidden"
    >
      <AnimatePresence mode="wait">
        {/* VIEW: MAIN SETTINGS */}
        {view === 'main' && (
          <motion.div
            key="main"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex-1 h-full flex flex-col min-h-0"
          >
            {renderHeader('Settings', 'close')}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pt-4 pb-20 overscroll-y-contain">
              <button type="button" onClick={() => setView('profile')} className="w-full flex items-center gap-4 px-6 py-4 hover:bg-neo-surface transition-colors group mb-2 border-b border-neo-border">
                <div className="w-14 h-14 rounded-full overflow-hidden border border-neo-border">
                  <img src={user?.avatar} alt="Profile" className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 text-left min-w-0">
                  <h3 className="text-base text-neo-text font-semibold tracking-tight truncate">{user?.username}</h3>
                  <p className="text-xs text-neo-text-dim truncate">{user?.bio || 'Available'}</p>
                </div>
                <ChevronRight size={19} className="text-neo-text-dim group-hover:text-neo-primary transition-colors" />
              </button>

              <div className="flex flex-col">
                {mainMenuItems.map(item => (
                  <SettingsItem
                    key={item.id}
                    icon={item.icon}
                    title={item.title}
                    description={item.description}
                    rightElement={item.rightElement}
                    onClick={() => setView(item.id)}
                  />
                ))}

                {canInstall && (
                  <div className="mt-4 px-6 mb-4">
                    <div className="p-6 rounded-3xl bg-neo-primary/10 border border-neo-primary/30 space-y-4">
                      <div className="flex items-center gap-4 text-neo-primary">
                        <Download size={24} />
                        <h3 className="font-bold text-neo-text tracking-widest uppercase text-xs">App Available</h3>
                      </div>

                      {isIOS ? (
                        <p className="text-neo-text-dim text-[11px] leading-relaxed">
                          To install: Tap the <span className="text-neo-primary font-bold">Share</span> icon below and select <span className="text-neo-primary font-bold">&quot;Add to Home Screen&quot;</span>.
                        </p>
                      ) : (
                        <>
                          <p className="text-neo-text-dim text-[11px] leading-relaxed">Download Cosmify as a web app for a faster experience and offline access.</p>
                          <button
                            type="button"
                            onClick={handleInstallApp}
                            className="w-full py-3 bg-neo-primary text-black text-[11px] font-black uppercase tracking-widest rounded-xl hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-neo-primary/20"
                          >
                            Install Now
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-8 px-6 pb-16">
                {!confirmLogout ? (
                  <button
                    type="button"
                    onClick={() => setConfirmLogout(true)}
                    className="w-full flex items-center justify-center gap-2.5 py-3.5 bg-neo-pink/10 hover:bg-neo-pink/15 text-neo-pink rounded-xl transition-colors border border-neo-pink/25 font-medium text-sm"
                  >
                    <LogOut size={17} /> Sign Out
                  </button>
                ) : (
                  <div className="rounded-2xl border border-neo-pink/35 bg-neo-pink/10 p-4 space-y-3">
                    <p className="text-neo-pink text-sm font-medium text-center">Sign out of Cosmify?</p>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setConfirmLogout(false)}
                        className="flex-1 py-2.5 rounded-xl border border-neo-border text-neo-text-dim text-xs font-medium hover:bg-neo-surface transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex-1 py-2.5 rounded-xl bg-neo-pink text-white text-xs font-semibold hover:opacity-90 transition-opacity"
                      >
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* VIEW: EDIT PROFILE */}
        {view === 'profile' && (
          <motion.div
            key="profile"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="flex-1 h-full flex flex-col min-h-0"
          >
            {renderHeader('Edit Profile')}
            <div className="flex-1 min-h-0 overflow-y-auto p-8 flex flex-col items-center custom-scrollbar pb-24 overscroll-y-contain">
              <div className="relative group mb-8">
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                />
                <div className="w-36 h-36 rounded-full overflow-hidden border-2 border-neo-border bg-neo-surface relative">
                  <img src={avatar} alt="Profile" className={`w-full h-full object-cover ${isUploadingAvatar ? 'opacity-30' : ''}`} />
                  {isUploadingAvatar && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <div className="w-10 h-10 border-4 border-neo-purple border-t-transparent rounded-full animate-spin mb-2" />
                      <span className="text-[10px] font-black text-neo-purple uppercase tracking-widest">{avatarUploadProgress}%</span>
                    </div>
                  )}
                </div>
                <div
                  onClick={() => !isUploadingAvatar && fileInputRef.current.click()}
                  className="absolute inset-0 bg-black/60 rounded-full flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer z-10"
                >
                  <Camera size={28} className="text-neo-purple mb-2" />
                  <span className="text-[10px] text-white font-bold uppercase tracking-wider">Change Photo</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const newSeed = Math.random().toString(36).substring(7);
                    setAvatar(`https://api.dicebear.com/7.x/avataaars/svg?seed=${newSeed}`);
                  }}
                  className="absolute bottom-2 right-2 p-2.5 bg-neo-purple rounded-full text-white shadow-lg hover:scale-110 transition-all z-20"
                  title="Randomize Avatar"
                >
                  <RotateCcw size={18} />
                </button>

                {user?.isBanned ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="absolute -bottom-1 left-1/2 -translate-x-1/2 bg-red-500 text-white px-3 py-1 rounded-full flex items-center gap-1.5 shadow-lg border-2 border-neo-bg z-30"
                  >
                    <UserX size={12} fill="white" />
                    <span className="text-[9px] font-black uppercase tracking-widest whitespace-nowrap">Account Banned</span>
                  </motion.div>
                ) : isBlueVerified && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="absolute -bottom-1 left-1/2 -translate-x-1/2 bg-blue-500 text-white px-3 py-1 rounded-full flex items-center gap-1.5 shadow-lg border-2 border-neo-bg z-30"
                  >
                    <CheckCircle2 size={12} fill="white" />
                    <span className="text-[9px] font-black uppercase tracking-widest whitespace-nowrap">Verified User</span>
                  </motion.div>
                )}
              </div>

              {avatarError && (
                <p className="text-neo-pink text-xs font-bold mb-4">{avatarError}</p>
              )}

              {avatar !== user?.avatar && (
                <button
                  type="button"
                  onClick={() => handleUpdateField('avatar', avatar)}
                  disabled={loading}
                  className="mb-8 px-6 py-2.5 bg-neo-primary text-black rounded-xl text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity"
                >
                  {loading ? 'Updating...' : 'Save Photo'}
                </button>
              )}

              <div className="w-full space-y-8">
                <div className="space-y-2">
                  <label className="text-xs text-neo-text-dim font-medium ml-1">Name</label>
                  <div className="flex items-center justify-between border-b border-neo-border pb-2">
                    {isEditingName ? (
                      <input type="text" value={name} onChange={e => setName(e.target.value)} autoFocus className="flex-1 bg-transparent border-none outline-none text-neo-text text-base" />
                    ) : (
                      <span className="text-base text-neo-text">{user?.username}</span>
                    )}
                    <button type="button" onClick={() => isEditingName ? handleUpdateField('username', name) : setIsEditingName(true)} className="text-neo-primary ml-2">
                      {isEditingName ? <Check size={20} /> : <Pencil size={18} className="opacity-60 hover:opacity-100" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs text-neo-text-dim font-medium ml-1">About</label>
                  <div className="flex items-center justify-between border-b border-neo-border pb-2">
                    {isEditingBio ? (
                      <input
                        type="text"
                        value={bio}
                        onChange={e => setBio(e.target.value)}
                        autoFocus
                        className="flex-1 bg-transparent border-none outline-none text-neo-text text-base"
                      />
                    ) : (
                      <span className="text-base text-neo-text">{user?.bio || 'Available'}</span>
                    )}
                    <button type="button" onClick={() => isEditingBio ? handleUpdateField('bio', bio) : setIsEditingBio(true)} className="text-neo-primary ml-2">
                      {isEditingBio ? <Check size={20} /> : <Pencil size={18} className="opacity-60 hover:opacity-100" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs text-neo-text-dim font-medium ml-1">Cosmify ID</label>
                  <div className="flex items-center justify-between border-b border-neo-border pb-2">
                    <span className="text-base text-neo-text font-mono tracking-wider opacity-85">{user?.phone}</span>
                    <button type="button" onClick={handleCopyId} className="p-1.5 rounded-lg hover:bg-neo-text/10 text-neo-text-dim hover:text-neo-primary transition-colors">
                      {copiedId ? <Check size={16} className="text-neo-primary" /> : <Copy size={16} />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-10 w-full">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2.5 py-3.5 bg-neo-pink/10 hover:bg-neo-pink/15 text-neo-pink rounded-xl transition-colors border border-neo-pink/25 font-medium text-sm"
                >
                  <LogOut size={17} /> Sign Out of Cosmify
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {/* VIEW: ACCOUNT */}
        {view === 'account' && (
          <motion.div key="account" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="flex-1 h-full flex flex-col min-h-0">
            {renderHeader('Account')}
            <div className="flex-1 min-h-0 overflow-y-auto p-6 md:p-8 space-y-8 custom-scrollbar">
              <div className="p-6 rounded-3xl bg-neo-surface border border-neo-border space-y-4">
                <div className="flex items-center gap-4 text-neo-purple mb-2">
                  <ShieldCheck size={24} />
                  <h3 className="font-bold text-neo-text tracking-widest uppercase text-xs">Security Verified</h3>
                </div>
                <p className="text-neo-text-dim text-xs leading-relaxed">Your account is secured with Firebase Authentication and encrypted real-time transport.</p>
              </div>

              <div className="space-y-6">
                <div className="p-4 rounded-2xl bg-neo-surface/40 border border-neo-border flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-neo-text-dim">Primary Identity</p>
                    <p className="text-base font-mono font-bold text-neo-primary tracking-widest mt-1">{user?.phone}</p>
                  </div>
                  <button type="button" onClick={handleCopyId} className="px-3 py-1.5 rounded-xl bg-neo-primary/10 text-neo-primary text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                    {copiedId ? <Check size={14} /> : <Copy size={14} />}
                    {copiedId ? 'Copied' : 'Copy'}
                  </button>
                </div>

                <div className="p-4 rounded-2xl bg-neo-surface/40 border border-neo-border italic text-[13px] text-neo-text-dim text-center">
                  Your Cosmify ID is your unique, permanent identity. It cannot be modified.
                </div>

                {user?.phone === '1111111111' && (
                  <div className="p-6 rounded-[32px] bg-neo-primary/5 border border-neo-primary/20 space-y-4">
                    <div className="flex items-center gap-3 text-neo-primary">
                      <Zap size={20} />
                      <h3 className="font-black text-neo-text tracking-[0.2em] uppercase text-[10px]">Admin Secondary Identity</h3>
                    </div>

                    <div className="flex items-center justify-between border-b border-neo-border pb-3">
                      {isEditingSecondary ? (
                        <input
                          type="text"
                          maxLength={10}
                          value={secondaryPhone}
                          onChange={e => setSecondaryPhone(e.target.value.replace(/\D/g, ''))}
                          autoFocus
                          className="flex-1 bg-transparent border-none outline-none text-neo-text text-[18px] font-mono tracking-[0.2em]"
                          placeholder="SET 10-DIGIT ID"
                        />
                      ) : (
                        <span className="text-[18px] text-neo-text font-mono tracking-[0.2em]">{user?.secondaryPhone || 'NOT CONFIGURED'}</span>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          if (isEditingSecondary) {
                            setLoading(true);
                            if (secondaryPhone.length === 10) {
                              const available = await isNumberUnique(secondaryPhone);
                              if (available || secondaryPhone === user?.secondaryPhone) {
                                await handleUpdateField('secondaryPhone', secondaryPhone);
                                setIsEditingSecondary(false);
                                setSecondaryError('');
                              } else {
                                setSecondaryError('ID ALREADY TAKEN');
                              }
                            } else if (secondaryPhone === '') {
                              await handleUpdateField('secondaryPhone', '');
                              setIsEditingSecondary(false);
                              setSecondaryError('');
                            } else {
                              setSecondaryError('MUST BE 10 DIGITS');
                            }
                            setLoading(false);
                          } else {
                            setIsEditingSecondary(true);
                          }
                        }}
                        className="text-neo-primary p-2 hover:bg-neo-primary/10 rounded-xl transition-all"
                      >
                        {isEditingSecondary ? <Check size={20} /> : <Pencil size={18} />}
                      </button>
                    </div>

                    {secondaryError && (
                      <p className="text-[9px] text-neo-pink font-black uppercase tracking-widest animate-pulse">{secondaryError}</p>
                    )}

                    <p className="text-xs text-neo-text-dim leading-relaxed">
                      This lets others find you via a secondary 10-digit ID while keeping this account.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* VIEW: PRIVACY */}
        {view === 'privacy' && (
          <motion.div
            key="privacy"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="flex-1 h-full flex flex-col overflow-hidden"
          >
            {renderHeader('Privacy')}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar overscroll-y-contain">
              <div className="p-6 border-b border-neo-border">
                <h3 className="text-xs font-black uppercase text-neo-text-dim tracking-[0.2em] mb-5">Privacy Controls</h3>

                {/* Last Seen */}
                <div className="flex items-center justify-between py-3 border-b border-neo-border/50 gap-3">
                  <div>
                    <span className="text-neo-text font-medium">Last Seen</span>
                    <p className="text-[11px] text-neo-text-dim mt-0.5">
                      {user?.lastSeenPrivacy === 'nobody' ? 'Hidden from everyone' : user?.lastSeenPrivacy === 'contacts' ? 'Contacts only' : 'Visible to everyone'}
                    </p>
                  </div>
                  <div className="flex rounded-xl overflow-hidden border border-neo-border">
                    {['everyone', 'contacts', 'nobody'].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => updateSettings({ lastSeenPrivacy: opt })}
                        className={`px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider transition-colors ${
                          (user?.lastSeenPrivacy || 'everyone') === opt
                            ? 'bg-neo-primary text-black'
                            : 'text-neo-text-dim hover:text-neo-text'
                        }`}
                      >
                        {opt === 'everyone' ? 'All' : opt === 'contacts' ? 'Contacts' : 'Nobody'}
                      </button>
                    ))}
                  </div>
                  {pendingQuickTheme && (
                    <div className="p-3 rounded-2xl bg-neo-surface border border-neo-border space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-neo-text truncate">
                          Apply {pendingQuickTheme.name}:
                        </span>
                        <button
                          type="button"
                          onClick={() => setPendingQuickTheme(null)}
                          className="text-neo-text-dim hover:text-neo-text"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            updateSettings(getThemeSettingsPatch(pendingQuickTheme.id, 'full', allThemes));
                            setPendingQuickTheme(null);
                          }}
                          className="py-2 px-2.5 rounded-xl bg-neo-primary text-black text-[10px] font-black uppercase tracking-wider"
                        >
                          Full Theme
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateSettings(getThemeSettingsPatch(pendingQuickTheme.id, 'colors', allThemes));
                            setPendingQuickTheme(null);
                          }}
                          className="py-2 px-2.5 rounded-xl bg-neo-bg border border-neo-border text-neo-text text-[10px] font-black uppercase tracking-wider hover:border-neo-primary/60"
                        >
                          Only Colours
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Hide Me From Find New */}
                <div className="flex items-center justify-between py-3 mt-1 border-b border-neo-border gap-3">
                  <div>
                    <span className="text-neo-text font-medium">Find New Visibility</span>
                    <p className="text-[11px] text-neo-text-dim mt-0.5">
                      {user?.hideFromDiscovery ? 'Hidden from others in Find New & ID lookup' : 'Visible to other users in Find New'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateSettings({ hideFromDiscovery: !user?.hideFromDiscovery })}
                    className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-colors ${
                      user?.hideFromDiscovery
                        ? 'bg-rose-500 text-white'
                        : 'bg-emerald-400 text-slate-950'
                    }`}
                  >
                    {user?.hideFromDiscovery ? 'Hidden' : 'Visible'}
                  </button>
                </div>

                {/* Disappearing Messages */}
                <div className="flex items-center justify-between py-3 mt-1 gap-3">
                  <div>
                    <span className="text-neo-text font-medium">Disappearing Messages</span>
                    <p className="text-[11px] text-neo-text-dim mt-0.5">
                      {user?.disappearingMessages === '1d' ? 'After 24 hours' : user?.disappearingMessages === '7d' ? 'After 7 days' : user?.disappearingMessages === '90d' ? 'After 90 days' : 'Messages stay forever'}
                    </p>
                  </div>
                  <div className="flex rounded-xl overflow-hidden border border-neo-border">
                    {['off', '1d', '7d', '90d'].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => updateSettings({ disappearingMessages: opt })}
                        className={`px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider transition-colors ${
                          (user?.disappearingMessages || 'off') === opt
                            ? 'bg-neo-primary text-black'
                            : 'text-neo-text-dim hover:text-neo-text'
                        }`}
                      >
                        {opt === 'off' ? 'Off' : opt === '1d' ? '24h' : opt === '7d' ? '7d' : '90d'}
                      </button>
                    ))}
                  </div>
                  {pendingQuickTheme && (
                    <div className="p-3 rounded-2xl bg-neo-surface border border-neo-border space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-neo-text truncate">
                          Apply {pendingQuickTheme.name}:
                        </span>
                        <button
                          type="button"
                          onClick={() => setPendingQuickTheme(null)}
                          className="text-neo-text-dim hover:text-neo-text"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            updateSettings(getThemeSettingsPatch(pendingQuickTheme.id, 'full', allThemes));
                            setPendingQuickTheme(null);
                          }}
                          className="py-2 px-2.5 rounded-xl bg-neo-primary text-black text-[10px] font-black uppercase tracking-wider"
                        >
                          Full Theme
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateSettings(getThemeSettingsPatch(pendingQuickTheme.id, 'colors', allThemes));
                            setPendingQuickTheme(null);
                          }}
                          className="py-2 px-2.5 rounded-xl bg-neo-bg border border-neo-border text-neo-text text-[10px] font-black uppercase tracking-wider hover:border-neo-primary/60"
                        >
                          Only Colours
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Security & PIN Lock */}
              <div className="p-6 border-b border-neo-border space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Lock size={17} className="text-neo-primary" />
                    <h3 className="text-xs font-black uppercase text-neo-text-dim tracking-[0.2em]">PIN Lock & Security</h3>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                    user?.pinLockHash
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-neo-bg text-neo-text-dim border-neo-border'
                  }`}>
                    {user?.pinLockHash ? 'PIN Active' : 'No PIN Set'}
                  </span>
                </div>

                {/* 4-Digit PIN Configure Row */}
                <div className="flex items-center justify-between py-2 gap-3">
                  <div>
                    <span className="text-neo-text font-medium">4-Digit Security PIN</span>
                    <p className="text-[11px] text-neo-text-dim mt-0.5">
                      {user?.pinLockHash
                        ? 'Used for App Lock and locked conversations'
                        : 'Protect Cosmify or individual chats with a 4-digit PIN'}
                    </p>
                  </div>
                  {!user?.pinLockHash ? (
                    <button
                      type="button"
                      onClick={() => setPinModal({ open: true, mode: 'setup', onAfterVerify: null })}
                      className="px-3 py-1.5 rounded-xl bg-neo-primary text-black text-[10px] font-black uppercase tracking-wider flex-shrink-0"
                    >
                      Set PIN
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => setPinModal({ open: true, mode: 'change', onAfterVerify: null })}
                        className="px-2.5 py-1.5 rounded-xl bg-neo-surface border border-neo-border hover:border-neo-primary/50 text-neo-text text-[10px] font-black uppercase tracking-wider"
                      >
                        Change
                      </button>
                      <button
                        type="button"
                        onClick={() => setPinModal({ open: true, mode: 'disable', onAfterVerify: null })}
                        className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-[10px] font-black uppercase tracking-wider"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>

                {/* App Lock Toggle */}
                <div className="flex items-center justify-between py-2 border-t border-neo-border/50 gap-3">
                  <div>
                    <span className="text-neo-text font-medium">App Lock</span>
                    <p className="text-[11px] text-neo-text-dim mt-0.5">
                      {user?.appLockEnabled
                        ? 'Require 4-digit PIN when opening Cosmify'
                        : 'Anyone with this device can open Cosmify'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (user?.appLockEnabled) {
                        setPinModal({
                          open: true,
                          mode: 'enter',
                          onAfterVerify: () => updateSettings({ appLockEnabled: false })
                        });
                      } else if (!user?.pinLockHash) {
                        setPinModal({
                          open: true,
                          mode: 'setup',
                          onAfterVerify: 'enable_app_lock'
                        });
                      } else {
                        updateSettings({ appLockEnabled: true });
                      }
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-colors flex-shrink-0 ${
                      user?.appLockEnabled
                        ? 'bg-neo-primary text-black'
                        : 'bg-neo-bg border border-neo-border text-neo-text-dim hover:text-neo-text'
                    }`}
                  >
                    {user?.appLockEnabled ? 'On' : 'Off'}
                  </button>
                </div>

                {/* Locked Chats summary */}
                <div className="flex items-center justify-between py-2 border-t border-neo-border/50 gap-3">
                  <div>
                    <span className="text-neo-text font-medium">Locked Chats</span>
                    <p className="text-[11px] text-neo-text-dim mt-0.5">
                      Long-press or tap Chat Options on any chat to Lock with PIN
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-neo-bg border border-neo-border text-[10px] font-black text-neo-text-dim flex-shrink-0">
                    {Array.isArray(user?.lockedChats) ? user.lockedChats.length : 0} locked
                  </span>
                </div>
              </div>

              <div className="p-6">
                <div className="flex items-center gap-2 mb-6">
                  <UserX size={18} className="text-neo-pink" />
                  <h3 className="text-xs font-black uppercase text-neo-text tracking-[0.2em]">Blocked Contacts ({user?.blockedUsers?.length || 0})</h3>
                </div>

                <div className="space-y-4">
                  {blockedUserDetails.length > 0 ? (
                    blockedUserDetails.map(blocked => (
                      <div key={blocked.id} className="flex items-center justify-between group">
                        <div className="flex items-center gap-3">
                          <img src={blocked.avatar} className="w-10 h-10 rounded-full border border-neo-border object-cover" alt="" />
                          <div>
                            <p className="text-neo-text text-sm font-bold">{blocked.username}</p>
                            <p className="text-neo-text-dim text-[10px] font-mono">{blocked.phone}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleUnblock(blocked.id)}
                          className="text-[10px] font-black uppercase tracking-widest text-neo-pink opacity-75 hover:opacity-100 transition-opacity"
                        >
                          Unblock
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-neo-text-dim text-center py-8 text-xs">No blocked contacts yet.</p>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* VIEW: CHATS */}
        {view === 'chats' && (
          <motion.div
            key="chats"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="flex-1 h-full flex flex-col overflow-hidden"
          >
            {renderHeader('Chat Settings')}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar bg-neo-bg overscroll-y-contain">

              {/* 1. Live Preview Area */}
              <div className="p-6 flex flex-col gap-3 border-b border-neo-border relative overflow-hidden bg-neo-bg">
                {activeWallpaper === 'auto' && <div className="wallpaper-theme" />}
                {activeWallpaper === 'doodle' && <div className="doodle-bg" />}
                {activeWallpaper === 'dots' && <div className="wallpaper-dots" />}
                {activeWallpaper === 'grid' && <div className="wallpaper-grid" />}
                {activeWallpaper === 'aurora' && <div className="wallpaper-aurora" />}
                {activeWallpaper === 'sunset' && <div className="wallpaper-sunset" />}

                <div className="flex justify-start relative z-10">
                  <div
                    className="px-4 py-2.5 border border-neo-border max-w-[80%]"
                    style={{
                      background: 'var(--color-neo-msg-other)',
                      color: 'var(--color-neo-text)',
                      borderRadius: `${user?.messageCorners ?? 16}px`,
                      borderBottomLeftRadius: '4px'
                    }}
                  >
                    <p
                      className="text-[11px] font-black uppercase tracking-wider mb-1"
                      style={{ color: user?.nameColor || 'var(--color-neo-secondary)' }}
                    >
                      LEGEND
                    </p>
                    <p className="text-[14px]">Do you know what time it is?</p>
                  </div>
                </div>
                <div className="flex justify-end relative z-10">
                  <div
                    className="px-4 py-2.5 max-w-[80%] shadow-md"
                    style={{
                      background: 'var(--color-neo-msg-own)',
                      color: 'var(--color-neo-text)',
                      borderRadius: `${user?.messageCorners ?? 16}px`,
                      borderBottomRightRadius: '4px'
                    }}
                  >
                    <p className="text-[14px]">It&apos;s morning in Tokyo 😎</p>
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-6">
                {/* 2. Wallpaper, Name Color, Notification Sound */}
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setShowWallpaperPicker(prev => !prev)}
                    className="w-full flex items-center gap-4 py-2 group"
                  >
                    <ImageIcon size={20} className="text-neo-text-dim group-hover:text-neo-primary transition-colors" />
                    <span className="text-[15px] text-neo-text font-medium flex-1 text-left">Change Chat Wallpaper</span>
                    <span className="text-xs text-neo-primary font-bold uppercase tracking-wider">
                      {activeWallpaper === 'custom' && user?.chatWallpaperImage
                        ? 'Custom Photo'
                        : (wallpapers.find(w => w.id === activeWallpaper)?.name || 'Theme Artwork')}
                    </span>
                  </button>

                  {showWallpaperPicker && (
                    <div className="pt-1 pb-2">
                      <WallpaperPicker user={user} updateSettings={updateSettings} />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowNameColorPicker(prev => !prev)}
                    className="w-full flex items-center gap-4 py-2 group"
                  >
                    <PaletteIcon size={20} className="text-neo-text-dim group-hover:text-neo-primary transition-colors" />
                    <span className="text-[15px] text-neo-text font-medium flex-1 text-left">Change Name Color</span>
                    <div
                      className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black text-black border border-neo-border"
                      style={{ background: user?.nameColor || 'var(--color-neo-secondary)' }}
                    >
                      A
                    </div>
                  </button>

                  {showNameColorPicker && (
                    <div className="flex flex-wrap gap-2.5 pt-1 pb-2">
                      {nameColors.map(c => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => updateSettings({ nameColor: c.value })}
                          title={c.name}
                          className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs transition-all ${
                            (user?.nameColor || '') === c.value ? 'border-neo-primary bg-neo-primary/10 text-neo-text' : 'border-neo-border text-neo-text-dim'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/20"
                            style={{ background: c.value || 'var(--color-neo-secondary)' }}
                          />
                          <span>{c.name}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => updateSettings({ notificationSound: user?.notificationSound === false })}
                    className="w-full flex items-center gap-4 py-2 group"
                  >
                    {user?.notificationSound === false ? (
                      <VolumeX size={20} className="text-neo-text-dim" />
                    ) : (
                      <Volume2 size={20} className="text-neo-primary" />
                    )}
                    <span className="text-[15px] text-neo-text font-medium flex-1 text-left">Message Sound Chime</span>
                    <span className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full ${
                      user?.notificationSound === false ? 'bg-neo-surface text-neo-text-dim' : 'bg-neo-primary/15 text-neo-primary'
                    }`}>
                      {user?.notificationSound === false ? 'Off' : 'On'}
                    </span>
                  </button>

                  {(() => {
                    const perm = getNotificationPermission();
                    const isDesktopOn = user?.desktopNotifications !== false && perm === 'granted';
                    const handleTogglePush = async () => {
                      if (perm === 'unsupported') return;
                      if (perm !== 'granted') {
                        const nextPerm = await requestBrowserNotificationPermission();
                        if (nextPerm === 'granted') {
                          await updateSettings({ desktopNotifications: true });
                          showSystemNotification({
                            title: 'Cosmify Alerts Enabled',
                            body: 'Messages & calls will alert you even in the background.',
                            icon: '/logo.png'
                          });
                        }
                        return;
                      }
                      await updateSettings({ desktopNotifications: user?.desktopNotifications === false });
                    };
                    return (
                      <div className="flex items-center justify-between gap-2 py-2">
                        <button
                          type="button"
                          onClick={handleTogglePush}
                          className="flex items-center gap-4 flex-1 text-left group"
                        >
                          <Activity size={20} className={isDesktopOn ? 'text-emerald-400' : 'text-neo-text-dim'} />
                          <div className="flex-1 min-w-0">
                            <span className="text-[15px] text-neo-text font-medium block">Push &amp; System Alerts</span>
                            <span className="text-[11px] text-neo-text-dim block truncate">
                              {perm === 'denied'
                                ? 'Blocked in browser site settings'
                                : perm === 'unsupported'
                                  ? 'Not supported on this browser'
                                  : isDesktopOn
                                    ? 'Enabled for background messages & calls'
                                    : 'Tap to allow popup notifications'}
                            </span>
                          </div>
                          <span className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full ${
                            isDesktopOn ? 'bg-emerald-500/20 text-emerald-300' : 'bg-neo-surface text-neo-text-dim'
                          }`}>
                            {perm === 'denied' ? 'Blocked' : isDesktopOn ? 'On' : perm === 'granted' ? 'Off' : 'Enable'}
                          </span>
                        </button>
                        {isDesktopOn && (
                          <button
                            type="button"
                            onClick={() =>
                              showSystemNotification({
                                title: user?.username || 'Cosmify',
                                body: 'Sample notification alert 🔔',
                                icon: user?.avatar || '/logo.png'
                              })
                            }
                            className="px-2.5 py-1 rounded-full bg-neo-primary/15 text-neo-primary text-[10px] font-black uppercase tracking-wider flex-shrink-0 hover:bg-neo-primary/25"
                          >
                            Test
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  {user?.notificationSound !== false && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {soundStyles.map((s) => {
                        const isChosen = (user?.notificationSoundStyle || 'classic') === s.id;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              updateSettings({ notificationSoundStyle: s.id });
                              playNotificationChime(s.id);
                            }}
                            className={`p-2.5 rounded-2xl border text-left transition-all ${
                              isChosen
                                ? 'border-neo-primary bg-neo-primary/10'
                                : 'border-neo-border bg-neo-surface hover:border-neo-primary/40'
                            }`}
                          >
                            <p className="text-[11px] font-bold text-neo-text truncate">{s.name}</p>
                            <p className="text-[9px] text-neo-text-dim truncate">{s.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="h-px bg-neo-border" />

                {/* 3. Color Theme Scroller */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black uppercase text-neo-primary tracking-[0.2em]">Color Theme</h3>
                    <button
                      type="button"
                      onClick={() => setIsThemeModalOpen(true)}
                      className="text-[11px] font-bold text-neo-text-dim hover:text-neo-primary flex items-center gap-1"
                    >
                      <CornerDownRight size={14} /> Browse All
                    </button>
                  </div>
                  <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar snap-x touch-pan-x">
                    {allThemes
                      .filter((theme) => theme.category !== 'avengers' && theme.category !== 'classic')
                      .map((theme) => (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => {
                          if (theme.bgImage) {
                            setPendingQuickTheme(theme);
                          } else {
                            updateSettings(getThemeSettingsPatch(theme.id, 'colors', allThemes));
                          }
                        }}
                        className={`relative flex-shrink-0 w-24 aspect-[2/3] rounded-2xl overflow-hidden border-2 transition-all snap-start ${
                          (user?.defaultTheme || 'default') === theme.id ? 'border-neo-primary scale-105' : 'border-neo-border'
                        }`}
                      >
                        <div
                          className="absolute inset-0 bg-cover bg-top"
                          style={
                            theme.bgImage
                              ? { backgroundImage: `url("${theme.bgImage}")` }
                              : { background: theme.preview }
                          }
                        />
                        {theme.bgImage && <div className="absolute inset-0 bg-black/45 pointer-events-none" />}
                        <div className="absolute top-4 left-2 right-2 flex flex-col gap-1.5 pointer-events-none">
                          <div
                            className="h-3 w-10 rounded-full opacity-90"
                            style={{ background: theme.msgOther }}
                          />
                          <div
                            className="h-3 w-12 rounded-full self-end"
                            style={{ background: theme.msgOwn, borderLeft: `2px solid ${theme.primary}` }}
                          />
                        </div>
                        <div className="absolute inset-x-0 bottom-1.5 text-center px-1">
                          <span className={`text-[9px] font-black uppercase tracking-tight leading-tight block truncate ${theme.type === 'light' ? 'text-slate-900' : 'text-white'}`}>
                            {theme.name}
                          </span>
                        </div>
                        {(user?.defaultTheme || 'default') === theme.id && (
                          <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-neo-primary flex items-center justify-center">
                            <Check size={12} className="text-black" />
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                  {pendingQuickTheme && (
                    <div className="p-3 rounded-2xl bg-neo-surface border border-neo-border space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-neo-text truncate">
                          Apply {pendingQuickTheme.name}:
                        </span>
                        <button
                          type="button"
                          onClick={() => setPendingQuickTheme(null)}
                          className="text-neo-text-dim hover:text-neo-text"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            updateSettings(getThemeSettingsPatch(pendingQuickTheme.id, 'full', allThemes));
                            setPendingQuickTheme(null);
                          }}
                          className="py-2 px-2.5 rounded-xl bg-neo-primary text-black text-[10px] font-black uppercase tracking-wider"
                        >
                          Full Theme
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateSettings(getThemeSettingsPatch(pendingQuickTheme.id, 'colors', allThemes));
                            setPendingQuickTheme(null);
                          }}
                          className="py-2 px-2.5 rounded-xl bg-neo-bg border border-neo-border text-neo-text text-[10px] font-black uppercase tracking-wider hover:border-neo-primary/60"
                        >
                          Only Colours
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="h-px bg-neo-border" />

                {/* 4. Message Corners Slider */}
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h3 className="text-xs font-black uppercase text-neo-primary tracking-[0.2em]">Message corners</h3>
                  </div>
                  <div className="flex items-center gap-6">
                    <input
                      type="range"
                      min="4"
                      max="28"
                      value={user?.messageCorners ?? 16}
                      onChange={(e) => updateSettings({ messageCorners: parseInt(e.target.value, 10) })}
                      className="flex-1 accent-neo-primary bg-neo-border rounded-full h-1.5 cursor-pointer"
                    />
                    <span className="text-sm font-bold text-neo-primary min-w-[28px] text-right">{user?.messageCorners ?? 16}px</span>
                  </div>
                </div>

                {/* 5. Chat list view */}
                <div className="space-y-4 pb-10">
                  <h3 className="text-xs font-black uppercase text-neo-primary tracking-[0.2em]">Chat list view</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => updateSettings({ chatListView: 'compact' })}
                      className={`p-4 rounded-2xl bg-neo-surface flex items-center justify-between transition-all ${
                        user?.chatListView === 'compact' ? 'border-2 border-neo-primary' : 'border border-neo-border opacity-60 hover:opacity-100'
                      }`}
                    >
                      <div className="space-y-1.5 text-left">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-neo-text block">Compact</span>
                        <div className="w-10 h-1.5 bg-neo-text-dim/40 rounded-full" />
                      </div>
                      <div className={`w-4 h-4 rounded-full border border-neo-primary flex items-center justify-center ${user?.chatListView === 'compact' ? 'bg-neo-primary' : ''}`}>
                        {user?.chatListView === 'compact' && <div className="w-2 h-2 rounded-full bg-neo-bg" />}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateSettings({ chatListView: 'comfortable' })}
                      className={`p-4 rounded-2xl bg-neo-surface flex items-center justify-between transition-all ${
                        (user?.chatListView || 'comfortable') === 'comfortable' ? 'border-2 border-neo-primary' : 'border border-neo-border opacity-60 hover:opacity-100'
                      }`}
                    >
                      <div className="space-y-1.5 text-left">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-neo-text block">Comfortable</span>
                        <div className="w-12 h-1.5 bg-neo-text-dim/40 rounded-full" />
                      </div>
                      <div className={`w-4 h-4 rounded-full border border-neo-primary flex items-center justify-center ${(user?.chatListView || 'comfortable') === 'comfortable' ? 'bg-neo-primary' : ''}`}>
                        {(user?.chatListView || 'comfortable') === 'comfortable' && <div className="w-2 h-2 rounded-full bg-neo-bg" />}
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* VIEW: BLUE ID VERIFICATION */}
        {view === 'blueId' && (
          <motion.div
            key="blueId"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="flex-1 h-full flex flex-col min-h-0"
          >
            {renderHeader(isBlueVerified ? activeBadgeLabel : 'Verification ID')}
            <div className="flex-1 min-h-0 overflow-y-auto p-6 md:p-8 custom-scrollbar pb-24 overscroll-y-contain space-y-6">
              {/* Preview Badge Card */}
              <div className="p-5 rounded-3xl bg-neo-surface/70 border border-neo-border space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-[0.25em] text-neo-text-dim">
                    {isBlueVerified ? `${activeBadgeLabel} Preview` : 'Verification Preview'}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider ${
                      isBlueVerified
                        ? activeBadgeTone.pillCls
                        : blueIdStatus === 'pending'
                          ? 'bg-amber-500/20 text-amber-300'
                          : blueIdStatus === 'rejected'
                            ? 'bg-red-500/20 text-red-400'
                            : 'bg-neo-bg text-neo-text-dim'
                    }`}
                  >
                    {isBlueVerified
                      ? 'Approved'
                      : blueIdStatus === 'pending'
                        ? 'Pending'
                        : blueIdStatus === 'rejected'
                          ? 'Disagreed'
                          : 'Not Applied'}
                  </span>
                </div>
                <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-neo-bg border border-neo-border">
                  <img
                    src={user?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user?.username || 'me'}`}
                    alt=""
                    className="w-11 h-11 rounded-full object-cover border border-neo-border"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="inline-flex items-center gap-1.5 bg-white px-2.5 py-0.5 rounded-lg shadow-sm max-w-full">
                      <span className="font-bold text-sm text-black truncate">{user?.username || 'Cosmify User'}</span>
                      <VerificationBadge user={effectiveBadgeUser} badgeType={verificationMeta?.type || requestedBadgeTier || 'blue'} size={14} />
                    </div>
                    <p className="text-[11px] text-neo-text-dim mt-1 truncate">ID: {user?.phone || 'N/A'}</p>
                  </div>
                </div>
              </div>

              {isBlueVerified && (
                <div className={`p-6 rounded-3xl border space-y-3 ${activeBadgeTone.cardCls}`}>
                  <div className={`flex items-center gap-3 ${activeBadgeTone.textCls}`}>
                    <CheckCircle2 size={24} />
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider">{activeBadgeLabel} Active</h3>
                      <p className="text-xs text-neo-text-dim">
                        {verificationMeta?.description || 'Approved by Admin'}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-neo-text leading-relaxed">
                    Your verified {activeBadgeLabel} badge ({verificationMeta?.label || 'Verified User'}) is now visible next to your name across Chats, Find People, World Chat, and Contact Info.
                  </p>
                </div>
              )}

              {blueIdStatus === 'pending' && (
                <div className="p-6 rounded-3xl bg-amber-500/10 border border-amber-500/30 space-y-4">
                  <div className="flex items-center gap-3 text-amber-300">
                    <Clock size={24} />
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider">Application Pending</h3>
                      <p className="text-xs text-neo-text-dim">Waiting for manual backend approval</p>
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-neo-bg/80 border border-neo-border space-y-1.5 text-xs">
                    <p className="text-neo-text-dim">
                      <span className="font-bold text-neo-text">Requested Badge:</span>{' '}
                      {VERIFICATION_BADGES[user?.requestedVerificationBadge]?.description || 'Blue Verification (Users)'}
                    </p>
                    <p className="text-neo-text-dim">
                      <span className="font-bold text-neo-text">Reason:</span> {user?.blueIdReason || 'Requesting verification'}
                    </p>
                    <p className="text-neo-text-dim">
                      <span className="font-bold text-neo-text">Submitted:</span>{' '}
                      {user?.blueIdAppliedAt?.toDate
                        ? user.blueIdAppliedAt.toDate().toLocaleString()
                        : typeof user?.blueIdAppliedAt?.seconds === 'number'
                          ? new Date(user.blueIdAppliedAt.seconds * 1000).toLocaleString()
                          : 'Just now'}
                    </p>
                  </div>
                  <p className="text-xs text-neo-text-dim leading-relaxed">
                    Your request stays <span className="text-amber-300 font-bold">Pending</span> until an admin manually agrees or disagrees in the backend. Your badge updates automatically as soon as it is reviewed.
                  </p>
                  {blueIdError && <p className="text-xs text-red-400 font-semibold">{blueIdError}</p>}
                  <button
                    type="button"
                    onClick={handleWithdrawBlueId}
                    disabled={blueIdSubmitting}
                    className="w-full py-3 rounded-2xl border border-neo-border bg-neo-bg text-neo-text-dim hover:text-neo-text text-xs font-black uppercase tracking-wider disabled:opacity-50 transition-colors"
                  >
                    {blueIdSubmitting ? 'Updating...' : 'Withdraw Application'}
                  </button>
                </div>
              )}

              {blueIdStatus === 'rejected' && (
                <div className="p-5 rounded-3xl bg-red-500/10 border border-red-500/30 space-y-2">
                  <div className="flex items-center gap-2.5 text-red-400">
                    <XCircle size={20} />
                    <h3 className="text-xs font-black uppercase tracking-wider">Application Disagreed</h3>
                  </div>
                  <p className="text-xs text-neo-text-dim leading-relaxed">
                    Your previous Blue ID request was not approved in the backend. You can update your details and re-apply below.
                  </p>
                </div>
              )}

              {(blueIdStatus === 'none' || blueIdStatus === 'rejected') && (
                <div className="p-6 rounded-3xl bg-neo-surface/60 border border-neo-border space-y-4">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-wider text-neo-text">
                      {blueIdStatus === 'rejected' ? 'Re-Apply for Verification' : 'Apply for Verification ID'}
                    </h3>
                    <p className="text-xs text-neo-text-dim mt-1 leading-relaxed">
                      Choose Blue (Users), Red (Celebs / Popular), or Green (Special Persons). Applications stay Pending until approved by ID 606.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neo-text-dim">
                      Choose Badge Type
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'blue', label: '🔵 Blue', sub: 'Users' },
                        { id: 'red', label: '🔴 Red', sub: 'Celeb / VIP' },
                        { id: 'green', label: '🟢 Green', sub: 'Special' }
                      ].map((tier) => (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => setRequestedBadgeTier(tier.id)}
                          className={`p-2.5 rounded-2xl border text-center transition-all ${
                            requestedBadgeTier === tier.id
                              ? 'bg-neo-primary text-black border-neo-primary shadow'
                              : 'bg-neo-bg border-neo-border text-neo-text hover:border-neo-primary/50'
                          }`}
                        >
                          <p className="text-xs font-black">{tier.label}</p>
                          <p className="text-[9px] font-bold opacity-80">{tier.sub}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neo-text-dim">
                      Reason / Note (Optional)
                    </label>
                    <textarea
                      rows={3}
                      value={blueIdReason}
                      onChange={(e) => setBlueIdReason(e.target.value)}
                      placeholder="Why do you want Blue ID verification?"
                      className="w-full rounded-2xl bg-neo-bg border border-neo-border px-4 py-3 text-xs text-neo-text placeholder:text-neo-text-dim/60 outline-none focus:border-blue-500 resize-none"
                    />
                  </div>

                  {blueIdError && <p className="text-xs text-red-400 font-semibold">{blueIdError}</p>}

                  <button
                    type="button"
                    onClick={handleApplyBlueId}
                    disabled={blueIdSubmitting}
                    className="w-full py-3.5 rounded-2xl bg-blue-500 hover:bg-blue-600 text-white text-xs font-black uppercase tracking-widest shadow-lg shadow-blue-500/20 disabled:opacity-50 transition-all"
                  >
                    {blueIdSubmitting
                      ? 'Submitting...'
                      : `Apply for ${VERIFICATION_BADGES[requestedBadgeTier]?.shortLabel || 'Blue'} ID`}
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* VIEW: FEATURES */}
        {view === 'features' && (
          <motion.div
            key="features"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="flex-1 h-full flex flex-col min-h-0"
          >
            {renderHeader('Features')}
            <div className="flex-1 min-h-0 overflow-y-auto p-6 md:p-8 custom-scrollbar pb-24 overscroll-y-contain">
              <div className="space-y-8">

                {/* Identity Hub Section */}
                <div className="p-6 rounded-2xl bg-neo-surface border border-neo-border space-y-5">
                  <div className="flex items-center gap-3.5">
                    <div className="p-2.5 bg-neo-primary/10 rounded-xl border border-neo-primary/30">
                      <CheckCircle2 size={22} className="text-neo-primary" />
                    </div>
                    <div>
                      <h3 className="text-xs text-neo-text-dim font-medium">Your Cosmify ID</h3>
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl font-semibold font-mono text-neo-text">{user?.phone}</span>
                        {isBlueVerified && <VerificationBadge user={user} size={18} />}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 p-4 bg-neo-bg rounded-xl border border-neo-border">
                    <div className="flex flex-col">
                      <span className="text-xs text-neo-text-dim mb-0.5">Verification Status</span>
                      <span className={`text-sm font-semibold ${verificationMeta ? verificationMeta.iconClass.split(' ')[0] : blueIdStatus === 'pending' ? 'text-amber-300' : 'text-neo-text'}`}>
                        {verificationMeta ? verificationMeta.description : blueIdStatus === 'pending' ? 'Pending review' : 'Standard account'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setView('blueId')}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors flex-shrink-0 ${
                        isBlueVerified
                          ? activeBadgeTone.pillCls
                          : 'bg-blue-500/15 text-blue-400 border-blue-500/30 hover:bg-blue-500/25'
                      }`}
                    >
                      {isBlueVerified ? `${activeBadgeLabel} Active` : blueIdStatus === 'pending' ? 'Pending' : 'Apply Badge'}
                    </button>
                  </div>
                </div>

                {/* Stats & Tools Grid */}
                <div className="grid grid-cols-1 gap-4">
                  <div className="p-5 rounded-2xl border border-neo-border bg-neo-surface flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-neo-primary/10 flex items-center justify-center">
                        <Activity size={20} className="text-neo-primary" />
                      </div>
                      <div>
                        <h4 className="text-xs text-neo-text-dim">Connection</h4>
                        <p className="text-sm font-semibold text-neo-text">Real-time sync active</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 bg-emerald-500/15 text-emerald-300 rounded-lg text-xs font-medium">
                      Online
                    </span>
                  </div>

                  <div className="p-5 rounded-2xl border border-neo-border bg-neo-surface flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-neo-purple/10 flex items-center justify-center">
                        <Palette size={20} className="text-neo-purple" />
                      </div>
                      <div>
                        <h4 className="text-xs text-neo-text-dim">Appearance</h4>
                        <p className="text-sm font-semibold text-neo-text capitalize">{user?.defaultTheme || 'Default'} theme</p>
                      </div>
                    </div>
                    <button type="button" onClick={() => setView('chats')} className="p-2 hover:bg-neo-text/10 rounded-full transition-colors">
                      <ChevronRight size={18} className="text-neo-text-dim" />
                    </button>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setView('main')}
                    className="w-full py-3 bg-neo-surface border border-neo-border text-neo-text text-xs font-semibold rounded-xl hover:bg-neo-text/5 transition-colors"
                  >
                    Back to Settings
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

      </AnimatePresence>

      <ThemeSelector
        isOpen={isThemeModalOpen}
        onClose={() => setIsThemeModalOpen(false)}
        currentTheme={user?.defaultTheme || 'default'}
        onSelectTheme={(id, mode = 'full') => {
          updateSettings(getThemeSettingsPatch(id, mode, allThemes));
          setIsThemeModalOpen(false);
        }}
      />

      <PinLockModal
        isOpen={pinModal.open}
        mode={pinModal.mode}
        title={pinModal.mode === 'enter' && pinModal.onAfterVerify ? 'Disable App Lock' : undefined}
        subtitle={pinModal.mode === 'enter' && pinModal.onAfterVerify ? 'Verify your PIN to turn off App Lock' : undefined}
        storedHash={user?.pinLockHash || ''}
        userId={user?._id || ''}
        onClose={() => setPinModal({ open: false, mode: 'setup', onAfterVerify: null })}
        onVerified={async () => {
          const cb = pinModal.onAfterVerify;
          setPinModal({ open: false, mode: 'setup', onAfterVerify: null });
          if (typeof cb === 'function') {
            await cb();
          }
        }}
        onSavePin={async (nextHash) => {
          if (!nextHash) {
            await updateSettings({ pinLockHash: '', appLockEnabled: false, lockedChats: [] });
          } else if (pinModal.onAfterVerify === 'enable_app_lock') {
            await updateSettings({ pinLockHash: nextHash, appLockEnabled: true });
          } else {
            await updateSettings({ pinLockHash: nextHash });
          }
          setPinModal({ open: false, mode: 'setup', onAfterVerify: null });
        }}
      />
    </motion.div>
  );
};

export default SettingsDrawer;
