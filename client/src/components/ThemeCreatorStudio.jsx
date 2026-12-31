import { useEffect, useRef, useState } from 'react';
import { Upload, Trash2, Check, Globe, Palette, Sun, Moon, Sparkles } from 'lucide-react';
import { useChat } from '../context/ChatContext';
import { starterColorPlates } from '../utils/themes';
import { uploadImageWithFallback } from '../utils/mediaUpload';

const COLOR_WELLS = [
  { key: 'primary', label: 'Primary Accent' },
  { key: 'secondary', label: 'Secondary Glow' },
  { key: 'bg', label: 'Background' },
  { key: 'surface', label: 'Card Surface' },
  { key: 'msgOwn', label: 'My Bubble' },
  { key: 'msgOther', label: 'Friend Bubble' }
];

const DEFAULT_DRAFT = {
  name: '',
  tagline: '',
  type: 'dark',
  bg: '#070a14',
  surface: '#0f1629',
  primary: '#00e5ff',
  secondary: '#a855f7',
  msgOwn: '#1d4ed8',
  msgOther: '#161f3b',
  text: '#f1f5f9',
  bgImage: ''
};

/**
 * Studio allowing each user to design and publish up to 1 custom theme
 * (color plates + optional backdrop) visible to all Cosmify users.
 */
