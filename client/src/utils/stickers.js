const makePackStickers = (packFolder, count) =>
  Array.from({ length: count }, (_, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    return `/stickers/${packFolder}/sticker-${num}.webp`;
  });

export const stickerPacks = [
  {
    id: 'pack-1',
    name: 'Pack 1',
    trayIcon: '/stickers/pack-1/tray.png',
    stickers: makePackStickers('pack-1', 60)
  },
  {
    id: 'pack-2',
    name: 'Pack 2',
    trayIcon: '/stickers/pack-2/tray.png',
    stickers: makePackStickers('pack-2', 60)
  },
  {
    id: 'pack-3',
    name: 'Pack 3',
    trayIcon: '/stickers/pack-3/tray.png',
    stickers: makePackStickers('pack-3', 60)
  },
  {
    id: 'pack-4',
    name: 'Pack 4',
    trayIcon: '/stickers/pack-4/tray.png',
    stickers: makePackStickers('pack-4', 60)
  },
  {
    id: 'pack-5',
    name: 'Pack 5',
    trayIcon: '/stickers/pack-5/tray.png',
    stickers: makePackStickers('pack-5', 60)
  },
  {
    id: 'pack-6',
    name: 'Pack 6',
    trayIcon: '/stickers/pack-6/tray.png',
    stickers: makePackStickers('pack-6', 60)
  },
  {
    id: 'pack-7',
    name: 'Pack 7',
    trayIcon: '/stickers/pack-7/tray.png',
    stickers: makePackStickers('pack-7', 60)
  },
  {
    id: 'pack-8',
    name: 'Pack 8',
    trayIcon: '/stickers/pack-8/tray.png',
    stickers: makePackStickers('pack-8', 60)
  }
];
