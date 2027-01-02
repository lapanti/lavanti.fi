// @ts-check
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { defineConfig } from 'astro/config'

import icon from 'astro-icon'

import mdx from '@astrojs/mdx'
import sitemap from '@astrojs/sitemap'

import { tags } from './src/content/tags'
import { goalsHeaders } from './src/lib/goalsIntegration'
import { GOALS_INDEXABLE, isGoalsPath } from './src/lib/goalsRoutes'
import { notFoundPages } from './src/lib/notFoundPagesIntegration'
import { createSitemapAlternates } from './src/lib/sitemapAlternates'
import { buildPageDateMap } from './src/lib/sitemapLastmod'
import { redirects, shortLinks } from './src/lib/redirects'
import { redirectsFile } from './src/lib/redirectsIntegration'
import { unpublishedLinks } from './src/lib/unpublishedLinks'

const __dirname = dirname(fileURLToPath(import.meta.url))

const pageDateMap = buildPageDateMap({
    newslettersDir: join(__dirname, 'src', 'content', 'newsletters'),
    pagesDir: join(__dirname, 'src', 'pages'),
    postsDir: join(__dirname, 'src', 'content', 'posts'),
    tags,
})

const sitemapAlternates = createSitemapAlternates()

/** @param {string} page */
const inSitemap = (page) =>
    // Exclude root — client-side language-detection dispatcher, no real content (noindex)
    new URL(page).pathname !== '/' &&
    // Exclude bare /{lang}/blog/{id}/ redirect pages
    !/\/(en|fi|sv)\/blog\/\d+\/$/.test(page) &&
    // Exclude the localised not-found pages (served as sv/404.html, en/404.html)
    !/^\/(en|sv)\/404\/$/.test(new URL(page).pathname) &&
    // Exclude old root-level /kategoria/ redirect pages (the localised
    // FI category pages live under /fi/kategoria/ and must stay included)
    !new URL(page).pathname.startsWith('/kategoria/') &&
    // Exclude the noindex volunteer thank-you pages
    !/^\/(fi\/liity\/kiitos|sv\/bli-med\/tack|en\/join\/thanks)\/$/.test(new URL(page).pathname) &&
    // Exclude the noindex recommendation form and its thank-you page
    !/^\/fi\/suosittele\/(kiitos\/)?$/.test(new URL(page).pathname) &&
    // Exclude the noindex sign adoption payment, thank-you and personal pages (the landing pages stay)
    !/^\/(fi\/adoptoi|sv\/adoptera|en\/adopt)\/[^/]+\/$/.test(new URL(page).pathname) &&
    // Exclude the goals pages until GOALS_INDEXABLE flips (src/lib/goalsRoutes.ts)
    (GOALS_INDEXABLE || !isGoalsPath(new URL(page).pathname))

// https://astro.build/config
export default defineConfig({
    site: 'https://lavanti.fi/',
    redirects: { ...redirects, ...shortLinks },
    trailingSlash: 'always',
    output: 'static',
    compressHTML: true,

    build: {
        inlineStylesheets: 'auto',
    },

    prefetch: {
        prefetchAll: true,
        defaultStrategy: 'tap',
    },

    i18n: {
        defaultLocale: 'fi',
        locales: ['en', 'fi', 'sv'],
        routing: {
            prefixDefaultLocale: true,
        },
    },

    image: {
        service: { entrypoint: 'astro/assets/services/noop' },
    },

    integrations: [
        mdx(),
        icon({ include: { 'fa7-brands': ['*'], 'fa7-solid': ['rss'] } }),
        // Must precede sitemap(): it reads the built hreflang links that serialize() looks up.
        sitemapAlternates.integration,
        sitemap({
            filter: inSitemap,
            serialize: (item) => {
                const path = decodeURIComponent(new URL(item.url).pathname)
                const date = pageDateMap.get(path)
                const links = sitemapAlternates.linksFor(item.url, inSitemap)
                return { ...item, ...(date && { lastmod: date }), ...(links && { links }) }
            },
        }),
        // Emit dist/_redirects so Cloudflare Pages serves the redirect map and
        // bare-id → slug redirects as true 301s (the meta-refresh stubs remain
        // as an `astro preview` fallback).
        redirectsFile(),
        notFoundPages(),
        // Append the goals section's noindex rules to dist/_headers while it is unpublished.
        goalsHeaders(),
        // Unlink posts that link a scheduled post, which is not in this build (src/lib/unpublishedLinks.ts).
        unpublishedLinks(join(__dirname, 'src', 'content', 'posts')),
    ],
})
