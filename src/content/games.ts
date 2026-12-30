/**
 * Nintendo Switch games Lauri has played, oldest first.
 *
 * The entries live in `games.json` (ADR: .agents/adrs/2026-11-27-content-data-json-or-ts.md): add a
 * new game to the end by copying the previous entry, and remove `"status": "playing"` from a game
 * when it is finished. Bump `updatedDate` on the three about pages in the same commit;
 * `scripts/checks/updated-date.ts` enforces it.
 */

import type { Lang } from './nav'

import data from './games.json'

/** `playing`: in progress. `unfinished`: left before the end. */
export const GAME_STATUSES = ['playing', 'unfinished'] as const

type GameStatus = (typeof GAME_STATUSES)[number]

export interface Game {
    comment: Record<Lang, string>
    /** Lauri's own rating, out of five. */
    rating: number
    /** Leave out for a game played to the end. */
    status?: GameStatus
    title: string
}

/* JSON infers `status` as `string`, so the cast is unavoidable; `games.spec.ts` checks the values. */
export const games = data as Game[]
