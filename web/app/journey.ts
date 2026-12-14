// Mirror api/journey.py. The replay test exercises both public clients.
export type Pair = [string, string];
export type Profile = {source: "hi" | "en"; course: string; mode: string; gender?: "f" | "m" | "neutral"};
export type Item = {
  id: string; unit: number; order: number; native?: string; roman: string; meaning: Pair; hindiVariants?: string | null;
  example: Pair; targetExample?: string[]; usage: Pair; familiar?: string; status: string; audio?: string; audioKind?: string; audioProvider?: string | null;
};
type Art = "arch" | "kolam" | "star8" | "lamp" | "chest";
type Stamp = {label: Pair; art: Art};
type Leg = {id: string; place: Pair; region: Pair; story: Pair; units: number[]; art: Art; stamp: Stamp};
export type Node = {id: string; unit: number; number: number; title: Pair; state: string; stars: number};
export type Curriculum = {legs: Leg[]; units: Record<string, {title: Pair; goals: Pair[]; entries: Item[]}>};
export type Mode = "normal" | "placement";
export type Summary = {accuracy: number; stars: number; passed: boolean; xp: number; items: Item[]};
type Quiz = {kind: string; prompt: string; options: string[]; pairs?: string[]; count?: number;
  context?: string; audio?: string; audioKind?: string; audioProvider?: string | null};
type Card = {key: string; stage: string; item: Item; quiz?: Quiz; answer?: string; retry?: Card | null};
type Attempt = {node: string; mode: Mode; number: number; unit: number; seed: number; cards: Card[];
  base: number; cursor: number; correct: number; begun: number; activeAt: number; items: Item[];
  ratings: Record<string, string>; goal: Pair; summary?: Summary};
export type State = {done: Record<string, number>; known: Record<string, {type: string; due: number; early?: boolean}>; attempt: Attempt | null; parked?: Attempt | null};
export type Activity = {
  node: string; mode: Mode; number: number; goal: Pair; progress: number; total: number; extra: number;
  firstRecall?: boolean; questionCount: number; key?: string; stage?: string; summary?: Summary; quiz?: Quiz; item?: Item;
};
export const fresh = (): State => ({done: {}, known: {}, attempt: null, parked: null});
const day = 86400;

export function journeyPath(course: Curriculum, state: State) {
  let current: Node | null = null;
  const legs = course.legs.map(leg => {
    const nodes = leg.units.flatMap(unit => [1, 2, 3, 4].map(number => {
      const id = `${unit}-${number}`;
      const stars = state.done[id] || 0;
      const node: Node = {id, unit, number, title: course.units[unit].title,
        state: stars ? "completed" : "locked", stars};
      if (!stars && !current) {
        node.state = "current";
        current = node;
      }
      return node;
    }));
    return {...leg, nodes, done: nodes.filter(node => node.state === "completed").length};
  });
  return {legs, current: current as Node | null, stamps: legs.filter(leg => leg.done === leg.nodes.length).map(leg => leg.stamp)};
}

function random(seed: number) {
  return <T>(values: T[]) => {
    const output = [...values];
    for (let index = output.length - 1; index > 0; index--) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const swap = seed % (index + 1);
      [output[index], output[swap]] = [output[swap], output[index]];
    }
    return output;
  };
}

export function hindi(value: string, gender?: Profile["gender"]) {
  return value.replace(/\{([^|{}]+)\|([^|{}]+)\|([^|{}]+)\}/g,
    (_match, female, male, neutral) => gender === "f" ? female : gender === "m" ? male : neutral);
}

function local(pair: Pair, profile: Profile) {
  return profile.source === "hi" ? hindi(pair[1], profile.gender) : pair[0];
}

function meaningFor(entry: Item, profile: Profile) {
  return profile.source === "hi" && entry.hindiVariants ? hindi(entry.hindiVariants, profile.gender) : local(entry.meaning, profile);
}

function* combinations<T>(values: T[], size: number, start = 0, prefix: T[] = []): Generator<T[]> {
  if (!size) {
    yield prefix;
    return;
  }
  for (let i = start; i <= values.length - size; i++) yield* combinations(values, size - 1, i + 1, [...prefix, values[i]]);
}

