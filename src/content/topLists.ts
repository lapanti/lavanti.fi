/**
 * Lauri's top lists on the shelf pages, best first.
 *
 * The picks live in `topLists.json` (ADR: .agents/adrs/2026-11-27-content-data-json-or-ts.md). A game
 * on the Switch shelf is picked by its exact title in `games.json`, which also supplies the comment; any
 * other game carries its own title and comment. An empty list is not rendered. Bump `updatedDate` on
 * the three shelf pages in the same commit; `scripts/checks/updated-date.ts` enforces it.
 */

import type { Game } from './games'
import type { Lang } from './nav'

import { games } from './games'
import data from './topLists.json'

export const TOP_LIST_LENGTH = 5

interface Book {
    author: string
    comment: Record<Lang, string>
    /** The title of the edition in each language; the original title where no translation is known. */
    title: Record<Lang, string>
}

export interface TopListItem {
    /** The author of a book; games have none. */
    byline?: string
    comment: Record<Lang, string>
    title: Record<Lang, string>
}

/** A title in `games.json`, or a game that is not on that shelf. */
type GamePick = string | Pick<Game, 'comment' | 'title'>

/* JSON infers an empty list as `never[]`, so the cast is unavoidable; `topLists.spec.ts` checks the values. */
const picks = data as { books: Book[]; games: GamePick[] }

export function pickGames(gamePicks: GamePick[], shelf: Game[]): TopListItem[] {
    return gamePicks.map((pick) => {
        const game = typeof pick === 'string' ? shelf.find(({ title }) => title === pick) : pick
        if (!game) throw new Error(`topLists.json: "${String(pick)}" is not a title in games.json`)
        const { comment, title } = game

        return { comment, title: { en: title, fi: title, sv: title } }
    })
}

export const topBooks: TopListItem[] = picks.books.map(({ author, comment, title }) => ({
    byline: author,
    comment,
    title,
}))

export const topGames: TopListItem[] = pickGames(picks.games, games)
