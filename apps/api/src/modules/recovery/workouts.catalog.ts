// Exercise and routine library for Workouts (D20). A static, typed seed list
// for phase 1, in the same spirit as the coding resources (D18), but kept in
// the API because the API validates logged sets against each exercise's
// measure and computes records from them. Logged exercises point at these by
// `key`, which never changes once shipped; renaming an exercise only changes
// `name`. User-created exercises can join later without moving the keys.

export type MuscleGroup = "chest" | "back" | "shoulders" | "arms" | "legs" | "glutes" | "core" | "full_body";
export type Equipment = "barbell" | "dumbbell" | "kettlebell" | "machine" | "cable" | "bench" | "rack" | "pull_up_bar" | "dip_bars";
/** What one set records: weight × reps, reps (weight optional, as added load), or a timed hold. */
export type Measure = "weight_reps" | "reps" | "time";

export type Exercise = {
  key: string;
  name: string;
  muscleGroup: MuscleGroup;
  /** Other muscles worked, for display. */
  secondary: MuscleGroup[];
  /** Empty means bodyweight only. Home workouts allow only HOME_EQUIPMENT. */
  equipment: Equipment[];
  measure: Measure;
  instructions: string[];
};

export type RoutineItem = {
  exerciseKey: string;
  sets: number;
  /** Target reps, as a range; equal ends mean an exact number. */
  reps?: [number, number];
  /** Target hold or work time per set. */
  seconds?: number;
};

export type Routine = {
  key: string;
  name: string;
  setting: "GYM" | "HOME";
  type: "STRENGTH" | "MOBILITY" | "CONDITIONING";
  level: "beginner" | "intermediate";
  estMinutes: number;
  summary: string;
  items: RoutineItem[];
};

const ex = (
  key: string,
  name: string,
  muscleGroup: MuscleGroup,
  secondary: MuscleGroup[],
  equipment: Equipment[],
  measure: Measure,
  instructions: string[],
): Exercise => ({ key, name, muscleGroup, secondary, equipment, measure, instructions });

