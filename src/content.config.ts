import { defineCollection, z } from 'astro:content'

import { localizedCollectionLoader } from './content/lib/postsLoader'
import { LANGS } from './content/nav'
import { embargoLiftDate, isCalendarDay } from './lib/publishing'

const authorEntry = z.union([
    z.literal('lauri'),
    // A registry id in meta.json arrives here already expanded (src/content/coAuthors.ts).
    z.object({
        id: z.string().optional(),
        image: z.string().optional(),
        name: z.string(),
        role: z.string().optional(),
        sameAs: z.array(z.string()).optional(),
        url: z.string().optional(),
    }),
])

/*
 * Keep the pattern in Astro's generated JSON schema. Abort on either error so the
 * newsletter embargo check never passes an invalid send date to Date.UTC.
 */
const isoDate = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { abort: true, error: 'must be an ISO date (YYYY-MM-DD)' })
    .refine(isCalendarDay, { abort: true, error: 'must be a valid calendar date (YYYY-MM-DD)' })

const externalPublication = z.object({
    date: z.string(),
    lang: z.enum(LANGS).default('fi'),
    name: z.string(),
    url: z.string().optional(),
})

/*
 * Attribution for a third-party hero (title, author, source, licence), as printed by
 * `npm run openverse -- credit <id>`. CC BY requires it; `modified` marks a crop or edit.
 */
const heroImageCredit = z.object({
    creator: z.string().optional(),
    creatorUrl: z.url().optional(),
    landingUrl: z.url().optional(),
    license: z.string(),
    licenseUrl: z.url().optional(),
    modified: z.boolean().default(false),
    title: z.string().optional(),
})

const posts = defineCollection({
    loader: localizedCollectionLoader({ base: './src/content/posts', name: 'posts-loader' }),
    schema: z.object({
        alt: z.string(),
        /** Pins this post's author card portrait; otherwise resolved by era (src/content/authorPhotos.ts). */
        authorImage: z.string().optional(),
        authors: z.array(authorEntry).optional(),
        description: z.string(),
        externalPublications: z.array(externalPublication).optional(),
        faq: z.array(z.object({ a: z.string(), q: z.string() })).optional(),
        heroImage: z.string(),
        heroImageCredit: heroImageCredit.optional(),
        id: z.number().int().positive(),
        lang: z.enum(LANGS),
        ogEmphasis: z.string().optional(),
        ogTitle: z.string().optional(),
        pageTitle: z.string(),
        publishDate: isoDate,
        slug: z.string(),
        tags: z.array(z.string()).min(1),
        title: z.string(),
        updatedDate: isoDate,
    }),
})

/*
 * Public newsletter archive (.agents/specs/newsletter/archive.md). Same on-disk layout
 * as posts — {id}/meta.json + fi/sv/en.mdx — but no hero image and no tags, and the
 * publish date is derived: an issue goes public 42 days after it was emailed, so
 * publishDate must equal embargoLiftDate(sent). Hand-typing another date would either
 * shorten the subscribers' lead or hold a page back; the refine makes both a build error.
 */
const newsletters = defineCollection({
    loader: localizedCollectionLoader({ base: './src/content/newsletters', name: 'newsletters-loader' }),
    schema: z
        .object({
            description: z.string(),
            faq: z.array(z.object({ a: z.string(), q: z.string() })).optional(),
            id: z.number().int().positive(),
            lang: z.enum(LANGS),
            ogEmphasis: z.string().optional(),
            ogTitle: z.string().optional(),
            pageTitle: z.string(),
            publishDate: isoDate,
            sent: isoDate,
            slug: z.string(),
            title: z.string(),
            updatedDate: isoDate,
        })
        .superRefine((data, ctx) => {
            const expected = embargoLiftDate(data.sent)
            if (data.publishDate !== expected) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: `publishDate must be sent + 42 days: expected ${expected}, got ${data.publishDate}`,
                    path: ['publishDate'],
                })
            }
        }),
})

export const collections = { newsletters, posts }
