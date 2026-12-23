import { createContext } from 'astro/middleware'
import { Window } from 'happy-dom'
import { expect, it, vi } from 'vitest'

import { LANGS } from '../../content/nav'
import { getImage } from '../../lib/images'
import { GET } from './rss.xml'

vi.unmock('../../lib/images')
vi.mock('../../lib/posts', () => ({
    getAllPosts: async () =>
        LANGS.map((lang) => ({
            description: 'Post description',
            heroImage: `hero-${lang}`,
            lang,
            publishDate: '2026-01-01',
            title: 'Post',
            url: `/${lang}/blog/1/post/`,
        })),
    getPostHtml: async () => '<p>Post body</p>',
}))

it.each(LANGS)('publishes the %s post hero as Media RSS without an enclosure', async (lang) => {
    const site = new URL('https://lavanti.fi')
    const request = new Request(new URL(`/${lang}/rss.xml`, site))
    const context = createContext({ defaultLocale: 'fi', params: { lang }, request })
    context.site = site

    const response = await GET(context)
    const { DOMParser } = new Window()
    const feed = new DOMParser().parseFromString(await response.text(), 'application/xml')
    const items = feed.querySelectorAll('channel > item')
    expect(feed.documentElement.getAttribute('xmlns:media')).toBe('http://search.yahoo.com/mrss/')
    expect(items).toHaveLength(1)

    const media = items[0].getElementsByTagName('media:content')
    const hero = getImage(`hero-${lang}`, 'og')
    expect(media).toHaveLength(1)
    expect(media[0].getAttribute('url')).toBe(hero.src)
    expect(media[0].getAttribute('medium')).toBe('image')
    expect(media[0].getAttribute('width')).toBe(String(hero.width))
    expect(media[0].getAttribute('height')).toBe(String(hero.height))
    expect(feed.querySelector('enclosure')).toBeNull()
})