export const EXERCISES: Exercise[] = [
  // ── Gym: barbell, dumbbell, machine, cable ──────────────────────────
  ex("barbell-back-squat", "Barbell back squat", "legs", ["glutes", "core"], ["barbell", "rack"], "weight_reps", [
    "Bar across your upper back, feet shoulder-width, toes slightly out.",
    "Brace, then sit down and back until your hips are at or below your knees.",
    "Drive up through your whole foot, keeping your chest up.",
  ]),
  ex("deadlift", "Deadlift", "back", ["legs", "glutes", "core"], ["barbell"], "weight_reps", [
    "Bar over mid-foot, hands just outside your legs.",
    "Flat back, chest up, take the slack out of the bar.",
    "Push the floor away and stand tall, keeping the bar close; lower it the same way.",
  ]),
  ex("romanian-deadlift", "Romanian deadlift", "legs", ["glutes", "back"], ["barbell"], "weight_reps", [
    "Stand holding the bar, knees softly bent.",
    "Push your hips back and slide the bar down your thighs until you feel a hamstring stretch.",
    "Squeeze your glutes to stand back up. Keep your back flat throughout.",
  ]),
  ex("barbell-bench-press", "Barbell bench press", "chest", ["shoulders", "arms"], ["barbell", "bench", "rack"], "weight_reps", [
    "Lie with eyes under the bar, feet planted, shoulder blades squeezed together.",
    "Lower the bar under control to your mid-chest.",
    "Press up and slightly back to straight arms. Use a spotter or safety arms for heavy sets.",
  ]),
  ex("incline-dumbbell-press", "Incline dumbbell press", "chest", ["shoulders", "arms"], ["dumbbell", "bench"], "weight_reps", [
    "Set the bench to about 30°, dumbbells at shoulder height.",
    "Press up until your arms are straight, bringing the weights slightly together.",
    "Lower slowly to a stretch at the chest.",
  ]),
  ex("overhead-press", "Overhead press", "shoulders", ["arms", "core"], ["barbell"], "weight_reps", [
    "Bar on your front shoulders, hands just wider than shoulders, glutes tight.",
    "Press straight up, moving your head back then through once the bar passes.",
    "Lock out overhead, then lower to your shoulders.",
  ]),
  ex("dumbbell-shoulder-press", "Seated dumbbell shoulder press", "shoulders", ["arms"], ["dumbbell", "bench"], "weight_reps", [
    "Sit upright with dumbbells at shoulder height, palms forward.",
    "Press overhead until your arms are straight.",
    "Lower under control to ear level.",
  ]),
  ex("barbell-row", "Barbell row", "back", ["arms"], ["barbell"], "weight_reps", [
    "Hinge forward to about 45° with a flat back, bar hanging at arm's length.",
    "Pull the bar to your lower ribs, leading with your elbows.",
    "Lower it under control without standing up.",
  ]),
  ex("lat-pulldown", "Lat pulldown", "back", ["arms"], ["cable", "machine"], "weight_reps", [
    "Grip the bar just wider than shoulders, thighs under the pads.",
    "Pull the bar to your upper chest, driving your elbows down.",
    "Let it rise slowly until your arms are straight.",
  ]),
  ex("seated-cable-row", "Seated cable row", "back", ["arms"], ["cable"], "weight_reps", [
    "Sit tall, feet on the platform, knees slightly bent.",
    "Pull the handle to your stomach, squeezing your shoulder blades together.",
    "Reach forward slowly to a stretch without rounding your back.",
  ]),
  ex("pull-up", "Pull-up", "back", ["arms", "core"], ["pull_up_bar"], "reps", [
    "Hang from the bar, hands just wider than shoulders, palms facing away.",
    "Pull until your chin is over the bar.",
    "Lower all the way down. Log added weight if you use a belt.",
  ]),
  ex("dip", "Dip", "chest", ["arms", "shoulders"], ["dip_bars"], "reps", [
    "Support yourself on straight arms between the bars.",
    "Lower until your upper arms are about parallel to the floor, leaning slightly forward.",
    "Press back up. Log added weight if you use a belt.",
  ]),
  ex("leg-press", "Leg press", "legs", ["glutes"], ["machine"], "weight_reps", [
    "Feet shoulder-width on the platform, back flat against the pad.",
    "Lower the sled until your knees are at about 90°.",
    "Press back up without locking your knees hard.",
  ]),
  ex("dumbbell-walking-lunge", "Dumbbell walking lunge", "legs", ["glutes"], ["dumbbell"], "weight_reps", [
    "Hold a dumbbell in each hand at your sides.",
    "Step forward and lower until your back knee nearly touches the floor.",
    "Push through your front foot into the next step. Count reps per leg.",
  ]),
  ex("leg-curl", "Leg curl", "legs", [], ["machine"], "weight_reps", [
    "Set the pad just above your heels.",
    "Curl your heels towards your glutes.",
    "Return slowly to straight legs.",
  ]),
  ex("leg-extension", "Leg extension", "legs", [], ["machine"], "weight_reps", [
    "Sit back with the pad on your lower shins.",
    "Straighten your legs fully and pause.",
    "Lower slowly.",
  ]),
  ex("standing-calf-raise", "Standing calf raise", "legs", [], ["machine"], "weight_reps", [
    "Balls of your feet on the edge, shoulders under the pads.",
    "Rise as high as you can onto your toes and pause.",
    "Lower until your heels are below the step.",
  ]),
  ex("barbell-hip-thrust", "Barbell hip thrust", "glutes", ["legs"], ["barbell", "bench"], "weight_reps", [
    "Upper back on a bench, bar (padded) across your hips, feet flat.",
    "Drive your hips up until your body is straight from knees to shoulders.",
    "Squeeze your glutes at the top, then lower.",
  ]),
  ex("goblet-squat", "Goblet squat", "legs", ["glutes", "core"], ["dumbbell"], "weight_reps", [
    "Hold one dumbbell or kettlebell at your chest.",
    "Squat down between your knees, chest up.",
    "Stand back up through your whole foot.",
  ]),
  ex("kettlebell-swing", "Kettlebell swing", "full_body", ["glutes", "legs", "core"], ["kettlebell"], "weight_reps", [
    "Hinge and hike the bell back between your legs.",
    "Snap your hips forward to swing it to chest height; your arms just guide it.",
    "Let it fall back into the next hinge.",
  ]),
  ex("dumbbell-curl", "Dumbbell curl", "arms", [], ["dumbbell"], "weight_reps", [
    "Stand with dumbbells at your sides, palms forward.",
    "Curl them up without swinging your elbows forward.",
    "Lower slowly to straight arms.",
  ]),
  ex("triceps-pushdown", "Triceps pushdown", "arms", [], ["cable"], "weight_reps", [
    "Elbows pinned to your sides, hands on the bar or rope.",
    "Push down until your arms are straight.",
    "Let it rise back to about 90° at the elbow.",
  ]),
  ex("dumbbell-lateral-raise", "Dumbbell lateral raise", "shoulders", [], ["dumbbell"], "weight_reps", [
    "Stand with light dumbbells at your sides, elbows slightly bent.",
    "Raise them out to the sides to shoulder height.",
    "Lower slowly.",
  ]),
  ex("dumbbell-floor-press", "Dumbbell floor press", "chest", ["arms", "shoulders"], ["dumbbell"], "weight_reps", [
    "Lie on the floor, knees bent, a dumbbell in each hand over your chest.",
    "Lower until your upper arms touch the floor, elbows at about 45° from your body.",
    "Press back up. A bench-free chest press for home.",
  ]),
  ex("dumbbell-bent-over-row", "Dumbbell bent-over row", "back", ["arms"], ["dumbbell"], "weight_reps", [
    "Hinge forward with a flat back, a dumbbell in each hand hanging below your shoulders.",
    "Row the weights to your lower ribs, squeezing your shoulder blades together.",
    "Lower under control without standing up.",
  ]),
  ex("face-pull", "Face pull", "shoulders", ["back"], ["cable"], "weight_reps", [
    "Rope at upper-chest height, step back until your arms are straight.",
    "Pull the rope towards your face, hands ending beside your ears.",
    "Return slowly.",
  ]),

  // ── Bodyweight: no equipment ────────────────────────────────────────
  ex("push-up", "Push-up", "chest", ["arms", "shoulders", "core"], [], "reps", [
    "Hands just wider than shoulders, body straight from head to heels.",
    "Lower your chest to just above the floor.",
    "Push back up. Drop to your knees to make it easier.",
  ]),
  ex("pike-push-up", "Pike push-up", "shoulders", ["arms"], [], "reps", [
    "Start in a push-up, then walk your feet in so your hips are high.",
    "Bend your elbows to lower the top of your head towards the floor.",
    "Push back up.",
  ]),
  ex("bodyweight-squat", "Bodyweight squat", "legs", ["glutes"], [], "reps", [
    "Feet shoulder-width, arms forward for balance.",
    "Sit down and back as low as is comfortable, chest up.",
    "Stand back up.",
  ]),
  ex("reverse-lunge", "Reverse lunge", "legs", ["glutes"], [], "reps", [
    "Stand tall, then step one foot back.",
    "Lower until both knees are at about 90°.",
    "Push through your front foot to stand. Count reps per leg.",
  ]),
  ex("glute-bridge", "Glute bridge", "glutes", ["legs", "core"], [], "reps", [
    "Lie on your back, knees bent, feet flat.",
    "Drive your hips up until your body is straight from knees to shoulders.",
    "Squeeze at the top, then lower.",
  ]),
  ex("bodyweight-calf-raise", "Calf raise", "legs", [], [], "reps", [
    "Stand on the edge of a step or on flat floor, holding something for balance.",
    "Rise onto your toes and pause.",
    "Lower slowly.",
  ]),
  ex("wall-sit", "Wall sit", "legs", ["glutes"], [], "time", [
    "Back flat against a wall, slide down until your knees are at about 90°.",
    "Hold, keeping your weight in your heels.",
  ]),
  ex("superman", "Superman", "back", ["glutes"], [], "reps", [
    "Lie face down, arms stretched overhead.",
    "Lift your arms, chest and legs a few centimetres off the floor and pause.",
    "Lower slowly.",
  ]),
  ex("plank", "Plank", "core", ["shoulders"], [], "time", [
    "Forearms on the floor, elbows under shoulders, body straight.",
    "Brace your stomach and squeeze your glutes; don't let your hips sag.",
    "Hold.",
  ]),
  ex("side-plank", "Side plank", "core", ["shoulders"], [], "time", [
    "Lie on one side, forearm under your shoulder.",
    "Lift your hips so your body is straight.",
    "Hold, then switch sides. Log one side's time.",
  ]),
  ex("dead-bug", "Dead bug", "core", [], [], "reps", [
    "Lie on your back, arms up, knees bent over your hips.",
    "Lower one arm and the opposite leg towards the floor, lower back pressed down.",
    "Return and switch sides. Count each side as one rep.",
  ]),
  ex("bird-dog", "Bird dog", "core", ["back", "glutes"], [], "reps", [
    "On hands and knees, back flat.",
    "Reach one arm forward and the opposite leg back, and pause.",
    "Return and switch sides. Count each side as one rep.",
  ]),
  ex("hollow-hold", "Hollow hold", "core", [], [], "time", [
    "Lie on your back, lower back pressed into the floor.",
    "Lift your shoulders and legs off the floor, arms by your ears.",
    "Hold. Bend your knees to make it easier.",
  ]),
  ex("mountain-climber", "Mountain climber", "full_body", ["core", "shoulders"], [], "time", [
    "Start in a high plank.",
    "Drive your knees towards your chest one at a time, quickly.",
    "Keep your hips level.",
  ]),
  ex("burpee", "Burpee", "full_body", ["legs", "chest"], [], "reps", [
    "From standing, squat down and put your hands on the floor.",
    "Jump your feet back to a plank, then jump them back in.",
    "Jump up with your arms overhead.",
  ]),
  ex("jumping-jack", "Jumping jack", "full_body", ["legs"], [], "time", [
    "Jump your feet out while raising your arms overhead.",
    "Jump back in with your arms at your sides.",
    "Keep a steady rhythm.",
  ]),
  ex("high-knees", "High knees", "full_body", ["legs", "core"], [], "time", [
    "Run on the spot, driving your knees up to hip height.",
    "Stay on the balls of your feet and pump your arms.",
  ]),
];

