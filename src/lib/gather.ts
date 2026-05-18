// Shared types for Gather
export type DayKey = "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";

export const DAYS: DayKey[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// 12 two-hour blocks: 0..11 -> start hour 0,2,4,...22
export const TIME_BLOCKS = Array.from({ length: 12 }, (_, i) => ({
  index: i,
  startHour: i * 2,
  label: formatBlockLabel(i * 2),
  timeOfDay: bucketOfDay(i * 2),
}));

function formatBlockLabel(h: number) {
  const fmt = (n: number) => {
    const period = n >= 12 ? "pm" : "am";
    const hr = n % 12 === 0 ? 12 : n % 12;
    return `${hr}${period}`;
  };
  return `${fmt(h)}–${fmt((h + 2) % 24)}`;
}

function bucketOfDay(h: number): "morning" | "afternoon" | "evening" | "night" {
  if (h >= 6 && h < 12) return "morning";
  if (h >= 12 && h < 17) return "afternoon";
  if (h >= 17 && h < 22) return "evening";
  return "night";
}

export interface SlotKey {
  day: DayKey;
  block: number; // 0..11
}

export const slotId = (day: DayKey, block: number) => `${day}-${block}`;

export interface EventIdea {
  name: string;
  emoji: string;
  area: string;
  vibe_tags: string[];
  description: string;
}

export const FALLBACK_EVENTS: EventIdea[] = [
  { name: "Prospect Park Picnic", emoji: "🧺", area: "Park Slope, Brooklyn", vibe_tags: ["🌿 Outdoors", "💸 Budget-friendly"], description: "Bring snacks, find a spot, do nothing productive." },
  { name: "Pottery Class", emoji: "🏺", area: "Williamsburg, Brooklyn", vibe_tags: ["🎨 Creative", "👐 Hands-on"], description: "Make something ugly together and call it art." },
  { name: "Jazz Brunch", emoji: "🎷", area: "Harlem, NYC", vibe_tags: ["🎶 Live music", "🍳 Food"], description: "Good eggs, better music, great company." },
  { name: "Brooklyn Museum", emoji: "🖼️", area: "Crown Heights, Brooklyn", vibe_tags: ["🎨 Art", "💸 Mid-range"], description: "Wander galleries and pretend to understand everything." },
  { name: "Board Game Cafe", emoji: "🎲", area: "Bushwick, Brooklyn", vibe_tags: ["🎮 Games", "☕ Casual"], description: "Pick a game, lose gracefully, order another round." },
];

export const INTERESTS = [
  "live music", "hiking", "art", "food", "board games",
  "sports", "nightlife", "wellness", "cinema", "comedy",
];

export const DIETARY_OPTIONS = [
  "vegetarian", "vegan", "halal", "no restrictions", "other",
];

export function budgetLabel(v: number): string {
  if (v <= 20) return "keeping it free";
  if (v <= 60) return "mid-range";
  if (v <= 100) return "splurge";
  return "treat ourselves";
}

export function quorumThreshold(roundNumber: number) {
  return roundNumber <= 2 ? 0.6 : 0.75;
}

// Generate a friendly invite code
export function generateInviteCode(): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}
