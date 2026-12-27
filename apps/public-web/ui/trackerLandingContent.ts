import { TRACKER_COPY_EN } from './trackerLandingEn';
import { TRACKER_COPY_RU } from './trackerLandingRu';
import type { LandingLang, TrackerCopy } from './trackerLandingTypes';

export type { LandingLang, ThemeSwatch, TrackerCapability, TrackerCopy, TrackerScreen } from './trackerLandingTypes';

export const TRACKER_COPY: Record<LandingLang, TrackerCopy> = {
  ru: TRACKER_COPY_RU,
  en: TRACKER_COPY_EN,
};
