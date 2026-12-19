import type { Category } from "@/lib/scoring/snorkelingScore";
export const MASCOT_TEXT: Record<Category, string> = {
  Perfect: "OMG! The ocean is calling!", Great: "Looking good! Grab your snorkel.", Good: "Not bad! Conditions look promising.",
  "Not ideal": "Hmm… maybe wait for better conditions.", Poor: "Not the best day for snorkeling.", Unsuitable: "Let’s stay out of the water today.",
};
export function Mascot({ category }: { category: Category | null }) {
  const c = category ?? "Good";
  const mouth = { Perfect: "M52 62 Q64 76 76 62", Great: "M54 64 Q64 72 74 64", Good: "M55 65 Q64 70 73 65", "Not ideal": "M55 68 Q64 64 73 68", Poor: "M54 70 Q64 62 74 70", Unsuitable: "M56 68 L72 68" }[c];
  const hidden = c === "Unsuitable";
  return (
    <svg viewBox="0 0 160 120" role="img" aria-label={`Fish mascot, mood: ${c}`} className="mascot" style={{ transition: "transform .6s" }}>
      {c === "Perfect" && <g fill="none" stroke="#9fe" strokeWidth="2"><circle cx="128" cy="30" r="5"/><circle cx="138" cy="14" r="3"/><circle cx="120" cy="12" r="2"/></g>}
      <g className="bob" opacity={hidden ? 0.9 : 1} transform={c === "Poor" ? "translate(0,8)" : ""}>
        <path d="M20 60 L2 40 L2 80 Z" fill="#ff8a5c" />
        <ellipse cx="68" cy="60" rx="52" ry="34" fill="#ff9e73" />
        <circle cx="52" cy="50" r="7" fill="#fff"/><circle cx="54" cy="51" r="3.5" fill="#12344d"/>
        {(c === "Great") && <rect x="40" y="43" width="26" height="14" rx="5" fill="#12344d" />}
        <path d={mouth} fill="none" stroke="#12344d" strokeWidth="3" strokeLinecap="round" />
        {c === "Perfect" && <path d="M88 80 L106 62 L110 70 L96 86 Z" fill="#ffb48f" />}
      </g>
      {hidden && <path d="M70 118 Q92 40 130 118 Z" fill="#6b7b86" />}
    </svg>
  );
}
