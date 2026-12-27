// Writes demo-program.json: a made-up exercise list, a strength program and a class program, in the
// shape packs/programs/layout.ts holds. Run: node make-demo.mjs
import { writeFileSync } from "node:fs";
const names = `Back squat|Legs;Front squat|Legs;Goblet squat|Legs;Box squat|Legs;Split squat|Legs;Bulgarian split squat|Legs;Walking lunge|Legs;Reverse lunge|Legs;Step-up|Legs;Leg press|Legs;Leg curl|Legs;Leg extension|Legs;Calf raise|Legs;Deadlift|Hinge;Romanian deadlift|Hinge;Trap bar deadlift|Hinge;Hip thrust|Hinge;Kettlebell swing|Hinge;Good morning|Hinge;Back extension|Hinge;Nordic curl|Hinge;Bench press|Push;Close-grip bench press|Push;Incline dumbbell press|Push;Dumbbell bench press|Push;Overhead press|Push;Push press|Push;Dumbbell shoulder press|Push;Dip|Push;Push-up|Push;Lateral raise|Push;Triceps pushdown|Push;Pull-up|Pull;Chin-up|Pull;Lat pulldown|Pull;Barbell row|Pull;One-arm dumbbell row|Pull;Seated cable row|Pull;Ring row|Pull;Face pull|Pull;Band pull-apart|Pull;Hammer curl|Pull;Biceps curl|Pull;Plank|Trunk;Side plank|Trunk;Hollow hold|Trunk;Dead bug|Trunk;Pallof press|Trunk;Hanging knee raise|Trunk;Toes to bar|Trunk;Sit-up|Trunk;Farmer carry|Carry;Suitcase carry|Carry;Sled push|Carry;Run|Engine;Row erg|Engine;Bike erg|Engine;Ski erg|Engine;Burpee|Engine;Box jump|Engine;Wall ball|Engine;Thruster|Engine;Double under|Engine;Power clean|Olympic;Hang power clean|Olympic;Power snatch|Olympic;Clean and jerk|Olympic;Hip opener|Warm-up;World's greatest stretch|Warm-up;Glute bridge|Warm-up;Bird dog|Warm-up;Scapular pull-up|Warm-up;Ankle rock|Warm-up;Thoracic rotation|Warm-up`;
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const exercises = names.split(";").map((r) => { const [name, group] = r.split("|"); return { id: slug(name), name, group }; });
const known = new Set(exercises.map((e) => e.id));
const x = (name, sets, extra = {}) => { const id = slug(name); if (!known.has(id)) throw new Error(name); return { exercise: id, sets, ...extra }; };
const n = (count, set) => Array.from({ length: count }, () => ({ ...set }));
const reps = (r, e = {}) => ({ kind: "reps", reps: r, ...e });
const item = (label, exercise, extra = {}) => ({ kind: "all", label, exercises: [exercise], ...extra });

// Strength: 12 weeks, 3 days. Base 1-4, Build 5-8, Peak 9-11, Deload 12.
const main = [[4,8,67.5],[4,8,70],[4,8,72.5],[3,8,65],[5,5,77.5],[5,5,80],[5,5,82.5],[3,5,72.5],[4,3,85],[4,3,87.5],[3,2,92.5],[3,5,60]];
const round = (v) => Math.round(v / 2.5) * 2.5;
const best = { squat: 140, bench: 100, deadlift: 170 };
const week = (w) => {
  const [s, r, p] = main[w]; const easy = w === 3 || w === 7 || w === 11;
  const up = w % 4 * 2.5 + Math.floor(w / 4) * 5; const acc = easy ? 2 : 3;
  const lift = (b) => ({ percent: p, load: round(b * p / 100), rest: 180 });
  return { sessions: [
    { name: "Squat day", focus: "Squat strength", warmup: { text: "5 min easy bike", exercises: [x("Hip opener", [reps(8)], { eachSide: true }), x("Glute bridge", [reps(12)]), x("Ankle rock", [reps(10)], { eachSide: true })] },
      blocks: [
        { label: "A", name: "Strength", items: [item("A1", x("Back squat", n(s, reps(r, { ...lift(best.squat), tempo: "31X1" }), ), { note: "Brace before you unrack" }))] },
        { label: "B", name: "Superset", format: { kind: "rounds", rounds: acc, rest: 90 }, items: [
          item("B1", x("Romanian deadlift", [reps(8, { repsMax: 10, load: 70 + up, rpe: 7 })])),
          item("B2", x("Pull-up", [{ kind: "max", of: "reps", rpe: 8 }]))] },
        { label: "C", name: "Accessories", items: [
          item("C1", x("Bulgarian split squat", n(acc, reps(10, { load: 14 + Math.floor(w / 4) * 2, rest: 60 })), { eachSide: true })),
          item("C2", x("Side plank", n(acc, { kind: "hold", seconds: 30 + w % 4 * 5, rest: 30 }), { eachSide: true }))] }] },
    { name: "Bench day", focus: "Pressing strength", warmup: { text: "3 min easy row", exercises: [x("Band pull-apart", [reps(15)]), x("Scapular pull-up", [reps(8)])] },
      blocks: [
        { label: "A", name: "Strength", items: [item("A1", x("Bench press", n(s, reps(r, { ...lift(best.bench), tempo: "21X1" }))))] },
        { label: "B", name: "Superset", format: { kind: "rounds", rounds: acc, rest: 90 }, items: [
          item("B1", x("Barbell row", [reps(8, { load: 55 + up, rpe: 7.5 })])),
          item("B2", x("Dumbbell shoulder press", [reps(10, { repsMax: 12, load: 16 + Math.floor(w / 4) * 2 })]))] },
        { label: "C", name: "Accessories", items: [
          item("C1", x("Face pull", n(acc, reps(15, { rest: 45 })))),
          item("C2", x("Triceps pushdown", n(acc, reps(12, { rpe: 8, rest: 45 })))),
          item("C3", x("Farmer carry", n(acc, { kind: "distance", metres: 40, load: 24 + Math.floor(w / 4) * 4, rest: 60 })))] }] },
    { name: "Deadlift day", focus: "Pulling strength", warmup: { exercises: [x("Bird dog", [reps(8)], { eachSide: true }), x("World's greatest stretch", [reps(5)], { eachSide: true })] },
      blocks: [
        { label: "A", name: "Strength", items: [item("A1", x("Deadlift", n(Math.min(s, 4), reps(r, lift(best.deadlift))), { coachNote: { text: "Watch the lower back on the last reps. Stop the set if it rounds." } }))] },
        { label: "B", name: "Superset", format: { kind: "rounds", rounds: acc, rest: 75 }, items: [
          item("B1", x("Front squat", [reps(6, { load: 60 + up, rpe: 7 })])),
          item("B2", x("Chin-up", [reps(5, { repsMax: 8 })]))] },
        { label: "C", name: "Finisher", format: { kind: "intervals", rounds: easy ? 4 : 6, work: 30, rest: 60 }, items: [item("C1", x("Bike erg", [{ kind: "time", seconds: 30, rpe: 8 }]))] }] },
  ] };
};
const strength = { title: "Winter strength", kind: "client", layout: { weeks: Array.from({ length: 12 }, (_, w) => week(w)),
  phases: [{ phase: "base", from: 1, to: 4 }, { phase: "build", from: 5, to: 8 }, { phase: "peak", from: 9, to: 11 }, { phase: "deload", from: 12, to: 12 }],
  notes: [{ text: "Retest squat, bench and deadlift the week after this ends." }] } };

