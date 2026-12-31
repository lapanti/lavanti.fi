/**
 * Books Lauri has read.
 *
 * The entries live in `books.json` (ADR: .agents/adrs/2026-11-27-content-data-json-or-ts.md): add a
 * new book to the end by copying the previous entry. Bump `updatedDate` on the three shelf pages in
 * the same commit; `scripts/checks/updated-date.ts` enforces it. Only the books picked in
 * `topLists.json` are rendered, without their ratings.
 */

import type { Lang } from './nav'

import data from './books.json'

export interface Book {
    author: string
    comment: Record<Lang, string>
    /** Lauri's own rating, out of five. */
    rating: number
    /** The title of the edition in each language; the original title where no translation is known. */
    title: Record<Lang, string>
}

export const books: Book[] = data
