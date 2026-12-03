import { useCallback, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useAuth } from "../context/AuthContext";
import { fetchDashboardSummary } from "../api/dashboard";
import { listTasks, createTask, toggleTask, deleteTask } from "../api/tasks";
import type { Task } from "../api/tasks";
import { useResource } from "../hooks/useResource";
import { areaPage, type FixedPageId, type PageId } from "../components/pages";
import { CardPile } from "../components/CardPile";
import { formatWhen } from "../features/jobs/pipeline";
import { pillarAttrs } from "../components/nav";
import { useAreas } from "../context/areasContext";
import { areasApi, formatMetricValue } from "../api/areas";
import { formatMoneyShort } from "../utils/money";
import { Card, Columns, Empty, ErrorText } from "../components/ui";
import { RecommendationList } from "../components/Recommendations";
import { achievementsApi } from "../api/achievements";
import { BadgeRow, ChallengeList, LevelBar } from "../features/achievements/parts";
import { featuredBadge } from "../features/achievements/badges";
import { AreaIcon, IconArrowRight, IconFlame, IconList, IconPlus, IconSparkles, IconTrophy, IconX } from "../components/icons";

const loadTasks = (token: string) => listTasks(token);
const loadAreaSummary = (token: string) => areasApi.summary(token);
const loadAchievements = (token: string) => achievementsApi.get(token);

const todayLabel = () => new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "Up late";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

/** Progress ring for the hero card. */
function Ring({ value, total }: { value: number; total: number }) {
  const size = 132;
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = total > 0 ? Math.min(value / total, 1) : 0;
  return (
    <div className="ring-wrap" role="img" aria-label={`${value} of ${total} done today`}>
      <svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ff8a4d" />
            <stop offset="100%" stopColor="#ff3d6e" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#ring-grad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
        />
      </svg>
      <div className="ring-center">
        <div className="v">{Math.round(pct * 100)}%</div>
        <div className="l">
          {value}/{total} done
        </div>
      </div>
    </div>
  );
}

