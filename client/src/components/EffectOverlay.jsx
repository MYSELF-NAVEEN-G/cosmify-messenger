import { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const EFFECT_ITEMS = {
  confetti: ['🎉', '✨', '🎊', '⭐', '💫', '🟦', '🟥', '🟨'],
  hearts: ['❤️', '💖', '💘', '💕', '✨', '💓'],
  lightning: ['⚡', '💥', '✨', '🔋', '🌟'],
  fire: ['🔥', '☄️', '✨', '🧡', '💥']
};

const EffectOverlay = ({ activeEffect }) => {
  const particles = useMemo(() => {
    if (!activeEffect) return [];
    const pool = EFFECT_ITEMS[activeEffect.type] || EFFECT_ITEMS.confetti;
    return Array.from({ length: 26 }, (_, idx) => {
      const seed = (idx * 37 + (activeEffect.key % 97)) % 100;
      const seed2 = (idx * 53 + (activeEffect.key % 41)) % 100;
      return {
        id: `${activeEffect.key}-${idx}`,
        emoji: pool[idx % pool.length],
        left: `${4 + (seed % 92)}%`,
        delay: (idx % 6) * 0.08,
        duration: 1.5 + (seed2 % 12) * 0.09,
        drift: ((seed % 30) - 15) * 4,
        scale: 0.85 + (seed2 % 5) * 0.14
      };
    });
  }, [activeEffect]);

  const isRising = activeEffect?.type === 'hearts' || activeEffect?.type === 'fire';

  return (
    <AnimatePresence>
      {activeEffect && (
        <div
          key={activeEffect.key}
          className="fixed inset-0 z-[200] pointer-events-none overflow-hidden"
        >
          {particles.map((p) => (
            <motion.span
              key={p.id}
              initial={{
                y: isRising ? '105vh' : '-8vh',
                x: 0,
                opacity: 0,
                scale: p.scale,
                rotate: 0
              }}
              animate={{
                y: isRising ? '-12vh' : '108vh',
                x: p.drift,
                opacity: [0, 1, 1, 0],
                rotate: isRising ? [0, -25, 25] : [0, 180, 360]
              }}
              transition={{
                duration: p.duration,
                delay: p.delay,
                ease: 'easeOut'
              }}
              style={{ left: p.left }}
              className="absolute text-2xl md:text-3xl select-none drop-shadow-lg"
            >
              {p.emoji}
            </motion.span>
          ))}
        </div>
      )}
    </AnimatePresence>
  );
};

export default EffectOverlay;
