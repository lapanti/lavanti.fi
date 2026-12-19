#!/usr/bin/env node
// Prints the meta description FrontPageLayout renders for a front page, so the bash
// content checks measure the slogan-prefixed string instead of the bare frontmatter.
//
// Usage: node front-page-meta-description.mjs LANG DESCRIPTION
/* eslint-disable import-x/extensions -- Node strips types only from explicitly named .ts files */
import { frontPageMetaDescription } from '../../src/content/slogan.ts'
/* eslint-enable import-x/extensions */

const [lang, description] = process.argv.slice(2)
process.stdout.write(frontPageMetaDescription(lang, description))
