/**
 * Lauri's top lists on the shelf pages, best first.
 *
 * The picks live in `topLists.json` (ADR: .agents/adrs/2026-11-27-content-data-json-or-ts.md). A book is
 * picked by its exact Finnish title in `books.json`, which supplies everything else. A game
 * on the Switch shelf is picked by its exact title in `games.json`, which also supplies the comment; any
 * other game carries its own title and comment. An empty list is not rendered. Bump `updatedDate` on
 * the three shelf pages in the same commit; `scripts/checks/updated-date.ts` enforces it.
 */

import type { Book } from './books'
import type { Game } from './games'
import type { Lang } from './nav'

import { books } from './books'
import { games } from './games'
import data from './topLists.json'

export const TOP_LIST_LENGTH = 5

export interface TopListItem {
    /** The author of a book; games have none. */
    byline?: string
    comment: Record<Lang, string>
    title: Record<Lang, string>
}

/** A title in `games.json`, or a game that is not on that shelf. */
type GamePick = string | Pick<Game, 'comment' | 'title'>

/* JSON infers an empty list as `never[]`, so the cast is unavoidable; `topLists.spec.ts` checks the values. */
const picks = data as { books: string[]; games: GamePick[] }

export function pickBooks(bookPicks: string[], shelf: Book[]): TopListItem[] {
    return bookPicks.map((pick) => {
        const book = shelf.find(({ title }) => title.fi === pick)
        if (!book) throw new Error(`topLists.json: "${pick}" is not a Finnish title in books.json`)
        const { author, comment, title } = book

        return { byline: author, comment, title }
    })
}

export function pickGames(gamePicks: GamePick[], shelf: Game[]): TopListItem[] {
    return gamePicks.map((pick) => {
        const game = typeof pick === 'string' ? shelf.find(({ title }) => title === pick) : pick
        if (!game) throw new Error(`topLists.json: "${String(pick)}" is not a title in games.json`)
        const { comment, title } = game

        return { comment, title: { en: title, fi: title, sv: title } }
    })
}

export const topBooks: TopListItem[] = pickBooks(picks.books, books)

export const topGames: TopListItem[] = pickGames(picks.games, games)
