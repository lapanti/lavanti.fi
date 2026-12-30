import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { jpegWidth } from '../../tests/jpegWidth'
import { aboutPhotos, aboutPhotosByGroup } from './aboutPhotos'

const langs = ['en', 'fi', 'sv'] as const
const originalsDir = path.resolve(__dirname, '../images/originals')

describe('aboutPhotos', () => {
    it('has five photos with unique slugs', () => {
        expect(aboutPhotos).toHaveLength(5)
        expect(new Set(aboutPhotos.map(({ slug }) => slug)).size).toBe(aboutPhotos.length)
    })

    it('gives every photo a non-empty alt and caption in every locale', () => {
        for (const { alt, caption } of aboutPhotos) {
            for (const lang of langs) {
                expect(alt[lang].trim()).not.toBe('')
                expect(caption[lang].trim()).not.toBe('')
            }
        }
    })

    it('starts every caption with the photo year', () => {
        for (const { caption, year } of aboutPhotos) {
            for (const lang of langs) {
                expect(caption[lang].startsWith(`${year} – `)).toBe(true)
            }
        }
    })

    it('is in chronological order from 2005 to 2020', () => {
        const years = aboutPhotos.map(({ year }) => year)
        expect(years).toEqual([...years].sort((a, b) => a - b))
        expect(years[0]).toBe(2005)
        expect(years.at(-1)).toBe(2020)
    })

    it('splits into two grids of at most three, each in chronological order', () => {
        expect(aboutPhotosByGroup.early).toHaveLength(3)
        expect(aboutPhotosByGroup.later).toHaveLength(2)
        for (const photos of Object.values(aboutPhotosByGroup)) {
            const years = photos.map(({ year }) => year)
            expect(years).toEqual([...years].sort((a, b) => a - b))
        }
        expect(Object.values(aboutPhotosByGroup).flat()).toHaveLength(aboutPhotos.length)
    })

    it('credits only the Finland–Japan photo', () => {
        const credited = aboutPhotos.filter(({ photographer }) => photographer).map(({ slug }) => slug)
        expect(credited).toEqual(['Lauri-Lavanti-maajoukkue-Suomi-Japani-2015-vaaka'])
    })

    it('never uses the Helsingin yliopisto photo', () => {
        expect(aboutPhotos.some(({ slug }) => /yliopistolla/i.test(slug))).toBe(false)
    })

    it('lists ascending srcset widths for every photo', () => {
        for (const { widths } of aboutPhotos) {
            expect(widths.length).toBeGreaterThan(0)
            expect([...widths].sort((a, b) => a - b)).toEqual(widths)
        }
    })

    // src/images/originals/ is gitignored, so this runs only where the originals exist.
    it.skipIf(!existsSync(originalsDir))('keeps every srcset width within the original pixel width', () => {
        for (const { slug, widths } of aboutPhotos) {
            const file = path.join(originalsDir, `${slug}.jpg`)
            expect(existsSync(file), `missing original for ${slug}`).toBe(true)
            expect(Math.max(...widths)).toBeLessThanOrEqual(jpegWidth(file))
        }
    })
})
