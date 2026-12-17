import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Image as ImageIcon, Type, Send, Trash2, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { storyBackgrounds } from '../utils/themes';
import { uploadImageWithFallback } from '../utils/mediaUpload';

const formatTimeAgo = (ms) => {
  if (!ms) return 'Just now';
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  return `${hrs}h ago`;
};

const StoryModal = ({
  isOpen,
  mode = 'view', // 'create' | 'view'
  stories = [], // [{ owner, story, chat }]
  initialIndex = 0,
  currentUserId,
  onClose,
  onSaveStory,
  onDeleteStory,
  onReplyToStory
}) => {
  const [storyType, setStoryType] = useState('text');
  const [textValue, setTextValue] = useState('');
  const [selectedBg, setSelectedBg] = useState(storyBackgrounds[0]);
  const [imagePreview, setImagePreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState('');

  // Viewer state
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [progress, setProgress] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [isPaused, setIsPaused] = useState(false);
  const fileRef = useRef();

  useEffect(() => {
    if (isOpen) {
      setActiveIndex(initialIndex);
      setProgress(0);
      setReplyText('');
      setUploadError('');
      if (mode === 'create') {
        setTextValue('');
        setImagePreview(null);
        setStoryType('text');
      }
    }
  }, [isOpen, initialIndex, mode]);

  // Auto-advance timer in view mode
  useEffect(() => {
    if (!isOpen || mode !== 'view' || stories.length === 0 || isPaused) return;

    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          if (activeIndex < stories.length - 1) {
            setActiveIndex((idx) => idx + 1);
            return 0;
          }
          onClose();
          return 100;
        }
        return prev + 2;
      });
    }, 110);

    return () => clearInterval(interval);
  }, [isOpen, mode, stories.length, activeIndex, isPaused, onClose]);

  const handleImagePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a valid image.');
      return;
    }
    try {
      setSaving(true);
      const url = await uploadImageWithFallback(file, `stories/${currentUserId}_${Date.now()}`);
      setImagePreview(url);
      setStoryType('image');
    } catch (err) {
      setUploadError(err.message || 'Could not process image.');
    } finally {
      setSaving(false);
    }
    e.target.value = '';
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    if (storyType === 'text' && !textValue.trim()) return;
    if (storyType === 'image' && !imagePreview) return;

    setSaving(true);
    try {
      const now = Date.now();
      await onSaveStory({
        id: `story_${now}`,
        type: storyType,
        text: textValue.trim(),
        image: storyType === 'image' ? imagePreview : '',
        bgGradient: selectedBg.gradient,
        createdAtMs: now,
        expiresAtMs: now + 24 * 60 * 60 * 1000
      });
      onClose();
    } catch (err) {
      setUploadError(err.message || 'Failed to publish status.');
    } finally {
      setSaving(false);
    }
  };

  const activeItem = stories[activeIndex];
  const isOwnStory = activeItem?.owner?._id === currentUserId;

  const handleSendReply = (customText) => {
    const finalReply = (customText ?? replyText).trim();
    if (!finalReply || !activeItem) return;
    onReplyToStory?.(activeItem, finalReply);
    setReplyText('');
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-0 md:p-6 bg-black/95 backdrop-blur-xl">
          {mode === 'create' ? (
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 16 }}
              className="relative w-full h-full md:h-auto md:max-h-[90dvh] md:max-w-md bg-neo-surface md:rounded-[32px] border border-neo-border shadow-2xl flex flex-col overflow-hidden"
            >
              {/* Header */}
              <div className="px-5 py-4 flex items-center justify-between border-b border-neo-border bg-neo-surface">
                <div className="flex items-center gap-2.5">
                  <Sparkles size={18} className="text-neo-primary" />
                  <h3 className="text-base font-black uppercase italic tracking-tight text-neo-text">
                    Post 24h Status
                  </h3>
                </div>
                <button type="button" onClick={onClose} className="neo-btn-icon !p-2">
                  <X size={20} />
                </button>
              </div>

              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-2 p-3 border-b border-neo-border bg-neo-bg/40">
                <button
                  type="button"
                  onClick={() => setStoryType('text')}
                  className={`py-2 rounded-2xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${
                    storyType === 'text' ? 'bg-neo-primary text-black' : 'bg-neo-surface text-neo-text-dim'
                  }`}
                >
                  <Type size={15} /> Text Card
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className={`py-2 rounded-2xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${
                    storyType === 'image' ? 'bg-neo-primary text-black' : 'bg-neo-surface text-neo-text-dim'
                  }`}
                >
                  <ImageIcon size={15} /> Photo
                </button>
                <input
                  type="file"
                  ref={fileRef}
                  accept="image/*"
                  onChange={handleImagePick}
                  className="hidden"
                />
              </div>

              {/* Live Canvas */}
              <form onSubmit={handlePublish} className="flex-1 flex flex-col min-h-0">
                <div
                  className="flex-1 min-h-[260px] flex flex-col items-center justify-center p-6 relative overflow-hidden"
                  style={{ background: storyType === 'image' ? '#050505' : selectedBg.gradient }}
                >
                  {storyType === 'image' && imagePreview ? (
                    <img
                      src={imagePreview}
                      alt="Story preview"
                      className="max-h-[300px] w-auto object-contain rounded-2xl shadow-2xl"
                    />
                  ) : (
                    <textarea
                      value={textValue}
                      onChange={(e) => setTextValue(e.target.value)}
                      maxLength={220}
                      placeholder="Type a status update for your friends..."
                      rows={4}
                      autoFocus
                      className="w-full bg-transparent text-center text-white placeholder:text-white/60 text-xl font-bold outline-none resize-none drop-shadow-md"
                    />
                  )}
                </div>

                {storyType === 'image' && (
                  <div className="px-4 py-2.5 border-t border-neo-border bg-neo-bg/60">
                    <input
                      type="text"
                      value={textValue}
                      onChange={(e) => setTextValue(e.target.value)}
                      maxLength={140}
                      placeholder="Add a caption (optional)..."
                      className="w-full bg-neo-surface border border-neo-border rounded-xl px-3.5 py-2 text-sm text-neo-text outline-none focus:border-neo-primary"
                    />
                  </div>
                )}

                {storyType === 'text' && (
                  <div className="px-4 py-3 flex items-center gap-2 overflow-x-auto no-scrollbar border-t border-neo-border bg-neo-bg/50">
                    {storyBackgrounds.map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => setSelectedBg(bg)}
                        title={bg.label}
                        className={`w-9 h-9 rounded-full flex-shrink-0 border-2 transition-transform ${
                          selectedBg.id === bg.id ? 'border-white scale-110' : 'border-transparent opacity-75'
                        }`}
                        style={{ background: bg.gradient }}
                      />
                    ))}
                  </div>
                )}

                {uploadError && (
                  <p className="px-4 py-1.5 text-xs text-neo-pink font-semibold text-center">{uploadError}</p>
                )}

                <div className="p-4 border-t border-neo-border bg-neo-surface flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={saving || (storyType === 'text' ? !textValue.trim() : !imagePreview)}
                    className="flex-1 py-3 rounded-2xl bg-neo-primary text-black font-black uppercase tracking-wider text-xs flex items-center justify-center gap-2 disabled:opacity-40 shadow-lg shadow-neo-primary/25"
                  >
                    <Send size={15} /> {saving ? 'Publishing...' : 'Share Status'}
                  </button>
                </div>
              </form>
            </motion.div>
          ) : activeItem ? (
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onMouseDown={() => setIsPaused(true)}
              onMouseUp={() => setIsPaused(false)}
              onTouchStart={() => setIsPaused(true)}
              onTouchEnd={() => setIsPaused(false)}
              className="relative w-full h-full md:h-[85dvh] md:max-w-md md:rounded-[32px] overflow-hidden flex flex-col border border-white/10 shadow-2xl"
              style={{
                background:
                  activeItem.story.type === 'image'
                    ? '#050505'
                    : activeItem.story.bgGradient || storyBackgrounds[0].gradient
              }}
            >
              {/* Progress Bars */}
              <div className="px-3 pt-3 flex items-center gap-1.5 relative z-20">
                {stories.map((item, idx) => (
                  <div key={item.owner._id} className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden">
                    <div
                      className="h-full bg-white transition-all duration-100"
                      style={{
                        width: idx < activeIndex ? '100%' : idx === activeIndex ? `${progress}%` : '0%'
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* Story Header */}
              <div className="px-4 py-3 flex items-center justify-between relative z-20 bg-gradient-to-b from-black/60 to-transparent">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={
                      activeItem.owner.avatar ||
                      `https://api.dicebear.com/7.x/avataaars/svg?seed=${activeItem.owner.username || 'user'}`
                    }
                    alt=""
                    className="w-10 h-10 rounded-full object-cover border-2 border-white/60"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">
                      {isOwnStory ? 'My Status' : activeItem.owner.username}
                    </p>
                    <p className="text-[11px] text-white/75">{formatTimeAgo(activeItem.story.createdAtMs)}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {isOwnStory && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteStory?.();
                        onClose();
                      }}
                      className="p-2 rounded-full text-white/80 hover:text-red-400 hover:bg-black/30"
                      title="Delete Status"
                    >
                      <Trash2 size={18} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="p-2 rounded-full text-white/80 hover:text-white hover:bg-black/30"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              {/* Navigation Arrows */}
              {activeIndex > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveIndex((i) => i - 1);
                    setProgress(0);
                  }}
                  className="absolute left-2 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-black/40 text-white hover:bg-black/70"
                >
                  <ChevronLeft size={20} />
                </button>
              )}
              {activeIndex < stories.length - 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveIndex((i) => i + 1);
                    setProgress(0);
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-black/40 text-white hover:bg-black/70"
                >
                  <ChevronRight size={20} />
                </button>
              )}

              {/* Story Body */}
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center relative z-10">
                {activeItem.story.type === 'image' && activeItem.story.image ? (
                  <>
                    <img
                      src={activeItem.story.image}
                      alt="Status"
                      className="max-h-[65dvh] w-auto object-contain rounded-2xl shadow-2xl"
                    />
                    {activeItem.story.text && (
                      <p className="mt-4 px-4 py-2 rounded-2xl bg-black/60 backdrop-blur-md text-white text-sm font-medium max-w-xs">
                        {activeItem.story.text}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-2xl font-black text-white leading-snug drop-shadow-lg break-words max-w-xs">
                    {activeItem.story.text}
                  </p>
                )}
              </div>

              {/* Quick Reply Footer (for other users' stories) */}
              {!isOwnStory && activeItem.chat && (
                <div
                  className="p-4 bg-gradient-to-t from-black/85 via-black/50 to-transparent space-y-2.5 relative z-20"
                  onMouseDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-center gap-3">
                    {['❤️', '🔥', '😂', '👏', '😮'].map((emo) => (
                      <button
                        key={emo}
                        type="button"
                        onClick={() => handleSendReply(emo)}
                        className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-lg flex items-center justify-center transition-transform active:scale-90"
                      >
                        {emo}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md border border-white/20 rounded-full px-4 py-2">
                    <input
                      type="text"
                      value={replyText}
                      onFocus={() => setIsPaused(true)}
                      onBlur={() => setIsPaused(false)}
                      onChange={(e) => setReplyText(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSendReply()}
                      placeholder={`Reply to ${activeItem.owner.username}...`}
                      className="flex-1 bg-transparent text-white placeholder:text-white/60 text-sm outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleSendReply()}
                      disabled={!replyText.trim()}
                      className="p-1.5 rounded-full bg-neo-primary text-black disabled:opacity-40"
                    >
                      <Send size={14} />
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          ) : null}
        </div>
      )}
    </AnimatePresence>
  );
};

export default StoryModal;
