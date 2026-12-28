import type { QuestionsCopy } from './TrackerParts';

export type Point = { title: string; text: string };
export type ShotCopy = { title: string; lead: string; alt: string; open: string; note: string; points: Point[] };

/** What the pages of the modes have in common: `trackerBattlegroundsCopy.ts`, `trackerArenaCopy.ts`. */
export type ModeCopy = {
  title: string;
  lead: string;
  stats: ShotCopy;
  questions: QuestionsCopy;
  final: { title: string; text: string };
};
