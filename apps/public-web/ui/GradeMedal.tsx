import type { Tier } from './trackerArenaCopy';

/** The colour of a letter and how much of the ring it fills, as the overlay of the program draws them. */
const TIERS: Record<Tier, { colour: string; share: number }> = {
  A: { colour: '#8ccf63', share: 0.78 },
  B: { colour: '#7cc0ff', share: 0.55 },
  E: { colour: '#f2564d', share: 0.14 },
};
const PLATE = '#0d0f12';
const RING = 2 * Math.PI * 34;

/** The grade over an offered card: a letter over its score. The best one is filled with the colour of its letter. */
export function GradeMedal({ tier, score, best }: { tier: Tier; score: number; best: boolean }) {
  const { colour, share } = TIERS[tier];
  return (
    <svg className="ta-medal" viewBox="0 0 112 104" aria-hidden="true">
      <circle cx="56" cy={best ? 46 : 48} r={best ? 43 : 40} fill={best ? colour : PLATE} stroke={PLATE} strokeWidth="3" />
      {!best && <>
        <circle cx="56" cy="48" r="34" fill="none" stroke="#363d49" strokeWidth="5" />
        <circle cx="56" cy="48" r="34" fill="none" stroke={colour} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${RING * share} ${RING}`} transform="rotate(-90 56 48)" />
      </>}
      <text x="56" y={best ? 57 : 58} fontSize={best ? 44 : 36} fill={best ? PLATE : colour}>{tier}</text>
      <rect x="24" y="67" width="64" height="34" rx="17" fill={best ? colour : PLATE} stroke={PLATE} strokeWidth="3" />
      <text x="56" y="93" fontSize="25" fill={best ? PLATE : '#fff'}>{score}</text>
    </svg>
  );
}
