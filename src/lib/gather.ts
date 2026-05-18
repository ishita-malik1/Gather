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
  venue?: string;
  address?: string;
  price_per_person?: string;
  tip?: string;
}

export const FALLBACK_EVENTS: EventIdea[] = [
  { name: "Sunset Picnic in Prospect Park", emoji: "🧺", area: "Park Slope, Brooklyn", venue: "Long Meadow, Prospect Park", address: "Prospect Park West & 9th St entrance, Brooklyn, NY", price_per_person: "$10–$20 (BYO snacks)", vibe_tags: ["🌿 Outdoors", "💸 Budget-friendly"], description: "Meet at the 9th St entrance, grab spreads from Union Market on the way in, and post up on Long Meadow with a blanket as the sun drops behind the trees.", tip: "Bring a blanket — the lawn fills up fast on weekends." },
  { name: "Hands-on Pottery Wheel Class", emoji: "🏺", area: "Williamsburg, Brooklyn", venue: "BKLYN CLAY", address: "210 Cook St, Brooklyn, NY 11206", price_per_person: "$65 intro class", vibe_tags: ["🎨 Creative", "👐 Hands-on"], description: "Two-hour beginner wheel session where everyone walks out with a (probably wonky) mug. Instructor-led, aprons provided, no experience needed.", tip: "Wear clothes you don't mind getting muddy." },
  { name: "Live Jazz Brunch at Minton's", emoji: "🎷", area: "Harlem, NYC", venue: "Minton's Playhouse", address: "206 W 118th St, New York, NY 10026", price_per_person: "$45–$65 with one cocktail", vibe_tags: ["🎶 Live music", "🍳 Food"], description: "Historic Harlem jazz room running a Sunday brunch set with shrimp & grits, bottomless mimosas, and a tight live trio from 11:30am.", tip: "Reservations required — book at least a week ahead." },
  { name: "Brooklyn Museum + Botanic Garden Combo", emoji: "🖼️", area: "Crown Heights, Brooklyn", venue: "Brooklyn Museum", address: "200 Eastern Pkwy, Brooklyn, NY 11238", price_per_person: "$25 museum + $18 garden", vibe_tags: ["🎨 Art", "💸 Mid-range"], description: "Wander the African art wing, grab coffee at The Counter, then cross the plaza for an afternoon walk through the cherry esplanade next door.", tip: "First Saturdays are free admission with extended hours." },
  { name: "Board Games & Bites at Hex & Co.", emoji: "🎲", area: "Upper West Side, NYC", venue: "Hex & Co.", address: "2911 Broadway, New York, NY 10025", price_per_person: "$10 cover + food/drinks", vibe_tags: ["🎮 Games", "☕ Casual"], description: "A 1000+ game library, full bar, and pizza/sandwich menu. Staff 'game gurus' will teach you something new in five minutes if you're stuck.", tip: "Grab a table near the back — it's quieter for strategy games." },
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