function questions(items: Item[], prior: Item[], review: Item[], profile: Profile, seed: number, assessment: boolean, widen = false) {
  const shuffle = random(seed);
  const pool = [...items, ...prior];
  const used = new Set<string>();
  const optionSets = new Set<string>();
  const situation = (entry: Item) => local(entry.example, profile);
  function reserve(options: string[]) {
    const signature = JSON.stringify([...options].sort());
    if (optionSets.has(signature)) return false;
    optionSets.add(signature);
    return true;
  }
  const meaning = (entry: Item) => meaningFor(entry, profile);
  const wordsFor = (entry: Item) => entry.roman.replace(/^[?.!]+|[?.!]+$/g, "").split(/\s+/);

  function make(entry: Item, stage: string, kind: string, key: string): Card {
    const production = ["produce", "context", "build"].includes(kind);
    const field = production ? (other: Item) => other.roman : kind === "situation" ? situation : meaning;
    const wanted = field(entry);
    const alternatives = shuffle(pool.filter(other => other.id !== entry.id))
      .sort((a, b) => Number(a.unit !== entry.unit) - Number(b.unit !== entry.unit));
    const values = [...new Set(alternatives.map(field).filter(value => value !== wanted))];
    const quiz: Quiz = {kind, prompt: entry.roman, options: []};
    if (kind === "match") {
      for (const [first, second] of combinations(alternatives, 2)) {
        const partners = [entry, first, second];
        const ordered = partners.map(meaning);
        if (new Set(ordered).size !== 3 || new Set(partners.map(p => p.roman)).size !== 3 || !reserve(ordered)) continue;
        Object.assign(quiz, {prompt: "", pairs: partners.map(p => p.roman), options: shuffle(ordered)});
        return {key, item: entry, stage, quiz, answer: ordered.join(" | ")};
      }
      kind = quiz.kind = "recognize";
    }
    if (kind === "build") {
      const words = wordsFor(entry);
      const decoys = [...new Set(alternatives.flatMap(wordsFor).filter(word => !words.includes(word)))];
      if (words.length >= 3) {
        for (const size of [2, 1]) {
          for (const decoy of combinations(decoys, size)) {
            const options = [...words, ...decoy];
            if (!reserve(options)) continue;
            Object.assign(quiz, {prompt: meaning(entry), options: shuffle(options), count: words.length});
            return {key, item: entry, stage, quiz, answer: words.join(" ")};
          }
        }
      }
      kind = quiz.kind = "context";
    }
    let choices: string[] | undefined;
    for (const size of [3, 2, 1]) {
      for (const candidate of combinations(values, size)) {
        const signature = JSON.stringify([...candidate].sort());
        if (used.has(signature) || !reserve([wanted, ...candidate])) continue;
        choices = candidate;
        used.add(signature);
        break;
      }
      if (choices) break;
    }
    if (!choices) {
      if (widen && kind !== "situation") return make(entry, stage, "situation", key);
      throw new Error("Insufficient distinct distractors");
    }
    quiz.options = shuffle([wanted, ...choices]);
    if (kind === "produce" || kind === "context") quiz.prompt = meaning(entry);
    if (kind === "context") Object.assign(quiz, {prompt: "", context: local(entry.example, profile)});
    if (kind === "listen") Object.assign(quiz, {prompt: "", audio: entry.audio, audioKind: entry.audioKind ?? null, audioProvider: entry.audioProvider ?? null});
    return {key, item: entry, stage, quiz, answer: wanted};
  }

  const shuffled = shuffle(items);
  if (assessment) return shuffled.map((entry, i) => make(entry, "assessment", i % 2 ? "produce" : "recognize", `q${i}`));
  const focus = Array.from({length: 12}, (_, i) => shuffled[i % shuffled.length]);
  shuffle(review).slice(0, 2).forEach((entry, i) => {focus[i ? 11 : 8] = entry;});
  const audible = focus.slice(4, 9).find(entry => entry.audio);
  if (audible) focus[5] = audible;
  const buildable = shuffled.find(entry => entry.roman.split(/\s+/).length >= 3);
  if (buildable) focus[10] = buildable;
  const kinds = ["recognize", "recognize", "recognize", "recognize", "produce", audible ? "listen" : "produce",
    "recognize", "match", widen ? "situation" : "produce", "context", "build", "context"];
  const cards = focus.map((entry, i) => make(entry, i < 4 ? "warmup" : i < 9 ? "practice" : "use", kinds[i], `q${i}`));
  cards.forEach((card, i) => {
    try {
      card.retry = make(card.item, "retry", ["produce", "context", "build"].includes(kinds[i]) ? "recognize" : "produce", `r${i}`);
    } catch {
      card.retry = null;
    }
  });
  return cards;
}

