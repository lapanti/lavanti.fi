import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

import { contentType, footerTemplate, pdfTargets, resolveFile } from './goals-pdf'

const dist = mkdtempSync(join(tmpdir(), 'goals-pdf-'))
mkdirSync(join(dist, 'fi', 'tavoitteet', 'kaikki'), { recursive: true })
mkdirSync(join(dist, 'sv', 'mal'), { recursive: true })
writeFileSync(join(dist, 'fi', 'tavoitteet', 'kaikki', 'index.html'), '<html></html>')
writeFileSync(join(dist, 'style.css'), 'body{}')
afterAll(() => rmSync(dist, { force: true, recursive: true }))

describe('contentType', () => {
    it('maps the file types a page loads and falls back to a binary type', () => {
        expect(contentType('index.html')).toBe('text/html; charset=utf-8')
        expect(contentType('font.WOFF2')).toBe('font/woff2')
        expect(contentType('file.bin')).toBe('application/octet-stream')
    })
})

describe('resolveFile', () => {
    it('answers a directory path with its index.html and a file path with the file', () => {
        expect(resolveFile(dist, '/fi/tavoitteet/kaikki/')).toBe(join(dist, 'fi', 'tavoitteet', 'kaikki', 'index.html'))
        expect(resolveFile(dist, '/style.css?v=1#top')).toBe(join(dist, 'style.css'))
    })

    it('answers nothing for a missing file, a directory without a slash or a broken escape', () => {
        expect(resolveFile(dist, '/missing.css')).toBeUndefined()
        expect(resolveFile(dist, '/sv/mal/')).toBeUndefined()
        expect(resolveFile(dist, '/fi/tavoitteet')).toBeUndefined()
        expect(resolveFile(dist, '/%E0%A4%A')).toBeUndefined()
    })

    it('never leaves the build output', () => {
        writeFileSync(join(dist, '..', 'goals-pdf-outside.txt'), 'x')

        expect(resolveFile(dist, '/../goals-pdf-outside.txt')).toBeUndefined()
        expect(resolveFile(dist, '/%2e%2e/goals-pdf-outside.txt')).toBeUndefined()
        rmSync(join(dist, '..', 'goals-pdf-outside.txt'))
    })
})

describe('pdfTargets', () => {
    it('lists one PDF per language whose full-text page was built', () => {
        expect(pdfTargets(dist)).toEqual([{ lang: 'fi', page: '/fi/tavoitteet/kaikki/', pdf: '/fi/tavoitteet.pdf' }])
    })
})

describe('footerTemplate', () => {
    it('carries the address and the page counter classes Chromium fills in', () => {
        const footer = footerTemplate('lavanti.fi/fi/tavoitteet/')

        expect(footer).toContain('<span>lavanti.fi/fi/tavoitteet/</span>')
        expect(footer).toContain('class="pageNumber"')
        expect(footer).toContain('class="totalPages"')
    })
})
