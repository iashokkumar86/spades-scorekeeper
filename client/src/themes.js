// Theme pools for team name suggestions
export const THEMES = {
  Superheroes: [
    'The Avengers', 'Justice League', 'X-Men', 'Web Slingers', 'Dark Knights',
    'Thunder Gods', 'Iron Legion', 'Wakanda Forever', 'Gamma Smashers', 'Mystic Arts',
  ],
  Animals: [
    'Roaring Lions', 'Sly Foxes', 'Night Owls', 'Wolf Pack', 'Grizzly Bears',
    'Cobra Kings', 'Eagle Eyes', 'Honey Badgers', 'Raging Bulls', 'Black Panthers',
  ],
  Movies: [
    'The Godfathers', 'Jedi Masters', 'Ring Bearers', 'Ghostbusters', 'Time Travelers',
    'Dream Weavers', 'Matrix Runners', 'Rocky Balboas', 'Top Guns', 'Jurassic Squad',
  ],
  Cricket: [
    'Boundary Blasters', 'Yorker Kings', 'Googly Gang', 'Sixer Squad', 'Cover Drivers',
    'Silly Points', 'Night Watchmen', 'Doosra Dons', 'Hat-trick Heroes', 'Slog Sweepers',
  ],
  Space: [
    'Rocket Riders', 'Nebula Knights', 'Solar Flares', 'Black Holes', 'Astro Aces',
    'Comet Chasers', 'Martian Marauders', 'Galaxy Guardians', 'Supernovas', 'Lunar Legends',
  ],
  'Food & Drinks': [
    'Spicy Tacos', 'Nacho Average Team', 'The Breakfast Club', 'Curry Crushers', 'Pizza Sharks',
    'Espresso Shots', 'Sushi Squad', 'Butter Chickens', 'Donut Worry', 'Waffle Warriors',
  ],
  Mythology: [
    'Zeus Squad', 'Odin\'s Ravens', 'Titan Slayers', 'Phoenix Rising', 'Kraken Krew',
    'Valkyrie Vanguard', 'Medusa\'s Gaze', 'Hydra Heads', 'Sphinx Riddlers', 'Minotaur Maze',
  ],
  'Card Sharks': [
    'Ace Chasers', 'Royal Flush', 'Trump Tight', 'The Bag Ladies', 'Nil Bidders',
    'Spade Slayers', 'Joker\'s Wild', 'Full House', 'The Renegers', 'Trick Masters',
  ],
};

export const THEME_NAMES = Object.keys(THEMES);
export const CUSTOM_THEME = 'Custom…';

const ADJECTIVES = [
  'Mighty', 'Royal', 'Blazing', 'Golden', 'Fearless', 'Electric',
  'Savage', 'Cosmic', 'Turbo', 'Legendary', 'Wild', 'Epic',
];
const PATTERNS = [
  (t, a) => `The ${a} ${t}`,
  (t, a) => `${a} ${t}`,
  (t) => `${t} Squad`,
  (t) => `${t} Dynasty`,
  (t) => `${t} Legends`,
  (t) => `${t} Warriors`,
  (t, a) => `${a} ${t} Crew`,
  (t) => `Team ${t}`,
];

function generateFromCustomTheme(theme, count) {
  const word = theme.trim().replace(/^\w/, (c) => c.toUpperCase());
  const combos = [];
  for (const pattern of PATTERNS) {
    for (const adj of ADJECTIVES) {
      combos.push(pattern(word, adj));
    }
  }
  const unique = [...new Set(combos)];
  const picks = [];
  while (picks.length < count && unique.length > 0) {
    picks.push(unique.splice(Math.floor(Math.random() * unique.length), 1)[0]);
  }
  return picks;
}

/** Pick `count` unique random names from a preset pool or generate from a custom theme. */
export function suggestNames(theme, count) {
  if (!THEMES[theme]) return generateFromCustomTheme(theme || 'Spades', count);
  const pool = [...THEMES[theme]];
  const picks = [];
  while (picks.length < count && pool.length > 0) {
    picks.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  // fallback if more teams than pool names
  while (picks.length < count) picks.push(`${theme} Team ${picks.length + 1}`);
  return picks;
}
