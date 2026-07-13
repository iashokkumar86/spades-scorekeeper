// Popular preset avatars via DiceBear (free, no key needed)
const SEEDS = [
  'Felix', 'Luna', 'Max', 'Coco', 'Rocky', 'Nala',
  'Simba', 'Zoe', 'Milo', 'Bandit', 'Pepper', 'Aneka',
  'Shadow', 'Ginger', 'Ace', 'Ruby',
];

export const AVATARS = SEEDS.map(
  (seed) => `https://api.dicebear.com/7.x/adventurer/svg?seed=${seed}&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf`
);

export function randomAvatar() {
  return AVATARS[Math.floor(Math.random() * AVATARS.length)];
}
