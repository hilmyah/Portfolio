import type { CSSProperties } from "react"

const MOVES = ["bob", "sway", "drift"]

/** Class and inline style that let drawing number i move differently from its neighbours (index.css). */
export function idle(i: number) {
  return { className: MOVES[i % MOVES.length], style: { "--d": `${-1.7 * i}s` } as CSSProperties }
}