const ThemeCreatorStudio = ({ onPublished }) => {
  const { user, myCommunityTheme, publishCommunityTheme, deleteCommunityTheme } = useChat();
  const fileInputRef = useRef(null);

  const [draft, setDraft] = useState(DEFAULT_DRAFT);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (!myCommunityTheme) return;
    setDraft({
      name: myCommunityTheme.name || '',
      tagline: myCommunityTheme.tagline || '',
      type: myCommunityTheme.type || 'dark',
      bg: myCommunityTheme.bg || '#070a14',
      surface: myCommunityTheme.surface || '#0f1629',
      primary: myCommunityTheme.primary || '#00e5ff',
      secondary: myCommunityTheme.secondary || '#a855f7',
      msgOwn: myCommunityTheme.msgOwn || '#1d4ed8',
      msgOther: myCommunityTheme.msgOther || '#161f3b',
      text: myCommunityTheme.text || '#f1f5f9',
      bgImage: myCommunityTheme.bgImage || ''
    });
  }, [myCommunityTheme]);

  const applyStarterPlate = (plate) => {
    setError('');
    setDraft((prev) => ({
      ...prev,
      type: plate.type,
      bg: plate.bg,
      surface: plate.surface,
      primary: plate.primary,
      secondary: plate.secondary,
      msgOwn: plate.msgOwn,
      msgOther: plate.msgOther,
      text: plate.text
    }));
  };

  const handleToggleMode = (modeType) => {
    setDraft((prev) => ({
      ...prev,
      type: modeType,
      text: modeType === 'light' ? '#0f172a' : '#f8fafc'
    }));
  };

  const handleImagePick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose a JPG, PNG, or WebP image.');
      return;
    }

    setError('');
    setUploadingBg(true);
    setUploadProgress(15);
    try {
      const uid = user?._id || 'creator';
      const url = await uploadImageWithFallback(
        file,
        `communityThemes/${uid}_${Date.now()}.jpg`,
        setUploadProgress
      );
      setDraft((prev) => ({ ...prev, bgImage: url }));
    } catch (err) {
      setError(err?.message || 'Could not process background image.');
    } finally {
      setUploadingBg(false);
      setUploadProgress(0);
    }
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');

    if (!draft.name.trim()) {
      setError('Give your theme a name before publishing.');
      return;
    }

    setSaving(true);
    try {
      await publishCommunityTheme(draft, { applyImmediately: true });
      setStatusMsg(myCommunityTheme ? 'Updated your published theme!' : 'Published! Now available to all Cosmify users.');
      onPublished?.();
    } catch (err) {
      setError(err?.message || 'Could not publish theme.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setError('');
    setStatusMsg('');
    setDeleting(true);
    try {
      await deleteCommunityTheme();
      setDraft(DEFAULT_DRAFT);
      setStatusMsg('Removed your published theme. You can create a new one anytime.');
    } catch (err) {
      setError(err?.message || 'Could not remove theme.');
    } finally {
      setDeleting(false);
    }
  };

  const previewBgStyle = draft.bgImage
    ? { backgroundImage: `url("${draft.bgImage}")`, backgroundSize: 'cover', backgroundPosition: 'center top' }
    : {
        background: `radial-gradient(circle at 22% 20%, ${draft.primary}55, transparent 52%), radial-gradient(circle at 82% 80%, ${draft.secondary}44, transparent 54%), linear-gradient(145deg, ${draft.surface} 0%, ${draft.bg} 100%)`
      };

  return (
    <form onSubmit={handlePublish} className="space-y-4">
      {/* One-Theme Quota Banner */}
      <div className="p-3.5 rounded-2xl bg-neo-surface border border-neo-border flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-neo-primary/15 border border-neo-primary/40 flex items-center justify-center text-neo-primary flex-shrink-0">
            <Globe size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-black uppercase tracking-wider text-neo-text flex items-center gap-1.5">
              {myCommunityTheme ? '1 / 1 Published Live' : '0 / 1 Published · Creator Slot'}
            </p>
            <p className="text-[11px] text-neo-text-dim truncate">
              {myCommunityTheme
                ? 'Everyone can use your theme. Update or delete it to swap.'
                : 'Each user can publish 1 custom theme for all Cosmify users.'}
            </p>
          </div>
        </div>
        {myCommunityTheme && (
          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-400 hover:bg-rose-500 hover:text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 flex-shrink-0 transition-colors disabled:opacity-50"
          >
            <Trash2 size={12} />
            <span>{deleting ? 'Removing' : 'Delete'}</span>
          </button>
        )}
      </div>

      {/* Live Preview Card */}
      <div
        className="relative rounded-3xl overflow-hidden p-4 border border-white/15 min-h-[132px] flex flex-col justify-between shadow-lg"
        style={previewBgStyle}
      >
        {draft.bgImage && (
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/45 to-black/55 pointer-events-none" />
        )}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p
              className="text-sm font-black tracking-tight truncate"
              style={{ color: draft.bgImage ? '#ffffff' : draft.text }}
            >
              {draft.name.trim() || 'Your Custom Theme'}
            </p>
            <p
              className="text-[10px] font-medium truncate opacity-85"
              style={{ color: draft.bgImage ? '#e2e8f0' : draft.text }}
            >
              {draft.tagline.trim() || `Custom Palette · by ${user?.username || 'You'}`}
            </p>
          </div>
          <span
            className="px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider flex-shrink-0"
            style={{ background: draft.primary, color: '#050814' }}
          >
            Live Preview
          </span>
        </div>

        <div className="relative z-10 mt-3 space-y-1.5">
          <div className="flex justify-start">
            <span
              className="px-2.5 py-1 rounded-xl rounded-bl-sm text-[10px] font-semibold border border-black/15"
              style={{ background: draft.msgOther, color: draft.text }}
            >
              Hey! Loving this palette!
            </span>
          </div>
          <div className="flex justify-end">
            <span
              className="px-2.5 py-1 rounded-xl rounded-br-sm text-[10px] font-semibold shadow-sm"
              style={{
                background: draft.msgOwn,
                color: draft.type === 'light' ? draft.text : '#ffffff',
                borderLeft: `3px solid ${draft.primary}`
              }}
            >
              Published for all! ✨
            </span>
          </div>
        </div>
      </div>

      {/* Name & Tagline */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[10px] font-black uppercase tracking-widest text-neo-text-dim mb-1.5">
            Theme Name *
          </label>
          <input
            type="text"
            maxLength={30}
            value={draft.name}
            onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
            placeholder="e.g. Midnight Emerald"
            className="w-full px-3.5 py-2.5 rounded-2xl bg-neo-bg/80 border border-neo-border text-xs font-semibold text-neo-text focus:outline-none focus:border-neo-primary"
          />
        </div>
        <div>
          <label className="block text-[10px] font-black uppercase tracking-widest text-neo-text-dim mb-1.5">
            Tagline (Optional)
          </label>
          <input
            type="text"
            maxLength={50}
            value={draft.tagline}
            onChange={(e) => setDraft((p) => ({ ...p, tagline: e.target.value }))}
            placeholder="e.g. Neon Glow · Custom Vibe"
            className="w-full px-3.5 py-2.5 rounded-2xl bg-neo-bg/80 border border-neo-border text-xs font-semibold text-neo-text focus:outline-none focus:border-neo-primary"
          />
        </div>
      </div>

      {/* Quick Starter Color Plates */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-black uppercase tracking-widest text-neo-text-dim flex items-center gap-1.5">
            <Palette size={12} className="text-neo-primary" /> Starter Color Plates
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleToggleMode('dark')}
              className={`px-2 py-0.5 rounded-full text-[9px] font-bold border flex items-center gap-1 ${
                draft.type === 'dark'
                  ? 'bg-neo-primary text-black border-neo-primary'
                  : 'bg-neo-surface text-neo-text-dim border-neo-border'
              }`}
            >
              <Moon size={10} /> Dark Text Contrast
            </button>
            <button
              type="button"
              onClick={() => handleToggleMode('light')}
              className={`px-2 py-0.5 rounded-full text-[9px] font-bold border flex items-center gap-1 ${
                draft.type === 'light'
                  ? 'bg-neo-primary text-black border-neo-primary'
                  : 'bg-neo-surface text-neo-text-dim border-neo-border'
              }`}
            >
              <Sun size={10} /> Light Mode
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {starterColorPlates.map((plate) => (
            <button
              key={plate.id}
              type="button"
              onClick={() => applyStarterPlate(plate)}
              className="p-2 rounded-2xl bg-neo-surface border border-neo-border hover:border-neo-primary/60 flex items-center gap-2 text-left transition-all"
            >
              <div className="flex -space-x-1.5 flex-shrink-0">
                <span className="w-4 h-4 rounded-full border border-white/25" style={{ background: plate.bg }} />
                <span className="w-4 h-4 rounded-full border border-white/25" style={{ background: plate.primary }} />
                <span className="w-4 h-4 rounded-full border border-white/25" style={{ background: plate.msgOwn }} />
              </div>
              <span className="text-[11px] font-bold text-neo-text truncate">{plate.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Individual Custom Color Pickers */}
      <div className="space-y-2">
        <span className="block text-[10px] font-black uppercase tracking-widest text-neo-text-dim">
          Customize Color Plates
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {COLOR_WELLS.map((well) => (
            <label
              key={well.key}
              className="flex items-center gap-2.5 p-2 rounded-2xl bg-neo-bg/70 border border-neo-border hover:border-neo-primary/50 cursor-pointer"
            >
              <input
                type="color"
                value={draft[well.key]}
                onChange={(e) => setDraft((p) => ({ ...p, [well.key]: e.target.value }))}
                className="w-7 h-7 rounded-xl border-0 bg-transparent cursor-pointer p-0 flex-shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-neo-text truncate">{well.label}</p>
                <p className="text-[9px] font-mono text-neo-text-dim uppercase">{draft[well.key]}</p>
              </div>
            </label>
          ))}
        </div>
      </div>

      {/* Optional Background Photo */}
      <div className="p-3 rounded-2xl bg-neo-surface border border-neo-border flex items-center justify-between gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleImagePick}
        />
        <div className="min-w-0">
          <p className="text-xs font-bold text-neo-text truncate">
            Background Photo (Optional)
          </p>
          <p className="text-[10px] text-neo-text-dim truncate">
            {draft.bgImage ? 'Custom wallpaper attached to your theme' : 'Leave empty for pure color-plate theme'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {draft.bgImage && (
            <button
              type="button"
              onClick={() => setDraft((p) => ({ ...p, bgImage: '' }))}
              className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 text-rose-400 text-[10px] font-black uppercase"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            disabled={uploadingBg}
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 rounded-xl bg-neo-bg border border-neo-border hover:border-neo-primary text-neo-text text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 disabled:opacity-50"
          >
            <Upload size={12} />
            <span>{uploadingBg ? `${uploadProgress}%` : draft.bgImage ? 'Change' : 'Upload'}</span>
          </button>
        </div>
      </div>

      {error && (
        <p className="text-xs font-bold text-rose-400 px-1">{error}</p>
      )}
      {statusMsg && (
        <p className="text-xs font-bold text-emerald-400 px-1 flex items-center gap-1.5">
          <Check size={14} /> {statusMsg}
        </p>
      )}

      <button
        type="submit"
        disabled={saving || uploadingBg}
        className="w-full py-3.5 rounded-2xl bg-neo-primary text-black text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg hover:brightness-110 active:scale-[0.99] transition-all disabled:opacity-50"
      >
        <Sparkles size={15} />
        <span>
          {saving
            ? 'Publishing...'
            : myCommunityTheme
              ? 'Update My Published Theme'
              : 'Publish Theme to All Users'}
        </span>
      </button>
    </form>
  );
};

export default ThemeCreatorStudio;
