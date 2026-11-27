import { useState } from "react";
import type { CSSProperties } from "react";
import { useAreas } from "../context/areasContext";
import { Columns, PageHeader } from "../components/ui";
import { GoalsCard, HabitsCard } from "../components/HabitsGoals";

export function HabitsPage() {
  const { areas } = useAreas();
  // null = every habit and goal; otherwise only those linked to that area.
  const [filter, setFilter] = useState<string | null>(null);
  const visible = areas.filter((a) => !a.hidden);

  return (
    <>
      <PageHeader title="Habits & goals" subtitle="Turn big ambitions into daily actions. Link each one to the area it moves forward." />

      {visible.length > 0 && (
        <div className="filter-chips" role="group" aria-label="Filter by area">
          <button type="button" className="filter-chip" aria-pressed={filter === null} onClick={() => setFilter(null)}>
            All areas
          </button>
          {visible.map((a) => (
            <button
              key={a.id}
              type="button"
              className="filter-chip"
              aria-pressed={filter === a.id}
              style={{ "--tag": a.color } as CSSProperties}
              onClick={() => setFilter(filter === a.id ? null : a.id)}
            >
              <span className="tag-dot" aria-hidden />
              {a.name}
            </button>
          ))}
        </div>
      )}

      <Columns main={<HabitsCard areaId={filter ?? undefined} linkable />} side={<GoalsCard areaId={filter ?? undefined} linkable />} />
    </>
  );
}
