/**
 * Lauri's top lists on the shelf pages, best first.
 *
 * The picks live in `topLists.json` (ADR: .agents/adrs/2026-11-27-content-data-json-or-ts.md). A game
 * is picked by its exact title in `games.json`, which also supplies the comment. An empty list is not
 * rendered. Bump `updatedDate` on the three shelf pages in the same commit;
 * `scripts/checks/updated-date.ts` enforces it.
 */

import type { Game } from './games'
import type { Lang } from './nav'

import { games } from './games'
import data from './topLists.json'

export const TOP_LIST_LENGTH = 5

export interface Book {
    author: string
    comment: Record<Lang, string>
    /** The title of the edition in each language. */
    title: Record<Lang, string>
}

export interface TopListItem {
    /** The author of a book; games have none. */
    byline?: string
    comment: Record<Lang, string>
    title: Record<Lang, string>
}

/* JSON infers an empty list as `never[]`, so the cast is unavoidable; `topLists.spec.ts` checks the values. */
const picks = data as { books: Book[]; games: string[] }

export function pickGames(titles: string[], shelf: Game[]): TopListItem[] {
    return titles.map((title) => {
        const game = shelf.find((candidate) => candidate.title === title)
        if (!game) throw new Error(`topLists.json: "${title}" is not a title in games.json`)

        return { comment: game.comment, title: { en: title, fi: title, sv: title } }
    })
}

export const topBooks: TopListItem[] = picks.books.map(({ author, comment, title }) => ({
    byline: author,
    comment,
    title,
}))

export const topGames: TopListItem[] = pickGames(picks.games, games)
