import {act, fresh, journeyPath, snapshot, start, type Curriculum, type Mode, type State} from "./journey.ts";
// The Pages build stores guest progress locally. The regular web app uses the API.
const storageKey = "bhasha.pages.progress.v1";
const steps = ["SEE", "HEAR", "UNDERSTAND", "REPEAT", "USE", "QUIZ"] as const;
type Pair = [string, string];
type Profile = import("./journey.ts").Profile;
type Item = {id: string; native?: string; speech?: string; status: string; usage: Pair};
type Question = {kind: string; prompt: string; options?: string[]; pairs?: string[]};
type Entry = {item: Item; questions: [[Question, string], [Question, string]]};
type Unit = {id: number; title: Pair; entries: Entry[]};
type Catalog = {
  courses: {id: string}[];
  units: Record<string, Unit[]>;
  journeys: Record<string, Curriculum>;
  loanwords: Record<string, unknown[]>;
  cognates: Record<string, {roman: string; familiar: string}[]>;
};
type Progress = {step: number; misses: number; mastered: boolean};
type Activity = {
  step?: typeof steps[number]; id?: string; item?: Item; status?: string;
  quiz?: Question; complete?: boolean; progress: number; totalSteps: number;
};
type Day = {seconds: number; misses: number};
type Save = {
  profile?: Profile;
  progress: Record<string, Progress>;
  days: Record<string, Day>;
  activeAt?: number;
  journeys?: Record<string, State>;
};
type Answer = {item: string; step: string; answer: string};

let curriculum: Promise<Catalog> | undefined;
function catalog() {
  curriculum ??= fetch((process.env.NEXT_PUBLIC_BASE_PATH || "") + "/demo-courses.json")
    .then(response => {
      if (!response.ok) throw new Error("network");
      return response.json() as Promise<Catalog>;
    })
    .catch(() => {
      curriculum = undefined;
      throw new Error("network");
    });
  return curriculum;
}

const newProgress: Progress = {step: 0, misses: 0, mastered: false};
const read = (save: Save, entry: Entry) => save.progress[entry.item.id] || newProgress;
const dayKey = (timestamp: number) => new Date(timestamp + 330 * 60_000).toISOString().slice(0, 10);

function stats(save: Save) {
  const mastered = Object.values(save.progress).filter(progress => progress.mastered).length;
  let timestamp = Date.now();
  const today = save.days[dayKey(timestamp)];
  if (!today) timestamp -= 86_400_000;
  let streak = 0;
  while (save.days[dayKey(timestamp)]) {
    streak++;
    timestamp -= 86_400_000;
  }
  return {xp: mastered * 10, coins: mastered * 2, hearts: Math.max(0, 5 - (today?.misses || 0)),
    streak, minutes: Math.floor((today?.seconds || 0) / 60), achievement: mastered >= 10 ? "first_words" : null};
}

function questionIndex(save: Save) {
  return save.profile?.source === "hi" ? 1 : 0;
}

function activity(save: Save, unit: Unit): Activity {
  const counts = {
    progress: unit.entries.reduce((sum, entry) => {
      const progress = read(save, entry);
      return sum + progress.step + Number(progress.mastered);
    }, 0),
    totalSteps: unit.entries.length * steps.length,
  };
  const teaching = unit.entries.find(entry => read(save, entry).step < 5);
  if (teaching) {
    const item = {...teaching.item, speech: teaching.item.native};
    if (save.profile?.mode === "speak") delete item.native;
    return {...counts, item, step: steps[read(save, teaching).step]};
  }
  const pending = unit.entries.filter(entry => !read(save, entry).mastered)
    .sort((a, b) => read(save, a).misses - read(save, b).misses);
  const test = pending[0];
  if (!test) return {...counts, complete: true};
  return {...counts, step: "QUIZ", id: test.item.id, status: test.item.status, quiz: test.questions[questionIndex(save)][0]};
}

function load(): Save | undefined {
  const value = localStorage.getItem(storageKey);
  return value ? JSON.parse(value) as Save : undefined;
}
function persist(save: Save) {
  localStorage.setItem(storageKey, JSON.stringify(save));
}
function canonical(text: string) {
  return text.normalize("NFC").toLowerCase().trim().replace(/\s+/g, " ");
}

