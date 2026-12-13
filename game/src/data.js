// Lantern Tide field guide: species, spots, gear and the day's weather.
// Every fish is drawn procedurally from its colours and pattern, so the
// logbook, the catch card and the fish on the line are always the same fish.

export const RARITIES = [
  { name: "Common", color: "#b9c9c2", stars: 1 },
  { name: "Uncommon", color: "#7fd6a4", stars: 2 },
  { name: "Rare", color: "#6fc3ff", stars: 3 },
  { name: "Epic", color: "#c99aff", stars: 4 },
  { name: "Legendary", color: "#ffd166", stars: 5 },
];

// spots: 0 Lantern Pier, 1 Reed Cove, 2 Deep Channel.
// depth: 0 shallow, 1 mid, 2 deep. hours: [from, to] the fish feeds best.
export const SPECIES = [
  { id: "sprat", name: "Silver Sprat", rarity: 0, spots: [0, 1], depth: 0, hours: [6, 19],
    kg: [0.08, 0.4], cm: [9, 18], base: 3, fight: 0.35, body: "#c7d8dc", belly: "#eef6f4",
    fin: "#8fb3ba", pattern: "stripe", blurb: "A bright handful that travels in gossiping schools." },
  { id: "perch", name: "Lantern Perch", rarity: 0, spots: [0, 1], depth: 1, hours: [7, 17],
    kg: [0.3, 1.1], cm: [18, 34], base: 7, fight: 0.55, body: "#d9a24a", belly: "#f6e3b4",
    fin: "#b06a2c", pattern: "bars", blurb: "Striped like the pier lamps it hunts beneath." },
  { id: "dace", name: "Reed Dace", rarity: 0, spots: [1], depth: 0, hours: [6, 15],
    kg: [0.15, 0.6], cm: [12, 24], base: 5, fight: 0.45, body: "#9db98a", belly: "#e8f0d8",
    fin: "#6d8a58", pattern: "speckle", blurb: "Lives its whole life between two reed stems." },
  { id: "bream", name: "Copper Bream", rarity: 1, spots: [0, 1], depth: 1, hours: [8, 18],
    kg: [0.8, 2.6], cm: [28, 48], base: 16, fight: 0.8, body: "#c47b4a", belly: "#f0c9a0",
    fin: "#8f4f28", pattern: "scales", blurb: "Broad, patient, and heavier than it looks." },
  { id: "trout", name: "Mist Trout", rarity: 1, spots: [1, 2], depth: 1, hours: [6, 11],
    kg: [0.6, 2.2], cm: [30, 55], base: 22, fight: 1.05, body: "#7fa8b8", belly: "#e6f0ee",
    fin: "#4d7384", pattern: "speckle", blurb: "Only rises while the morning mist still holds." },
  { id: "pike", name: "Reed Pike", rarity: 2, spots: [1], depth: 1, hours: [9, 16],
    kg: [1.8, 5.5], cm: [55, 95], base: 42, fight: 1.5, body: "#5d7d4f", belly: "#d8e4c2",
    fin: "#3c5630", pattern: "spots", blurb: "An ambush with fins. Watch the reeds, not the bobber." },
  { id: "catfish", name: "Mud Catfish", rarity: 1, spots: [0, 2], depth: 2, hours: [15, 19],
    kg: [2.0, 7.0], cm: [50, 105], base: 34, fight: 1.35, body: "#5c5a72", belly: "#b9b4c9",
    fin: "#3d3b52", pattern: "plain", blurb: "Whiskers first, opinions later. Pulls like a sunken log." },
  { id: "koi", name: "Ember Koi", rarity: 2, spots: [0], depth: 1, hours: [16, 19],
    kg: [1.2, 3.8], cm: [40, 72], base: 58, fight: 1.2, body: "#e8e2d4", belly: "#faf6ea",
    fin: "#d96f3c", pattern: "patches", blurb: "An escaped garden fish, now the pier's evening celebrity." },
  { id: "eel", name: "Glass Eel", rarity: 2, spots: [2], depth: 2, hours: [17, 19],
    kg: [0.4, 1.4], cm: [45, 90], base: 48, fight: 1.1, body: "#a8d8d0", belly: "#e2f4ef",
    fin: "#6fae9f", pattern: "stripe", blurb: "Half light, half ribbon. Slips the hook if you rush." },
  { id: "bass", name: "Channel Bass", rarity: 1, spots: [2, 0], depth: 2, hours: [7, 14],
    kg: [1.0, 3.4], cm: [35, 62], base: 28, fight: 1.25, body: "#6d8f6a", belly: "#e4ecd4",
    fin: "#47603f", pattern: "bars", blurb: "Holds in the current and dares you to move it." },
  { id: "sturgeon", name: "Old Sturgeon", rarity: 3, spots: [2], depth: 2, hours: [10, 18],
    kg: [6, 16], cm: [110, 180], base: 120, fight: 2.1, body: "#7b7f8c", belly: "#d5d7dc",
    fin: "#4c4f5c", pattern: "scales", blurb: "Older than the pier. The whole channel knows its name." },
  { id: "moonfish", name: "Moonfish", rarity: 3, spots: [0, 2], depth: 1, hours: [18, 19],
    kg: [0.9, 2.4], cm: [32, 54], base: 95, fight: 1.45, body: "#cfd8f2", belly: "#f4f6ff",
    fin: "#93a5d8", pattern: "spots", blurb: "Round as the rising moon, and just as punctual." },
  { id: "goldfin", name: "Goldfin Carp", rarity: 3, spots: [1, 0], depth: 1, hours: [12, 17],
    kg: [1.5, 4.5], cm: [42, 78], base: 88, fight: 1.4, body: "#e0b34e", belly: "#f8e7b8",
    fin: "#b57f24", pattern: "scales", blurb: "Every scale catches the light twice." },
  { id: "ghost", name: "Ghost Pike", rarity: 4, spots: [1], depth: 2, hours: [18, 19],
    kg: [3, 8], cm: [80, 130], base: 240, fight: 2.3, body: "#e8ecec", belly: "#ffffff",
    fin: "#b9c4c4", pattern: "spots", blurb: "Seen at dusk, believed at dawn, caught almost never." },
  { id: "lanternfish", name: "The Lanternfish", rarity: 4, spots: [2], depth: 2, hours: [18, 19],
    kg: [2, 5], cm: [60, 100], base: 320, fight: 2.5, body: "#2c4a63", belly: "#7fb0c9",
    fin: "#ffb84d", pattern: "glow", blurb: "Carries its own lamp into the deep channel. So should you." },
];

