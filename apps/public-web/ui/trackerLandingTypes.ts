export type LandingLang = 'ru' | 'en';

export type TrackerScreen = {
  id: string;
  src: string;
  previewSrc?: string;
  previewWidth?: number;
  width: number;
  height: number;
  label: string;
  badge: string;
  caption: string;
};

export type TrackerCapability = {
  id: string;
  title: string;
  detail: string;
  tag: string;
};

export type ThemeSwatch = {
  id: string;
  name: string;
};

export type OddsScenario = {
  id: 'lethal' | 'favored' | 'even';
  tab: string;
  win: string;
  winNote: string;
  tie: string;
  loss: string;
  lossNote: string;
  lethal?: string;
};

export type TrackerCopy = {
  lang: LandingLang;
  launchLabel: string;
  launchDate: string;
  betaLabel: string;
  eyebrowTitle: string;
  intro: string;
  profileCta: string;
  statsCta: string;
  platforms: string;
  ui: {
    tablistLabel: string;
    zoomLabel: string;
    closeLabel: string;
    prevLabel: string;
    nextLabel: string;
    windowStatus: string;
    swipeHint: string;
  };
  screens: TrackerScreen[];
  guarantees: { title: string; detail: string }[];
  overlay: {
    eyebrow: string;
    title: string;
    lead: string;
    points: string[];
    shot: TrackerScreen;
  };
  battlegrounds: {
    eyebrow: string;
    title: string;
    lead: string;
    points: string[];
    oddsLabel: string;
    oddsScenarios: OddsScenario[];
    shot: TrackerScreen;
  };
  featuresHeading: { eyebrow: string; title: string; lead: string };
  capabilities: TrackerCapability[];
  themes: ThemeSwatch[];
  ecosystem: {
    eyebrow: string;
    title: string;
    lead: string;
    profileCta: string;
    statsCta: string;
  };
};