export async function demoRequest(path: string, method: string, data?: unknown): Promise<unknown> {
  if (path === "/guest" && method === "POST") {
    if (!load()) persist({progress: {}, days: {}});
    return {ok: true};
  }
  const content = await catalog();
  if (path === "/courses") return content.courses;
  const save = load();
  if (!save) throw new Error("sign_in");
  if (path === "/me" && method === "DELETE") {
    localStorage.removeItem(storageKey);
    return {ok: true};
  }
  if (path === "/profile" && method === "PUT") {
    const profile = data as Profile;
    if (!content.units[profile.course]) throw new Error("course_missing");
    persist({...save, profile});
    return {ok: true};
  }
  const course = save.profile?.course || "";
  const units = content.units[course] || [];
  const curriculum = content.journeys[course];
  const state = save.journeys?.[course] || fresh();
  if (path === "/journey") {
    const route = journeyPath(curriculum, state);
    const active = state.attempt;
    const resume = active && !active.summary && route.current?.id === active.node
      ? {node: active.node, mode: active.mode} : null;
    const overall = stats(save);
    overall.xp += Object.values(save.journeys || {}).reduce((sum, progress) =>
      sum + Object.values(progress.done).reduce((total, stars) => total + stars * 10, 0), 0);
    return {...route, resume, stats: overall};
  }
  if (path.startsWith("/session/")) {
    const [endpoint, query] = path.split("?");
    const [, , node, mode] = endpoint.split("/") as [string, string, string, Mode];
    if (!save.profile || !curriculum || !["normal", "placement"].includes(mode)) throw new Error("course_missing");
    const profile = save.profile;
    const now = Math.floor(Date.now() / 1000);
    save.journeys = {...save.journeys, [course]: state};
    if (method === "GET") {
      const existing = state.attempt;
      if (query === "view=1" && existing?.node === node && existing.mode === mode && existing.summary)
        return snapshot(existing, profile);
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const attempt = start(curriculum, state, profile, node, mode, seed, now);
      attempt.activeAt = now;
      persist(save);
      return snapshot(attempt, profile);
    }
    const attempt = state.attempt;
    if (!attempt || attempt.node !== node || attempt.mode !== mode) throw new Error("activity_changed");
    const feedback = act(state, attempt, profile, data as {key: string; answer: string}, now);
    const today = dayKey(now * 1000);
    const day = save.days[today] || {seconds: 0, misses: 0};
    day.seconds += Math.max(0, Math.min(90, now - attempt.activeAt));
    save.days[today] = day;
    attempt.activeAt = now;
    persist(save);
    return {next: snapshot(attempt, profile), feedback};
  }
  if (path.startsWith("/loanwords/")) return content.loanwords[path.split("/")[2]] || [];
  if (path === "/me") {
    return {profile: save.profile || {}, stats: stats(save), units: units.map(unit => ({
      id: unit.id, title: unit.title, total: unit.entries.length,
      done: unit.entries.filter(entry => read(save, entry).mastered).length,
    }))};
  }
  if (path.startsWith("/cognates/")) return content.cognates[path.split("/")[2]] || [];
  if (path === "/game") {
    const learned = units.flatMap(unit => unit.entries).filter(entry => read(save, entry).mastered || state.known[entry.item.id]);
    for (let index = learned.length - 1; index > 0; index--) {
      const swap = Math.floor(Math.random() * (index + 1));
      [learned[index], learned[swap]] = [learned[swap], learned[index]];
    }
    return learned.slice(0, 6).map(entry => entry.item);
  }
  if (path === "/game/intro") return units[0]?.entries.slice(0, 6).map(entry=>entry.item) || [];
  const unit = units.find(candidate => path === "/lesson/" + candidate.id);
  if (!unit) throw new Error("course_missing");
  const next = activity(save, unit);
  if (method === "GET") {
    persist({...save, activeAt: Date.now()});
    return next;
  }
  const answer = data as Answer;
  const expected = next.id || next.item?.id;
  const entry = unit.entries.find(candidate => candidate.item.id === expected);
  if (!entry || answer.item !== expected || answer.step !== next.step) throw new Error("activity_changed");
  const progress = {...read(save, entry)};
  let feedback = null;
  const now = Date.now();
  const today = dayKey(now);
  const day = {...(save.days[today] || {seconds: 0, misses: 0})};
  day.seconds += Math.max(0, Math.min(90, Math.floor((now - (save.activeAt || now)) / 1000)));
  if (next.step === "QUIZ") {
    const key = entry.questions[questionIndex(save)][1];
    const correct = canonical(answer.answer) === canonical(key);
    progress.mastered = correct;
    if (!correct) { progress.misses++; day.misses++; }
    feedback = {correct, answer: key, usage: entry.item.usage};
  } else {
    progress.step++;
  }
  save.days[today] = day;
  save.progress[entry.item.id] = progress;
  save.activeAt = now;
  persist(save);
  return {next: activity(save, unit), feedback, stats: stats(save)};
}
