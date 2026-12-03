import { achievementsApi } from "../api/achievements";
import { useResource } from "../hooks/useResource";
import { Card, Columns, ErrorText, Loading, PageHeader } from "../components/ui";
import { IconFlame, IconTarget, IconTrophy } from "../components/icons";
import { BadgeRow, ChallengeList, LevelBar } from "../features/achievements/parts";
import { POINTS_PER_GOAL, sortBadges } from "../features/achievements/badges";

const load = (token: string) => achievementsApi.get(token);

export function AchievementsPage() {
  const res = useResource(load);
  const a = res.data;

  return (
    <>
      <PageHeader
        title="Achievements"
        subtitle="Badges for showing up across everything you track. Points come from badges and finished weekly goals, not from logging more."
        icon={<IconTrophy />}
      />
      {res.error && <ErrorText>{res.error}</ErrorText>}
      {!a && !res.error && <Loading />}
      {a && (
        <Columns
          main={
            <Card title="Badges" icon={<IconTrophy />} aside={`${a.badges.filter((b) => b.tier > 0).length} of ${a.badges.length} earned`}>
              <div className="badge-list">
                {sortBadges(a.badges).map((b) => (
                  <BadgeRow key={b.key} b={b} />
                ))}
              </div>
            </Card>
          }
          side={
            <>
              <Card title="Your level" icon={<IconFlame />}>
                <LevelBar a={a} />
                <p className="stat-hint" style={{ margin: 0 }}>
                  {a.badgePoints} pts from badges (bronze 10, silver 25, gold 50) and {a.goalPoints} from weekly goals ({POINTS_PER_GOAL} each).
                </p>
              </Card>
              <Card title="This week's challenges" icon={<IconTarget />}>
                <ChallengeList challenges={a.challenges} onChange={() => void res.reload()} />
              </Card>
            </>
          }
        />
      )}
    </>
  );
}
