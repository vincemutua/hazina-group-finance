// Name handling for matching M-PESA senders to known payers.

/** "  Mary  w. Njeri " -> "MARY W NJERI": upper-case, punctuation dropped, single spaces. */
export function normalizeName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Last three visible digits of a masked phone ("0712***678" -> "678"), used to tell same-name payers apart. */
export function phoneTail(masked: string | null | undefined): string {
  const digits = (masked ?? "").replace(/\D/g, "");
  return digits.slice(-3);
}

/** "MARY W NJERI" -> "Mary W Njeri" for display and for new member names. */
export function titleCase(name: string): string {
  return normalizeName(name)
    .toLowerCase()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/** Edit distance, for small spelling differences ("NJERY" vs "NJERI"). */
function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

/** How well two name parts match: 1 exact, 0.8 initial ("W" vs "WANJIRU"), 0.7 near-spelling, else 0. */
function tokenScore(a: string, b: string): number {
  if (a === b) return 1;
  if ((a.length === 1 && b.startsWith(a)) || (b.length === 1 && a.startsWith(b))) return 0.8;
  if (a.length >= 4 && b.length >= 4 && editDistance(a, b) <= 1) return 0.7;
  return 0;
}

export type NameMatch = {
  /** 0..1 overall similarity (matched parts over the longer name's parts). */
  score: number;
  /** Every part of the shorter name found a partner in the longer one. */
  covers: boolean;
};

/**
 * Order-insensitive name comparison built for M-PESA names:
 * "MARY W NJERI" ~ "MARY WANJIRU NJERI" (0.93), "JOHN KAMAU" = "JOHN KAMAU" (1),
 * "KELVIN ODHIAMBO" vs "WINNIE K ODHIAMBO" (0.6, not the same person).
 */
export function compareNames(a: string, b: string): NameMatch {
  const ta = normalizeName(a).split(" ").filter(Boolean);
  const tb = normalizeName(b).split(" ").filter(Boolean);
  if (!ta.length || !tb.length) return { score: 0, covers: false };
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  const used = new Set<number>();
  let total = 0;
  let matched = 0;
  // Greedy: exact matches first, then initials and near-spellings.
  for (const pass of [1, 0.7]) {
    short.forEach((t, i) => {
      if (used.has(-1 - i)) return;
      let best = -1;
      let bestScore = 0;
      long.forEach((u, j) => {
        if (used.has(j)) return;
        const s = tokenScore(t, u);
        if (s >= pass && s > bestScore) [best, bestScore] = [j, s];
      });
      if (best >= 0) {
        used.add(best);
        used.add(-1 - i);
        total += bestScore;
        matched++;
      }
    });
  }
  return { score: total / long.length, covers: matched === short.length };
}

/** Last name part ("MARY W NJERI" -> "NJERI"), used for same-surname hints. */
export function surname(name: string): string {
  return normalizeName(name).split(" ").at(-1) ?? "";
}

/**
 * Phone numbers are kept in M-PESA statement style, "0712***678", whatever form they arrive in
 * ("0712345678", "+254712345678", "254712***678"). Partly masked input keeps its visible digits.
 * Returns "" when there's nothing usable.
 */
export function maskPhone(raw: string): string {
  let s = raw.replace(/[\s-]/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  if (s.startsWith("254")) s = "0" + s.slice(3);
  if (!/^0[17][\d*]{8}$/.test(s)) return "";
  return `${s.slice(0, 4)}***${s.slice(-3)}`;
}
