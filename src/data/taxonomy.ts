// Shared enums. Kept out of content.config.ts, which imports Node-only loaders that must not reach page bundles.
export const CATEGORIES = ['zabava', 'kultura', 'izobrazevanje', 'sport', 'socialno', 'potovanja'] as const;
export type Category = (typeof CATEGORIES)[number];

export const STICKER_COLORS = ['red', 'pink', 'yellow', 'blue', 'green'] as const;
export type StickerColor = (typeof STICKER_COLORS)[number];