export function DashboardPage({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  const { user, token } = useAuth();
  const summary = useResource(useCallback((t: string) => fetchDashboardSummary(t), []));
  const tasks = useResource(loadTasks);
  const { areas } = useAreas();
  const areaSummary = useResource(loadAreaSummary);
  const achievements = useResource(loadAchievements);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [isAddingTask, setIsAddingTask] = useState(false);

  const s = summary.data;
  const taskList = tasks.data ?? [];
  const tasksDone = taskList.filter((t) => t.done).length;
  const refresh = () => Promise.all([tasks.reload(), summary.reload()]);

  const handleToggle = async (task: Task) => {
    if (!token) return;
    await toggleTask(token, task.id, !task.done);
    await refresh();
  };

  const handleDelete = async (task: Task) => {
    if (!token) return;
    await deleteTask(token, task.id);
    await refresh();
  };

  const handleAddTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !newTaskTitle.trim()) return;
    setIsAddingTask(true);
    try {
      await createTask(token, newTaskTitle.trim());
      setNewTaskTitle("");
      await refresh();
    } finally {
      setIsAddingTask(false);
    }
  };

  // Today's completion = tasks + habits checked off.
  const doneToday = tasksDone + (s?.today.habitsDone ?? 0);
  const totalToday = taskList.length + (s?.today.habitsTotal ?? 0);
  const remaining = totalToday - doneToday;

  const sleep = s?.today.sleepHours;
  const builtinTiles: { page: FixedPageId; label: string; value: ReactNode; unit?: string; hint?: string }[] = [
    { page: "running", label: "Running", value: s?.today.runKm ?? 0, unit: "km" },
    { page: "football", label: "Football", value: s?.today.footballSessions ?? 0, unit: s?.today.footballSessions === 1 ? "session" : "sessions" },
    { page: "coding", label: "Coding", value: s?.today.codingHours ?? 0, unit: "hrs" },
    { page: "habits", label: "Habits", value: `${s?.today.habitsDone ?? 0}/${s?.today.habitsTotal ?? 0}`, unit: "done" },
    sleep === null || sleep === undefined
      ? { page: "recovery", label: "Sleep", value: "–", hint: "Not logged yet" }
      : { page: "recovery", label: "Sleep", value: sleep, unit: "h" },
    s?.today.spentThisMonth
      ? { page: "finance", label: "Spent this month", value: formatMoneyShort(s.today.spentThisMonth.amountMinor, s.today.spentThisMonth.currency) }
      : { page: "finance", label: "Finance", value: "–", hint: "No transactions yet" },
    s && s.today.medsDue > 0
      ? { page: "health", label: "Doses today", value: `${s.today.medsTaken}/${s.today.medsDue}`, unit: "taken" }
      : { page: "health", label: "Health", value: "–", hint: "Nothing due today" },
    s && (s.today.jobsOpen > 0 || s.today.nextInterviewAt)
      ? {
          page: "jobs",
          label: "Open applications",
          value: s.today.jobsOpen,
          ...(s.today.nextInterviewAt ? { hint: `Interview ${formatWhen(s.today.nextInterviewAt)}` } : {}),
        }
      : { page: "jobs", label: "Jobs", value: "–", hint: "No open applications" },
  ];

  // Tiles follow the user's area order; hidden built-ins are left out (D14).
  type Tile = { key: string; page: PageId; label: string; icon: string; color?: string; value: ReactNode; unit?: string | undefined; hint?: string | undefined };
  const tiles: Tile[] = areas
    .filter((a) => !a.hidden)
    .flatMap((a): Tile[] => {
      if (a.kind === "BUILTIN") {
        const t = builtinTiles.find((b) => b.page === a.builtinKey);
        return t ? [{ ...t, key: t.page, icon: t.page }] : [];
      }
      const sum = areaSummary.data?.find((x) => x.areaId === a.id);
      const m = sum?.metric;
      const target = m?.targetProgress;
      return [
        {
          key: a.id,
          page: areaPage(a.id),
          label: m ? `${a.name} · ${m.name}` : a.name,
          icon: a.icon,
          color: a.color,
          value: m ? formatMetricValue(m.type, m.type === "BOOLEAN" ? (m.today ?? 0) : m.today, m.unit) : "–",
          hint: !m
            ? "Nothing to track yet"
            : target
              ? `${target.met ? "✓ " : ""}${formatMetricValue(m.type, target.value, m.unit, { boolWeek: true })} of ${formatMetricValue(m.type, target.target, m.unit, { boolWeek: true })} ${target.period === "DAY" ? "today" : "this week"}`
              : `${formatMetricValue(m.type, m.week, m.unit, { boolWeek: true })} this week`,
        },
      ];
    });

  const week = s?.weeklyProgress;
  const hiddenKeys = new Set<string>(areas.flatMap((a) => (a.hidden && a.builtinKey ? [a.builtinKey] : [])));
  const weekMetrics = [
    { v: week?.runningKm ?? 0, l: "km run", area: "running" },
    { v: week?.footballSessions ?? 0, l: "football", area: "football" },
    { v: week?.codingHours ?? 0, l: "hrs coding", area: "coding" },
    { v: week?.habitCheckIns ?? 0, l: "check-ins", area: "habits" },
    { v: `${week?.goalsDone ?? 0}/${week?.goalsTotal ?? 0}`, l: "goals", area: "habits" },
  ].filter((m) => !hiddenKeys.has(m.area));

  const maxStreak = Math.max(1, ...(s?.streaks.map((x) => x.days) ?? [1]));

  return (
    <>
      <section className="hero">
        <div className="hero-ring">
          <Ring value={doneToday} total={totalToday} />
        </div>
        <div className="hero-text">
          <div className="hero-eyebrow">{todayLabel()}</div>
          <h1 className="hero-title">
            {greeting()}, {user?.firstName ?? "there"}
          </h1>
          <div className="hero-sub">
            {totalToday === 0
              ? "Add a task or a habit to start tracking today."
              : remaining === 0
                ? "Everything's done for today. Great work."
                : `${remaining} thing${remaining === 1 ? "" : "s"} left to close out today.`}
          </div>
        </div>
        <div className="hero-week" aria-label="This week">
          {weekMetrics.map((m) => (
            <div key={m.l} className="hero-metric">
              <div className="v">{m.v}</div>
              <div className="l">{m.l} this week</div>
            </div>
          ))}
        </div>
      </section>

      {summary.error && <ErrorText>{summary.error}</ErrorText>}

      <div>
        <h2 className="section-title">Today's snapshot</h2>
        <CardPile
          id="dashboard-snapshot"
          className="tile-grid"
          minCol={150}
          gap={12}
          noun="areas"
          trailing={
            <button type="button" className="tile tile-add" onClick={() => onNavigate("new-area")}>
              <span className="nav-icon nav-icon-neutral">
                <IconPlus />
              </span>
              <span className="tile-label">Add an area</span>
            </button>
          }
        >
          {tiles.map((t) => (
            <button key={t.key} type="button" className="tile" {...pillarAttrs(t.page, t.color)} onClick={() => onNavigate(t.page)} aria-label={`${t.label}: open`}>
              <div className="tile-top">
                <span className="nav-icon">
                  <AreaIcon icon={t.icon} />
                </span>
                <span className="tile-arrow">
                  <IconArrowRight />
                </span>
              </div>
              <div>
                <div className="tile-label">{t.label}</div>
                <div className="stat-value" style={{ marginTop: 4 }}>
                  {t.value}
                  {t.unit && <span className="stat-unit">{t.unit}</span>}
                </div>
                {t.hint && <div className="stat-hint" style={{ marginTop: 2 }}>{t.hint}</div>}
              </div>
            </button>
          ))}
        </CardPile>
      </div>

      <Columns
        main={
          <Card
            title="Coach says"
            icon={<IconSparkles />}
            aside={
              <button type="button" onClick={() => onNavigate("insights")} className="link">
                All insights <IconArrowRight />
              </button>
            }
          >
            {s && s.topRecommendations.length + s.coachResolved.length > 0 ? <RecommendationList items={s.topRecommendations} resolved={s.coachResolved} /> : <Empty>Nothing to flag. Keep logging.</Empty>}
          </Card>
        }
        side={
          <>
            <Card title="Today's tasks" icon={<IconList />} aside={`${tasksDone}/${taskList.length} done`}>
              {taskList.length > 0 && (
                <div className="progress" aria-hidden>
                  <span style={{ width: `${(tasksDone / taskList.length) * 100}%` }} />
                </div>
              )}
              <div style={{ display: "flex", flexDirection: "column" }}>
                {taskList.map((task) => (
                  <div key={task.id} className={task.done ? "check-row done" : "check-row"}>
                    <label>
                      <input type="checkbox" checked={task.done} onChange={() => handleToggle(task)} />
                      <span className="text">{task.title}</span>
                    </label>
                    <button type="button" onClick={() => handleDelete(task)} className="icon-btn" aria-label={`Delete ${task.title}`}>
                      <IconX />
                    </button>
                  </div>
                ))}
                {taskList.length === 0 && <Empty>No tasks yet. Add your first one below.</Empty>}
              </div>
              <form onSubmit={handleAddTask} className="inline-form">
                <input type="text" value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} placeholder="Add a task…" aria-label="New task" />
                <button type="submit" disabled={isAddingTask || !newTaskTitle.trim()} className="btn btn-primary" aria-label="Add task">
                  <IconPlus />
                </button>
              </form>
            </Card>

            {achievements.data && (
              <Card
                title="Achievements"
                icon={<IconTrophy />}
                aside={
                  <button type="button" onClick={() => onNavigate("achievements")} className="link">
                    All badges <IconArrowRight />
                  </button>
                }
              >
                <LevelBar a={achievements.data} />
                {(() => {
                  const b = featuredBadge(achievements.data.badges);
                  return b ? <BadgeRow b={b} /> : null;
                })()}
                <h3 className="card-subtitle">This week's challenges</h3>
                <ChallengeList challenges={achievements.data.challenges} onChange={() => void Promise.all([achievements.reload(), summary.reload()])} />
              </Card>
            )}

            <Card title="Streaks" icon={<IconFlame />}>
              {s && s.streaks.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  {s.streaks.map((st) => (
                    <div key={st.name} className="streak">
                      <span className="streak-flame">
                        <IconFlame />
                      </span>
                      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 }}>
                          <span style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{st.name}</span>
                          <span className="num" style={{ fontWeight: 700 }}>
                            {st.days} day{st.days === 1 ? "" : "s"}
                          </span>
                        </div>
                        <div className="progress" aria-hidden>
                          <span style={{ width: `${(st.days / maxStreak) * 100}%` }} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <Empty>No active streaks. Check off a habit to start one.</Empty>
                  <button type="button" onClick={() => onNavigate("habits")} className="btn btn-secondary">
                    Go to habits <IconArrowRight />
                  </button>
                </>
              )}
            </Card>
          </>
        }
      />
    </>
  );
}
