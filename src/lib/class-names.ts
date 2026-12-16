// Copy of edumasterBackend/src/api/v1/utils/class-names.ts — keep the two the same.
/**
 * Reading Nigerian class names, whatever a school calls them:
 *
 *   Creche / Playgroup / Pre-nursery            → CRECHE
 *   Nursery 1, KG 1, Lower Basic 1              → NURSERY 1
 *   Primary 1, Basic 1, Middle Basic 1, Grade 1 → PRIMARY 1
 *   JSS 1, JS1, Basic 7, Upper Basic 1          → JSS 1
 *   SSS 1, SS1, Senior Secondary 1, SHS 1       → SSS 1
 *
 * Anything after the number is the arm ("JSS 1 Gold", "Basic 7A" → arm "gold", "a").
 * Used for promotion order, registration-number class codes, practice levels
 * and matching class names in bulk imports, so "JSS 1" and "Basic 7" are the same class.
 */

export type Stage = "CRECHE" | "NURSERY" | "PRIMARY" | "JSS" | "SSS";
export const STAGE_ORDER: Record<Stage, number> = { CRECHE: 0, NURSERY: 1, PRIMARY: 2, JSS: 3, SSS: 4 };
export const STAGE_LABEL: Record<Stage, string> = { CRECHE: "Creche", NURSERY: "Nursery", PRIMARY: "Primary", JSS: "JSS", SSS: "SSS" };

export interface ParsedClass {
  stage: Stage;
  /** Year within the stage (JSS 2 → 2); 0 when the name has no number (e.g. "Creche"). */
  num: number;
  /** What's left after the stage and number, lower case, letters and digits only ("gold", "a"). */
  arm: string;
  /** "JSS-2": the same for "JSS 2 Gold", "JS2", "Basic 8" and "Upper Basic 2". */
  key: string;
  /** For sorting: stage × 100 + year. */
  rank: number;
}

const WORD_NUM: Record<string, string> = { ONE: "1", TWO: "2", THREE: "3", FOUR: "4", FIVE: "5", SIX: "6", SEVEN: "7", EIGHT: "8", NINE: "9" };
const N = String.raw`\s*[-.]?\s*(\d{1,2})(?!\d)`;

// Order matters: the more specific names first.
const RULES: Array<{ rx: RegExp; stage: Stage | ((n: number) => [Stage, number]); optionalNum?: boolean }> = [
  { rx: new RegExp(String.raw`\b(?:CRECHE|CRÈCHE|PLAY\s*GROUP|PRE\s*-?\s*NURSERY|PRE\s*-?\s*SCHOOL|TODDLERS?)\b(?:${N})?`), stage: "CRECHE", optionalNum: true },
  { rx: new RegExp(String.raw`\bLOWER\s+BASIC${N}`), stage: "NURSERY" },
  { rx: new RegExp(String.raw`\bMIDDLE\s+BASIC${N}`), stage: "PRIMARY" },
  { rx: new RegExp(String.raw`\bUPPER\s+BASIC${N}`), stage: (n) => ["JSS", n >= 7 ? n - 6 : n] },
  { rx: new RegExp(String.raw`\b(?:NURSERY|NUR|KG|KINDERGARTEN|RECEPTION|PRE\s*-?\s*K)${N}`), stage: "NURSERY" },
  { rx: new RegExp(String.raw`\b(?:NURSERY|KINDERGARTEN|RECEPTION)\b`), stage: "NURSERY", optionalNum: true },
  { rx: new RegExp(String.raw`\b(?:J\.?\s?S\.?\s?S|JSS|JS|JHS|JUNIOR(?:\s+SECONDARY)?(?:\s+SCHOOL)?)${N}`), stage: "JSS" },
  { rx: new RegExp(String.raw`\b(?:S\.?\s?S\.?\s?S|SSS|SS|SHS|SENIOR(?:\s+SECONDARY)?(?:\s+SCHOOL)?)${N}`), stage: "SSS" },
  {
    rx: new RegExp(String.raw`\b(?:PRIMARY|PRY|PRI|BASIC|GRADE|YEAR|CLASS)${N}`),
    stage: (n) => (n <= 6 ? ["PRIMARY", n] : n <= 9 ? ["JSS", n - 6] : ["SSS", Math.min(n - 9, 3)]),
  },
];

