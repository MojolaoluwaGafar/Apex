// The opportunities feed, v1 (D23): a curated, static list of real places to
// find roles, not individual job ads. Ads go stale within weeks and can't be
// checked from here, and D13's rule is that Apex only shows curated or
// user-added links, never invented ones. Every URL below was checked by hand
// on 2026-11-27. AI is the builder's field, so AI companies and AI-focused
// boards come first.

export type ListingKind = "company" | "board";
export type ListingFocus = "ai" | "general";

export type Listing = {
  key: string;
  name: string;
  url: string;
  kind: ListingKind;
  focus: ListingFocus;
  /** Short labels: what roles, where, remote, etc. */
  tags: string[];
  blurb: string;
};

export const LISTINGS: Listing[] = [
  // ── AI companies: their own careers pages ──
  { key: "anthropic", name: "Anthropic", url: "https://www.anthropic.com/careers", kind: "company", focus: "ai", tags: ["Research", "Engineering", "Product"], blurb: "AI safety company behind Claude. Research, engineering, policy and go-to-market roles." },
  { key: "openai", name: "OpenAI", url: "https://openai.com/careers", kind: "company", focus: "ai", tags: ["Research", "Engineering", "Applied AI"], blurb: "Research and product teams behind ChatGPT and the OpenAI API." },
  { key: "google-deepmind", name: "Google DeepMind", url: "https://deepmind.google/careers/", kind: "company", focus: "ai", tags: ["Research", "Engineering", "Science"], blurb: "Google's AI research lab: research scientists, engineers and science roles." },
  { key: "hugging-face", name: "Hugging Face", url: "https://huggingface.co/careers", kind: "company", focus: "ai", tags: ["Open source", "ML engineering", "Remote"], blurb: "The open-source ML hub. Many roles are remote-friendly." },
  { key: "cohere", name: "Cohere", url: "https://cohere.com/careers", kind: "company", focus: "ai", tags: ["Enterprise AI", "Engineering", "Research"], blurb: "Language models for enterprise, with teams in Canada, the US, the UK and beyond." },
  { key: "mistral", name: "Mistral AI", url: "https://mistral.ai/careers", kind: "company", focus: "ai", tags: ["Research", "Engineering", "Europe"], blurb: "Paris-based lab building open-weight and commercial models." },
  { key: "scale-ai", name: "Scale AI", url: "https://scale.com/careers", kind: "company", focus: "ai", tags: ["Data", "Engineering", "Operations"], blurb: "Data and evaluation infrastructure for AI. Engineering, ops and data roles." },
  { key: "perplexity", name: "Perplexity", url: "https://www.perplexity.ai/hub/careers", kind: "company", focus: "ai", tags: ["Search", "Engineering", "Product"], blurb: "AI answer engine. Product engineering, ML and infra roles." },
  { key: "databricks", name: "Databricks", url: "https://www.databricks.com/company/careers", kind: "company", focus: "ai", tags: ["Data", "ML platform", "Engineering"], blurb: "Data and AI platform company. Many engineering and field roles." },
  { key: "nvidia", name: "NVIDIA", url: "https://www.nvidia.com/en-us/about-nvidia/careers/", kind: "company", focus: "ai", tags: ["Hardware", "CUDA", "Deep learning"], blurb: "GPUs and the AI software stack. Deep learning, systems and research roles." },

  // ── AI-focused boards ──
  { key: "foorilla", name: "Foorilla (ai-jobs.net)", url: "https://foorilla.com", kind: "board", focus: "ai", tags: ["AI / ML", "Data science", "Worldwide"], blurb: "Job board for AI, ML and data roles, formerly ai-jobs.net." },

  // ── Startups ──
  { key: "yc-jobs", name: "Y Combinator jobs", url: "https://www.ycombinator.com/jobs", kind: "board", focus: "general", tags: ["Startups", "Engineering", "Many AI"], blurb: "Roles at YC-backed startups, a large share of them building with AI." },
  { key: "wellfound", name: "Wellfound", url: "https://wellfound.com/jobs", kind: "board", focus: "general", tags: ["Startups", "Salary shown", "Remote"], blurb: "Startup jobs (formerly AngelList Talent), with salary and equity up front." },
  { key: "hn-whos-hiring", name: "HN: Who is hiring?", url: "https://news.ycombinator.com/submitted?id=whoishiring", kind: "board", focus: "general", tags: ["Monthly thread", "Engineering", "Remote"], blurb: "Hacker News' monthly hiring threads. Founders and engineers posting directly." },

  // ── General and remote ──
  { key: "linkedin-jobs", name: "LinkedIn Jobs", url: "https://www.linkedin.com/jobs/", kind: "board", focus: "general", tags: ["Everything", "Worldwide"], blurb: "The biggest general board. Set alerts for \"machine learning\" or \"AI engineer\"." },
  { key: "indeed", name: "Indeed", url: "https://www.indeed.com", kind: "board", focus: "general", tags: ["Everything", "Worldwide"], blurb: "Large general job search across most countries." },
  { key: "remoteok", name: "Remote OK", url: "https://remoteok.com", kind: "board", focus: "general", tags: ["Remote", "Engineering", "AI tag"], blurb: "Remote-only roles, filterable by tags such as AI and machine learning." },
  { key: "we-work-remotely", name: "We Work Remotely", url: "https://weworkremotely.com", kind: "board", focus: "general", tags: ["Remote", "Programming"], blurb: "One of the longest-running remote job boards." },
  { key: "remotive", name: "Remotive", url: "https://remotive.com", kind: "board", focus: "general", tags: ["Remote", "Software", "AI / ML"], blurb: "Curated remote jobs, including a software and AI/ML category." },

  // ── Africa and talent networks ──
  { key: "jobberman", name: "Jobberman", url: "https://www.jobberman.com", kind: "board", focus: "general", tags: ["Nigeria", "Ghana", "Everything"], blurb: "Large West African job board." },
  { key: "myjobmag", name: "MyJobMag", url: "https://www.myjobmag.com", kind: "board", focus: "general", tags: ["Nigeria", "Africa", "Everything"], blurb: "Nigerian and African listings across industries." },
  { key: "andela", name: "Andela", url: "https://www.andela.com", kind: "board", focus: "general", tags: ["Talent network", "Remote", "Africa"], blurb: "Talent network placing engineers, many in Africa, with global companies remotely." },
  { key: "turing", name: "Turing", url: "https://www.turing.com/jobs", kind: "board", focus: "general", tags: ["Talent network", "Remote", "AI training"], blurb: "Remote engineering roles, including work on AI model training." },
];

export const getListing = (key: string) => LISTINGS.find((l) => l.key === key);
