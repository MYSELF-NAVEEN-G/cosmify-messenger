import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Upload, Check, Trash2, Image as ImageIcon } from 'lucide-react';
import { wallpapers } from '../utils/themes';
import { uploadImageWithFallback } from '../utils/mediaUpload';

/**
 * Shared chat wallpaper selector supporting preset patterns and custom uploaded photos.
 */
const WallpaperPicker = ({ user, updateSettings }) => {
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');

  const activeWallpaper = user?.chatWallpaper || 'auto';
  const customImage = user?.chatWallpaperImage || '';
  const dimLevel = user?.chatWallpaperDim || 'medium';

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a valid image file (JPG, PNG, WebP).');
      return;
    }

    setUploadError('');
    setUploading(true);
    setProgress(15);

    try {
      const safeUid = user?._id || 'user';
      const url = await uploadImageWithFallback(
        file,
        `wallpapers/${safeUid}_${Date.now()}.jpg`,
        setProgress
      );
      await updateSettings({
        chatWallpaper: 'custom',
        chatWallpaperImage: url
      });
    } catch (err) {
      console.error('Wallpaper upload failed:', err);
      setUploadError(err?.message || 'Could not upload wallpaper image.');
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const handleRemoveCustom = async (e) => {
    e.stopPropagation();
    await updateSettings({
      chatWallpaperImage: '',
      ...(activeWallpaper === 'custom' ? { chatWallpaper: 'auto' } : {})
    });
  };

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Upload Custom Wallpaper Banner */}
      <div className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-neo-surface border border-neo-border">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-neo-primary/15 border border-neo-primary/40 flex items-center justify-center text-neo-primary flex-shrink-0">
            <ImageIcon size={17} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-neo-text truncate">Custom Photo Wallpaper</p>
            <p className="text-[10px] text-neo-text-dim truncate">
              Upload any image from your phone or PC
            </p>
          </div>
        </div>

        <motion.button
          type="button"
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.94 }}
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="px-3 py-1.5 rounded-xl bg-neo-primary text-black text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 flex-shrink-0 disabled:opacity-50 shadow"
        >
          <Upload size={12} />
          <span>{uploading ? `${progress}%` : customImage ? 'Change' : 'Upload'}</span>
        </motion.button>
      </div>

      {uploadError && (
        <p className="text-[11px] font-semibold text-rose-400 px-1">{uploadError}</p>
      )}

      {/* Dim Overlay Control when Custom Photo is Active */}
      {customImage && activeWallpaper === 'custom' && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-neo-surface/70 border border-neo-border">
          <span className="text-[10px] font-black uppercase tracking-wider text-neo-text-dim">
            Photo Dim
          </span>
          <div className="flex items-center gap-1.5">
            {[
              { id: 'light', label: 'Soft' },
              { id: 'medium', label: 'Balanced' },
              { id: 'dark', label: 'Dark' }
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateSettings({ chatWallpaperDim: opt.id })}
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                  dimLevel === opt.id
                    ? 'bg-neo-primary text-black border-neo-primary'
                    : 'bg-neo-bg/60 text-neo-text-dim border-neo-border hover:text-neo-text'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Wallpaper Grid */}
      <div className="grid grid-cols-3 gap-2.5">
        {customImage && (
          <motion.div
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => updateSettings({ chatWallpaper: 'custom' })}
            className={`relative cursor-pointer p-2 rounded-2xl border text-left transition-colors ${
              activeWallpaper === 'custom'
                ? 'border-neo-primary bg-neo-primary/15'
                : 'border-neo-border bg-neo-surface hover:border-neo-primary/50'
            }`}
          >
            <div className="relative h-12 rounded-xl mb-1.5 border border-neo-border overflow-hidden bg-black">
              <img src={customImage} alt="Custom wallpaper" className="w-full h-full object-cover" />
              {activeWallpaper === 'custom' && (
                <span className="absolute top-1 left-1 w-4 h-4 rounded-full bg-neo-primary text-black flex items-center justify-center shadow">
                  <Check size={10} />
                </span>
              )}
              <button
                type="button"
                onClick={handleRemoveCustom}
                title="Remove custom wallpaper"
                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 hover:bg-rose-500 text-white flex items-center justify-center transition-colors"
              >
                <Trash2 size={10} />
              </button>
            </div>
            <p className="text-[10px] font-bold text-neo-text truncate">My Photo</p>
          </motion.div>
        )}

        {wallpapers.map((wp) => {
          const isSelected = activeWallpaper === wp.id;
          return (
            <motion.button
              key={wp.id}
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => updateSettings({ chatWallpaper: wp.id })}
              className={`relative p-2 rounded-2xl border text-left transition-colors ${
                isSelected
                  ? 'border-neo-primary bg-neo-primary/15'
                  : 'border-neo-border bg-neo-surface hover:border-neo-primary/50'
              }`}
            >
              <div
                className="relative h-12 rounded-xl mb-1.5 border border-neo-border"
                style={{ background: wp.preview }}
              >
                {isSelected && (
                  <span className="absolute top-1 left-1 w-4 h-4 rounded-full bg-neo-primary text-black flex items-center justify-center shadow">
                    <Check size={10} />
                  </span>
                )}
              </div>
              <p className="text-[10px] font-bold text-neo-text truncate">{wp.name}</p>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};

export default WallpaperPicker;