/** "JSS 2 Gold" → { stage: "JSS", num: 2, arm: "gold", key: "JSS-2", rank: 302 }. Null when it isn't a recognisable class name. */
export function parseClassName(name?: string | null, level?: string | null): ParsedClass | null {
  const raw = String(name ?? "").toUpperCase().replace(/\b(ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE)\b/g, (w) => WORD_NUM[w]);
  // The name decides; the separate "level" field only helps when the name alone isn't enough ("1A" with level "JSS").
  for (const text of [raw, `${String(level ?? "").toUpperCase()} ${raw}`]) {
    for (const r of RULES) {
      const m = text.match(r.rx);
      if (!m) continue;
      const n = m[1] ? Number(m[1]) : 0;
      if (!n && !r.optionalNum) continue;
      const [stage, num] = typeof r.stage === "function" ? r.stage(n) : [r.stage, n];
      const arm = text
        .slice((m.index ?? 0) + m[0].length)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "");
      return { stage, num, arm, key: `${stage}-${num}`, rank: STAGE_ORDER[stage] * 100 + num };
    }
  }
  return null;
}

/** Name text for comparing exact names: capitals, spaces and punctuation ignored ("JSS 1A" = "jss1a"). */
export const squashName = (s?: string | null) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");

export interface ClassLike {
  id: string;
  name: string;
  level?: string | null;
  branchId?: string | null;
}

/**
 * Find the school's class for a name typed in a file. Same name (ignoring capitals
 * and spaces) first, then the same class under another naming ("JSS 1" ↔ "Basic 7",
 * "Nursery 1" ↔ "Lower Basic 1"). Classes in `branchId` are preferred.
 * Returns the class, or why it couldn't pick one.
 */
export function matchClass<T extends ClassLike>(typed: string, classes: Array<T>, branchId?: string | null): { cls: T } | { error: string } {
  const inBranch = branchId ? classes.filter((c) => c.branchId === branchId) : [];
  const pools = inBranch.length ? [inBranch, classes] : [classes];
  const want = squashName(typed);
  const p = parseClassName(typed);
  const names = (list: Array<T>) => list.map((c) => c.name).join(", ");

  // The chosen branch first (exact name, then the same class named differently), then all branches.
  for (const pool of pools) {
    const exact = pool.filter((c) => squashName(c.name) === want);
    if (exact.length === 1) return { cls: exact[0] };
    if (exact.length > 1) return { error: `"${typed}" is in more than one branch. Choose the branch at the top before importing.` };
    if (!p) continue;
    const same = pool.filter((c) => parseClassName(c.name, c.level)?.key === p.key);
    if (!same.length) continue;
    const sameArm = same.filter((c) => parseClassName(c.name, c.level)!.arm === p.arm);
    if (sameArm.length === 1) return { cls: sameArm[0] };
    if (sameArm.length > 1) return { error: `"${typed}" is in more than one branch. Choose the branch at the top before importing.` };
    if (same.length === 1 && (!p.arm || !parseClassName(same[0].name, same[0].level)!.arm)) return { cls: same[0] };
    if (same.length === 1) return { error: `Class "${typed}" isn't one of your classes. Did you mean ${same[0].name}?` };
    return { error: `"${typed}" could be ${names(same)}. Write the class exactly as it is in Schola.` };
  }
  return { error: `Class "${typed}" isn't one of your classes` };
}

/** The "Level" shown on the Classes page for each stage. */
export const LEVEL_LABEL: Record<Stage, string> = { CRECHE: "Creche", NURSERY: "Nursery", PRIMARY: "Primary", JSS: "Junior Secondary", SSS: "Senior Secondary" };

/** "Basic 8 Gold" → "Junior Secondary"; null when the name isn't recognised. */
export const levelOfName = (name?: string | null) => {
  const p = parseClassName(name);
  return p ? LEVEL_LABEL[p.stage] : null;
};

/**
 * Same class, another naming style:
 *  - "standard": Nursery 1 · Primary 1 · JSS 1 · SSS 1
 *  - "basic":    Nursery 1 · Basic 1 · Basic 7 · SSS 1
 *  - "lmb":      Lower Basic 1 · Middle Basic 1 · Basic 7 · SSS 1
 * The arm is kept ("JSS 1 Gold" → "Basic 7 Gold"). Names that aren't recognised stay as they are.
 */
export type NamingStyle = "standard" | "basic" | "lmb";
export function restyleClassName(name: string, style: NamingStyle): string {
  const p = parseClassName(name);
  if (!p || !p.num) return name;
  const armMatch = name.match(/\d{1,2}(?!\d)\s*(.*)$/);
  const arm = armMatch?.[1]?.trim() ? ` ${armMatch[1].trim()}` : "";
  if (p.stage === "NURSERY") return `${style === "lmb" ? "Lower Basic" : "Nursery"} ${p.num}${arm}`;
  if (p.stage === "PRIMARY") return `${style === "standard" ? "Primary" : style === "basic" ? "Basic" : "Middle Basic"} ${p.num}${arm}`;
  if (p.stage === "JSS") return style === "standard" ? `JSS ${p.num}${arm}` : `Basic ${p.num + 6}${arm}`;
  return name;
}