// Class: 6 weeks, 2 sessions, no kilograms. Weeks 2-3 and 5 repeat the first week of their phase.
const classWeek = (hard) => ({ sessions: [
  { name: "Strength", warmup: { text: "Row 500 m, then two rounds:", exercises: [x("Goblet squat", [reps(8)]), x("Band pull-apart", [reps(15)])] }, blocks: [
    { label: "A", name: "Strength", roundsText: "About 4 rounds", rounds: 4, loading: hard ? "Wave: round 1 = 6 reps, round 2 = 4, round 3 = 2, round 4 = 6" : undefined, items: [
      item("A1", x("Front squat", hard ? [6, 4, 2, 6].map((r, i) => reps(r, { percent: [70, 78, 85, 70][i] })) : [reps(8, { percent: 65, rpe: 7 })], hard ? { byRound: true } : {})),
      { kind: "progression", label: "A2", progression: "pull-up", from: 1, to: 4, levels: [{ level: 1, sets: [reps(10)] }, { level: 2, sets: [reps(8)] }, { level: 3, sets: [reps(5)] }, { level: 4, sets: [reps(8)] }] }] },
    { label: "B", name: "Conditioning", format: { kind: "amrap", minutes: hard ? 15 : 12 }, items: [
      item("B1", x("Kettlebell swing", [reps(15)])), item("B2", x("Box jump", [reps(10)], { note: "Step down" })), item("B3", x("Run", [{ kind: "distance", metres: 200 }]))] }] },
  { name: "Engine", warmup: { text: "5 min easy, build to a sweat" }, blocks: [
    { label: "A", name: "Skill", format: { kind: "practice", minutes: 10 }, items: [{ kind: "levels", label: "A1", name: "Inverted pull", levels: [
      { level: 1, mode: "one", exercise: x("Ring row", [reps(10)]) }, { level: 3, mode: "alternatives", exercises: [x("Pull-up", [reps(5)]), x("Chin-up", [reps(5)])] }, { level: 5, mode: "together", exercises: [x("Toes to bar", [reps(5)]), x("Pull-up", [reps(5)])] }] }] },
    { label: "B", name: "Every 2 minutes", format: { kind: "everyMinute", every: 2, minutes: hard ? 16 : 12 }, items: [item("B1", x("Power clean", [reps(3, { percent: hard ? 75 : 65 })])), item("B2", x("Burpee", [reps(8)]))] },
    { label: "C", name: "Finish", format: { kind: "forTime", cap: 8 }, items: [item("C1", x("Wall ball", [reps(50)])), item("C2", x("Row erg", [{ kind: "distance", metres: 500 }]))], notes: [{ text: "Break the wall balls early", members: true }] }] }] });
const cls = { title: "Weeknight class", kind: "class", layout: { weeks: [classWeek(false), { repeat: true, sessions: [] }, { repeat: true, sessions: [] }, classWeek(true), { repeat: true, sessions: [] }, classWeek(false)], phases: [{ phase: "base", from: 1, to: 3 }, { phase: "build", from: 4, to: 5 }, { phase: "deload", from: 6, to: 6 }] } };
const data = { note: "Made-up demo data.", exercises,
  phases: [["base", "Base"], ["build", "Build"], ["peak", "Peak"], ["deload", "Deload"], ["test", "Test"]].map(([id, name]) => ({ id, name })),
  progressions: [{ id: "pull-up", name: "Pull-up", levels: [{ exercise: "ring-row" }, { exercise: "lat-pulldown" }, { exercise: "chin-up" }, { exercise: "pull-up" }] }],
  bests: { "back-squat": 140, "bench-press": 100, deadlift: 170, "front-squat": 115, "overhead-press": 62.5 },
  programs: [strength, cls] };
writeFileSync(new URL("./demo-program.json", import.meta.url), `${JSON.stringify(data, null, 1)}\n`);
console.log(exercises.length, "exercises;", strength.layout.weeks.length, "weeks");
