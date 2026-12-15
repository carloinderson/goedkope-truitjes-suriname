import { kleurHex } from "@/lib";

/** Kleine kleurstip naast een kleurnaam. */
export function Swatch({ kleur, size = 10 }: { kleur: string; size?: number }) {
  return <span className="inline-block shrink-0 rounded-full ring-1 ring-black/15" style={{ width: Math.max(10, Math.min(size, 14)), height: Math.max(10, Math.min(size, 14)), background: kleurHex(kleur) }} aria-hidden />;
}
