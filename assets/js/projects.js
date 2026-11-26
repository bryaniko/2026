// Project inventory — all facts come from the PRD. Statuses are a starting point: review before launch.
// Screenshots: drop a file at assets/images/projects/<slug>.webp (or .png / .jpg). Until then a neutral placeholder is shown.

export const FILTERS = [
  { id: "all", label: "All" },
  { id: "3d", label: "3D & Art" },
  { id: "games", label: "Games" },
  { id: "interactive", label: "Interactive" },
];

const shot = (slug) => ({
  base: `assets/images/projects/${slug}`,
  exts: ["webp", "png", "jpg"],
});

export const PROJECTS = [
  {
    slug: "glasses-ar-viewer",
    title: "Glasses — AR Viewer",
    category: "3d",
    kicker: "3D · AR",
    status: "Live demo",
    statusTone: "live",
    featured: true,
    summary: "A browser 3D viewer for a real GLB model of a pair of glasses. Drag to rotate and inspect it.",
    details:
      "A dedicated viewer page that loads a real GLB model in the browser with model-viewer. The same model powers the live 3D stage on this page.",
    tags: ["3D", "GLB", "model-viewer"],
    href: "kacamata/",
    image: { srcs: ["assets/images/KACAMATA.png"] },
    alt: "Render of the glasses model from the Glasses AR Viewer",
    hasModel: true,
  },
  {
    slug: "code-breaker",
    title: "Code Breaker",
    category: "games",
    kicker: "Game · Strategy",
    status: "Live demo",
    statusTone: "live",
    summary: "A browser strategy card game built around command, condition, action and interrupt cards.",
    details:
      "A browser strategy card game. Players build their turn from command, condition, action and interrupt cards across defined turn phases, and the card sequence is checked by syntax validation.",
    tags: ["Strategy", "Card game", "Browser"],
    href: "code-breaker/",
    image: shot("code-breaker"),
    alt: "Screenshot of the Code Breaker card game",
  },
  {
    slug: "duck-hunt",
    title: "Duck Hunt",
    category: "games",
    kicker: "Game · Arcade",
    status: "Live demo",
    statusTone: "live",
    summary: "An arcade duck-shooting game that runs in the browser.",
    details: "An arcade duck-shooting game that runs directly in the browser.",
    tags: ["Arcade", "Browser"],
    href: "duck/",
    image: shot("duck-hunt"),
    alt: "Screenshot of the Duck Hunt arcade game",
  },
  {
    slug: "longcat-puzzle",
    title: "Longcat Puzzle",
    category: "games",
    kicker: "Game · Puzzle",
    status: "Live demo",
    statusTone: "live",
    summary: "A canvas-based puzzle game for the browser.",
    details: "A browser puzzle experience drawn on canvas elements.",
    tags: ["Puzzle", "Canvas", "Browser"],
    href: "long-cat/",
    image: shot("longcat-puzzle"),
    alt: "Screenshot of the Longcat Puzzle game",
  },
  {
    slug: "neon-rollers",
    title: "Neon Rollers",
    category: "games",
    kicker: "Game · Dungeon",
    status: "Experiment",
    statusTone: "experiment",
    summary: "NEON ROLLERS: High Stakes Dungeon — a dungeon game experiment.",
    details: "A dungeon game experiment, titled “NEON ROLLERS: High Stakes Dungeon”.",
    tags: ["Dungeon", "Browser"],
    href: "neon-roller/",
    image: shot("neon-rollers"),
    alt: "Screenshot of the Neon Rollers dungeon game",
  },
  {
    slug: "find-my-phone",
    title: "Find My Phone",
    category: "interactive",
    kicker: "Experiment · Geolocation",
    status: "Experiment",
    statusTone: "experiment",
    summary: "A browser geolocation dashboard experiment. It only works with your location permission.",
    details:
      "A browser geolocation dashboard experiment. It needs your explicit permission to read your location, and it is not a remote phone-tracking service.",
    note: "Privacy: location is only requested when you open the demo and choose to allow it.",
    tags: ["Geolocation", "Dashboard"],
    href: "find-my-phone/",
    image: shot("find-my-phone"),
    alt: "Screenshot of the Find My Phone geolocation dashboard",
  },
];

/** Ordered list of image URLs to try for a project. */
export function imageCandidates(p) {
  if (p.image.srcs) return p.image.srcs;
  return p.image.exts.map((e) => `${p.image.base}.${e}`);
}
