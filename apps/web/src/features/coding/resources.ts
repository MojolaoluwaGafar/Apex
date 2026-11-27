// Curated learning resources for the Coding pillar (D18). A static starter list
// for v1. Each item uses the fields the curated library (D13, spec-areas 4.6)
// will store, so it can move into `LibraryItem` unchanged when phase 3 lands.
// Descriptions say what each site is, not prices, which change.

export type ResourceType = "course" | "docs" | "practice" | "roadmap" | "video";
export type ResourceLevel = "beginner" | "intermediate" | "advanced" | "all";

export type CodingResource = {
  key: string;
  title: string;
  url: string;
  type: ResourceType;
  level: ResourceLevel;
  cost: "free" | "paid";
  summary: string;
  tags: string[];
};

export const CODING_RESOURCES: CodingResource[] = [
  {
    key: "freecodecamp",
    title: "freeCodeCamp",
    url: "https://www.freecodecamp.org/",
    type: "course",
    level: "beginner",
    cost: "free",
    summary: "Self-paced curriculum with projects and certifications, from HTML to back-end and data.",
    tags: ["web", "javascript", "python", "certificates"],
  },
  {
    key: "mdn",
    title: "MDN Web Docs",
    url: "https://developer.mozilla.org/",
    type: "docs",
    level: "all",
    cost: "free",
    summary: "The reference for HTML, CSS, JavaScript and browser APIs, with beginner guides.",
    tags: ["web", "reference", "javascript", "css"],
  },
  {
    key: "odin-project",
    title: "The Odin Project",
    url: "https://www.theodinproject.com/",
    type: "course",
    level: "beginner",
    cost: "free",
    summary: "Open-source full-stack path that has you build real projects on your own machine.",
    tags: ["full-stack", "javascript", "ruby", "projects"],
  },
  {
    key: "cs50",
    title: "CS50 (Harvard)",
    url: "https://cs50.harvard.edu/x/",
    type: "course",
    level: "beginner",
    cost: "free",
    summary: "Harvard's intro to computer science: C, Python, SQL, algorithms and how computers work.",
    tags: ["computer science", "fundamentals", "python", "c"],
  },
  {
    key: "roadmap-sh",
    title: "roadmap.sh",
    url: "https://roadmap.sh/",
    type: "roadmap",
    level: "all",
    cost: "free",
    summary: "Step-by-step maps of what to learn for each role (frontend, backend, DevOps…), with links.",
    tags: ["career", "planning"],
  },
  {
    key: "exercism",
    title: "Exercism",
    url: "https://exercism.org/",
    type: "practice",
    level: "all",
    cost: "free",
    summary: "Coding exercises in 70+ languages, with optional feedback from human mentors.",
    tags: ["practice", "languages", "mentoring"],
  },
  {
    key: "frontend-masters",
    title: "Frontend Masters",
    url: "https://frontendmasters.com/",
    type: "video",
    level: "intermediate",
    cost: "paid",
    summary: "In-depth video workshops by industry engineers on JavaScript, TypeScript, React and more.",
    tags: ["web", "javascript", "typescript", "react"],
  },
  {
    key: "educative",
    title: "Educative",
    url: "https://www.educative.io/",
    type: "course",
    level: "intermediate",
    cost: "paid",
    summary: "Text-based interactive courses, strong on system design and interview preparation.",
    tags: ["interviews", "system design", "career"],
  },
  {
    key: "egghead",
    title: "egghead",
    url: "https://egghead.io/",
    type: "video",
    level: "intermediate",
    cost: "paid",
    summary: "Short, focused screencasts on modern web tools and frameworks.",
    tags: ["web", "react", "tooling"],
  },
];

export const RESOURCE_TYPE_LABEL: Record<ResourceType, string> = {
  course: "Course",
  docs: "Docs",
  practice: "Practice",
  roadmap: "Roadmap",
  video: "Video",
};