export function start(course: Curriculum, state: State, profile: Profile, nodeId: string, mode: Mode, seed: number, now: number) {
  const {current} = journeyPath(course, state);
  const active = state.attempt;
  if (active?.node === nodeId && active.mode === mode && !active.summary) return active;
  const parked = state.parked;
  if (parked?.node === nodeId && mode === "normal") {
    state.attempt = parked;
    state.parked = null;
    return parked;
  }
  if (!current || current.id !== nodeId || (mode === "placement" && current.number === 4)) throw new Error("lesson_locked");
  const unit = course.units[current.unit];
  const {number} = current;
  const assess = mode === "placement" || number === 4;
  const items = assess ? unit.entries : unit.entries.slice([0, 4, 7][number - 1], [4, 7, 10][number - 1]);
  if (items.length < 2) throw new Error("course_missing");
  if (number === 4 && mode !== "placement" && items.some(entry => !state.known[entry.id]))
    throw new Error("lesson_locked");
  const mine = new Set(items.map(entry => entry.id));
  const prior = Object.values(course.units).flatMap(group => group.entries)
    .filter(entry => state.known[entry.id] && !mine.has(entry.id))
    .sort((a, b) => a.unit - b.unit || a.order - b.order || (a.id < b.id ? -1 : Number(a.id > b.id)));
  const due = prior.filter(entry => state.known[entry.id].due <= now);
  const early = due.filter(entry => state.known[entry.id].early);
  const cards = questions(items, prior, early.length ? early : due.length ? due : prior, profile, seed, assess, number === 1 && !assess);
  if (!assess) cards.unshift(...items.flatMap((item, i) =>
    [{key: `m${i}`, stage: "meet", item}, {key: `c${i}`, stage: "recall", item}]));
  const attempt: Attempt = {node: nodeId, mode, number, unit: current.unit, seed, cards, base: cards.length,
    cursor: 0, correct: 0, begun: now, activeAt: now, items, ratings: {}, goal: assess ? unit.title : unit.goals[number - 1]};
  if (mode === "placement" && active?.mode === "normal" && !active.summary) state.parked = active;
  state.attempt = attempt;
  return attempt;
}

function publicItem(item: Item, profile: Profile): Item {
  const result: Item = {...item, meaning: [item.meaning[0], meaningFor(item, {...profile, source: "hi"})]};
  delete result.hindiVariants;
  if (profile.mode === "speak") delete result.native;
  return result;
}

export function snapshot(attempt: Attempt, profile: Profile): Activity {
  const {node, mode, number, goal, cursor, cards, base, summary, seed} = attempt;
  const result = {node, mode, number, goal, progress: cursor, total: cards.length, extra: cards.filter(card => card.stage === "retry").length,
    questionCount: number !== 4 && mode === "normal" ? 12 : base};
  if (summary) return {...result, summary};
  const card = cards[cursor];
  return {...result, ...(card.stage === "recall" ? {firstRecall: !Object.keys(attempt.ratings).length} : {}), key: `${seed}:${card.key}`, stage: card.stage,
    ...(card.quiz ? {quiz: card.quiz} : {item: publicItem(card.item, profile)})};
}

export function act(state: State, attempt: Attempt, profile: Profile, data: {key: string; answer: string}, now: number) {
  if (snapshot(attempt, profile).key !== data.key) throw new Error("activity_changed");
  const card = attempt.cards[attempt.cursor];
  const {item} = card;
  let feedback: {correct: boolean; answer: string} | null = null;
  if (card.stage === "recall") {
    const grade = data.answer === "remembered" ? "got-it" : data.answer === "again" ? "almost" : data.answer;
    if (!["got-it", "almost", "forgot", "skip", "spoken"].includes(grade)) throw new Error("activity_changed");
    attempt.ratings[item.id] = grade;
    const known = state.known[item.id] ??= {type: "taught", due: now + day};
    if (grade === "almost") known.due = Math.min(known.due, now + day / 4);
    if (grade === "forgot") {
      Object.assign(known, {due: now, early: true});
      attempt.cards.splice(attempt.cursor + 1, 0, {key: "review-" + card.key, stage: "revisit", item});
    }
  }
  if (card.quiz) {
    if (attempt.mode !== "placement" && !state.known[item.id]) throw new Error("activity_changed");
    const correct = card.answer === data.answer;
    feedback = {correct, answer: card.answer!};
    if (card.stage !== "retry") attempt.correct += Number(correct);
    if (!correct && card.retry && attempt.cards.filter(c => c.stage === "retry").length < 3) attempt.cards.push(card.retry);
    if (correct && state.known[item.id] && !["forgot", "almost"].includes(attempt.ratings[item.id])) {
      state.known[item.id].due = now + day;
      delete state.known[item.id].early;
    }
  }
  attempt.cursor++;
  if (attempt.cursor === attempt.cards.length) {
    const count = attempt.mode === "placement" || attempt.number === 4 ? attempt.base : 12;
    const raw = 100 * attempt.correct;
    const accuracy = Math.floor(raw / count);
    const threshold = attempt.mode === "placement" ? 90 : attempt.number === 4 ? 80 : 0;
    const passed = raw >= threshold * count;
    const stars = accuracy >= 90 ? 3 : accuracy >= 75 ? 2 : 1;
    let xp = passed ? 10 * stars : 0;
    if (passed) {
      if (attempt.mode === "placement") {
        attempt.items.forEach(entry => {state.known[entry.id] = {type: "placement-known", due: now + day};});
        xp = 0;
        state.parked = null;
        [1, 2, 3, 4].forEach(number => {
          const key = `${attempt.unit}-${number}`;
          if (!state.done[key]) {
            state.done[key] = stars;
            xp += 10 * stars;
          }
        });
      } else state.done[attempt.node] = stars;
    }
    attempt.summary = {accuracy, stars, passed, xp,
      items: passed ? attempt.items.map(entry => publicItem(entry, profile)) : []};
  }
  return feedback;
}
