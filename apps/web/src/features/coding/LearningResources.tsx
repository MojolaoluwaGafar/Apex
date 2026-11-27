import { Card } from "../../components/ui";
import { CODING_RESOURCES, RESOURCE_TYPE_LABEL, type CodingResource } from "./resources";

function ResourceLink({ r }: { r: CodingResource }) {
  return (
    <a className="resource" href={r.url} target="_blank" rel="noopener noreferrer">
      <span className="resource-head">
        <span className="resource-title">{r.title}</span>
        <span className="resource-arrow" aria-hidden>↗</span>
      </span>
      <span className="resource-summary">{r.summary}</span>
      <span className="resource-meta">
        {RESOURCE_TYPE_LABEL[r.type]} · {r.level === "all" ? "All levels" : r.level[0]!.toUpperCase() + r.level.slice(1)}
      </span>
    </a>
  );
}

/** Curated places to learn (D18): free first, then paid. Opens in a new tab. */
export function LearningResources() {
  const free = CODING_RESOURCES.filter((r) => r.cost === "free");
  const paid = CODING_RESOURCES.filter((r) => r.cost === "paid");
  return (
    <Card title="Learn" aside="Hand-picked · Apex isn't affiliated">
      <div className="sub-label">Free</div>
      <div className="resource-grid">
        {free.map((r) => (
          <ResourceLink key={r.key} r={r} />
        ))}
      </div>
      <div className="sub-label">Paid · worth it once the basics click</div>
      <div className="resource-grid">
        {paid.map((r) => (
          <ResourceLink key={r.key} r={r} />
        ))}
      </div>
    </Card>
  );
}