const reps = (exerciseKey: string, sets: number, lo: number, hi = lo): RoutineItem => ({ exerciseKey, sets, reps: [lo, hi] });
const hold = (exerciseKey: string, sets: number, seconds: number): RoutineItem => ({ exerciseKey, sets, seconds });

export const ROUTINES: Routine[] = [
  // ── Gym ─────────────────────────────────────────────────────────────
  {
    key: "gym-full-body-a",
    name: "Full body A",
    setting: "GYM",
    type: "STRENGTH",
    level: "beginner",
    estMinutes: 50,
    summary: "The big three for a beginner: squat, bench and row, plus a plank. Alternate with Full body B.",
    items: [reps("barbell-back-squat", 3, 5), reps("barbell-bench-press", 3, 5), reps("barbell-row", 3, 5), hold("plank", 3, 30)],
  },
  {
    key: "gym-full-body-b",
    name: "Full body B",
    setting: "GYM",
    type: "STRENGTH",
    level: "beginner",
    estMinutes: 50,
    summary: "Hinge, press and pull: deadlift, overhead press and pulldown. Alternate with Full body A.",
    items: [reps("deadlift", 1, 5), reps("overhead-press", 3, 5), reps("lat-pulldown", 3, 8, 10), reps("goblet-squat", 2, 10)],
  },
  {
    key: "gym-upper",
    name: "Upper body",
    setting: "GYM",
    type: "STRENGTH",
    level: "intermediate",
    estMinutes: 60,
    summary: "Chest, back, shoulders and arms. Pair with Lower body for a four-day split.",
    items: [
      reps("barbell-bench-press", 4, 6, 8),
      reps("barbell-row", 4, 6, 8),
      reps("dumbbell-shoulder-press", 3, 8, 10),
      reps("lat-pulldown", 3, 10, 12),
      reps("dumbbell-lateral-raise", 3, 12, 15),
      reps("dumbbell-curl", 3, 10, 12),
      reps("triceps-pushdown", 3, 10, 12),
    ],
  },
  {
    key: "gym-lower",
    name: "Lower body",
    setting: "GYM",
    type: "STRENGTH",
    level: "intermediate",
    estMinutes: 60,
    summary: "Squat, hinge and single-leg work, finished with calves. Pair with Upper body.",
    items: [
      reps("barbell-back-squat", 4, 6, 8),
      reps("romanian-deadlift", 3, 8, 10),
      reps("leg-press", 3, 10, 12),
      reps("leg-curl", 3, 10, 12),
      reps("standing-calf-raise", 3, 12, 15),
    ],
  },

  // ── Home: bodyweight, dumbbells or a kettlebell ─────────────────────
  {
    key: "home-dumbbells",
    name: "Home dumbbell full body",
    setting: "HOME",
    type: "STRENGTH",
    level: "beginner",
    estMinutes: 40,
    summary: "A pair of dumbbells and some floor space: squat, press, row, lunge, shoulders and a plank.",
    items: [
      reps("goblet-squat", 3, 10, 12),
      reps("dumbbell-floor-press", 3, 8, 12),
      reps("dumbbell-bent-over-row", 3, 10, 12),
      reps("dumbbell-walking-lunge", 2, 10),
      reps("dumbbell-lateral-raise", 2, 12, 15),
      hold("plank", 3, 30),
    ],
  },
  {
    key: "home-full-body",
    name: "Home full body",
    setting: "HOME",
    type: "STRENGTH",
    level: "beginner",
    estMinutes: 25,
    summary: "No equipment: squats, push-ups, bridges, a back move and a plank.",
    items: [reps("bodyweight-squat", 3, 12, 15), reps("push-up", 3, 8, 12), reps("glute-bridge", 3, 15), reps("superman", 3, 10), hold("plank", 3, 30)],
  },
  {
    key: "home-upper",
    name: "Home upper body",
    setting: "HOME",
    type: "STRENGTH",
    level: "intermediate",
    estMinutes: 25,
    summary: "Push-ups and pike push-ups for chest and shoulders, with back and core work.",
    items: [reps("push-up", 4, 10, 15), reps("pike-push-up", 3, 6, 10), reps("superman", 3, 12), hold("side-plank", 2, 30), hold("hollow-hold", 3, 20)],
  },
  {
    key: "home-lower",
    name: "Home lower body",
    setting: "HOME",
    type: "STRENGTH",
    level: "beginner",
    estMinutes: 25,
    summary: "Legs and glutes with no equipment, finished with a wall sit.",
    items: [reps("bodyweight-squat", 4, 15, 20), reps("reverse-lunge", 3, 10, 12), reps("glute-bridge", 3, 15, 20), reps("bodyweight-calf-raise", 3, 20), hold("wall-sit", 3, 45)],
  },
  {
    key: "home-core",
    name: "Core",
    setting: "HOME",
    type: "STRENGTH",
    level: "beginner",
    estMinutes: 15,
    summary: "Five core moves you can do on a bedroom floor.",
    items: [hold("plank", 3, 40), reps("dead-bug", 3, 10), reps("bird-dog", 3, 10), hold("side-plank", 2, 30), hold("hollow-hold", 3, 20)],
  },
  {
    key: "home-hiit",
    name: "Home conditioning circuit",
    setting: "HOME",
    type: "CONDITIONING",
    level: "intermediate",
    estMinutes: 20,
    summary: "Four rounds of five moves, short rests between moves. Gets your heart rate up with no kit.",
    items: [hold("jumping-jack", 4, 40), reps("burpee", 4, 10), hold("mountain-climber", 4, 40), reps("bodyweight-squat", 4, 15), hold("high-knees", 4, 30)],
  },
];

const BY_KEY = new Map(EXERCISES.map((e) => [e.key, e]));
const ROUTINES_BY_KEY = new Map(ROUTINES.map((r) => [r.key, r]));

export const getExercise = (key: string): Exercise | undefined => BY_KEY.get(key);
export const getRoutine = (key: string): Routine | undefined => ROUTINES_BY_KEY.get(key);
export const needsNoEquipment = (e: Exercise): boolean => e.equipment.length === 0;

/** Light kit people keep at home. Benches, racks, barbells, machines and bars stay gym-only. */
export const HOME_EQUIPMENT: readonly Equipment[] = ["dumbbell", "kettlebell"];
/** True when an exercise is bodyweight or uses only home kit (D20, amended). */
export const homeFriendly = (e: Exercise): boolean => e.equipment.every((k) => HOME_EQUIPMENT.includes(k));