export const SPOTS = [
  { name: "Lantern Pier", short: "Pier", travel: 0, depthBias: 0,
    note: "Lamps, planks and gossiping sprats. Kind to beginners.",
    sky: ["#f7c98b", "#f2e3c2"], hill: "#5d7a6a", water: ["#2e7d8c", "#14505f"] },
  { name: "Reed Cove", short: "Cove", travel: 35, depthBias: 0,
    note: "Quiet reeds, ambush pike, and the morning trout.",
    sky: ["#cfe8d8", "#eef3d8"], hill: "#4c7355", water: ["#3d8f7a", "#1c5c50"] },
  { name: "Deep Channel", short: "Deep", travel: 55, depthBias: 1,
    note: "Cold, dark and honest. Big fish, long fights.",
    sky: ["#b9cfe8", "#e8e4d2"], hill: "#43586e", water: ["#27618c", "#0f3a5c"] },
];

// Four upgrade tracks, three tiers each. Effects are read by the fight and
// the bite table, so a purchase is felt on the very next cast.
export const GEAR = [
  { id: "rod", name: "Rod", icon: "rod", tiers: ["Bamboo Rod", "Split-Cane Rod", "Lanternwood Rod", "Master's Rod"],
    prices: [60, 140, 300], blurb: "Longer casts reach deeper water; reels gain faster." },
  { id: "line", name: "Line", icon: "line", tiers: ["Cotton Line", "Braided Line", "Silk-Core Line", "Ghostwire Line"],
    prices: [50, 120, 260], blurb: "A stronger line forgives a hotter tension meter." },
  { id: "lure", name: "Lure", icon: "lure", tiers: ["Bread Crumb", "Painted Spoon", "Glow Jig", "Moon Moth"],
    prices: [45, 110, 240], blurb: "Bites come sooner and rare fish notice you." },
  { id: "lamp", name: "Lamp", icon: "lamp", tiers: ["Candle Jar", "Pier Lantern", "Storm Lantern", "Moon Lantern"],
    prices: [40, 100, 220], blurb: "Dusk fish feed longer and fight a little fairer." },
];

export const WEATHERS = [
  { name: "Calm", bite: 1.0, rare: 1.0, glyph: "calm" },
  { name: "Breeze", bite: 1.15, rare: 1.1, glyph: "breeze" },
  { name: "Overcast", bite: 1.25, rare: 1.2, glyph: "cloud" },
  { name: "Light rain", bite: 1.4, rare: 1.35, glyph: "rain" },
  { name: "Golden hour", bite: 1.2, rare: 1.6, glyph: "gold" },
];

export const DAY_START = 6 * 60;   // 06:00, minutes after midnight
export const DAY_END = 19 * 60;    // 19:00, the lamps come on

export function speciesById(id) {
  return SPECIES.find((s) => s.id === id) || SPECIES[0];
}
