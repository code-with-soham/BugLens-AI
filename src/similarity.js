// Similarity is a ranking signal, not a probability.
export const threshold = 0.78;
export function issueText(row) {
  return [
    row.title,
    row.description?.split(
      /\n\n(?:Possible cause|Steps to reproduce|Sequence to verify|Verification)\n/i,
    )[0],
  ]
    .filter(Boolean)
    .join("\n")
    .trim()
    .slice(0, 1300);
}
export function cosine(a, b) {
  let aa = 0,
    bb = 0,
    ab = 0;
  for (let i = 0; i < a.length; i++) {
    aa += a[i] * a[i];
    bb += b[i] * b[i];
    ab += a[i] * b[i];
  }
  return aa && bb ? Math.min(1, Math.max(-1, ab / Math.sqrt(aa * bb))) : 0;
}
const words = [
  "checkout payment pay purchase buying",
  "unresponsive frozen stuck freezes inactive disabled broken",
  "empty blank white",
  "screen page view",
  "login signin authentication signing",
  "fails failed error failure crashing crash",
  "cart basket bag",
  "reset resets cleared clearing",
  "duplicate twice repeated doubled multiple",
  "slow latency delay delays",
  "receipt invoice",
  "email mail",
  "upload uploads uploading",
  "image thumbnail picture photo",
  "timeout timeouts",
  "missing disappears invisible hidden",
  "click clicking press tapping tap",
  "button cta",
];
const aliases = new Map();
for (const group of words) {
  const tokens = group.split(" ");
  for (const word of tokens) aliases.set(word, tokens[0]);
}
function terms(text) {
  const clean = text
    .toLowerCase()
    .replace(/(log|sign)[ -]?in/g, "login")
    .replace(
      /(?:does(?:n[\x27\u2019]?t| not)|not|won[\x27\u2019]?t|no) (?:responding|respond|response|working|work|react)\b|nothing happens/g,
      "unresponsive",
    )
    .replace(/times? out/g, "timeout");
  return new Set(
    (clean.match(/[\p{L}\p{N}]+/gu) || [])
      .filter(
        (w) =>
          w.length > 1 &&
          !/^(after|from|when|the|on|and|to|in|for|with|at|is|an|of|my|it|after|as|can|only|user|shows|does|not|this|while|are)$/.test(
            w,
          ),
      )
      .map((w) => aliases.get(w) || w),
  );
}
export function overlap(a, b) {
  const x = terms(a),
    y = terms(b);
  return x.size && y.size
    ? [...x].filter((t) => y.has(t)).length / Math.sqrt(x.size * y.size)
    : 0;
}
export function localMatches(rows, text) {
  return rows
    .map((i) => ({
      id: i.id,
      score: Math.max(overlap(i.title, text), overlap(issueText(i), text)),
    }))
    .filter((x) => x.score >= 0.22)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);
}
export function pairs(rows, score, min = threshold) {
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i];
    if (a.duplicateOf) continue;
    for (let j = 0; j < i; j++) {
      const b = rows[j];
      if (b.duplicateOf || a.project !== b.project) continue;
      const value = score(a, b);
      if (value >= min) {
        const [original, other] = Number(a.id) < Number(b.id) ? [a, b] : [b, a];
        out.push({ id: other.id, original: original.id, score: value });
      }
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 25);
}
