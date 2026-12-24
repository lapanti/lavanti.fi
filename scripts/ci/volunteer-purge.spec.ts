import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it, onTestFinished } from 'vitest'

// Run the workflow's actual statements. SQLite's 'now' does not use the JavaScript clock.
const workflow = readFileSync('.github/workflows/volunteer-purge.yml', 'utf8')
const command = workflow.match(/--command\s+"([^"]+)"/)?.[1]
if (!command) throw new Error('Missing SQL in volunteer-purge.yml')

const purge = (day: string) => {
    const db = new DatabaseSync(':memory:')
    onTestFinished(() => db.close())
    db.exec(`
        CREATE TABLE volunteers (id INTEGER);
        INSERT INTO volunteers VALUES (1), (2);
        CREATE TABLE sign_adoptions (status TEXT, created_at TEXT);
        INSERT INTO sign_adoptions VALUES
            ('approved', '2027-01-01T00:00:00Z'),
            ('pending', '2027-07-10T03:16:59Z'),
            ('rejected', '2027-07-10T03:16:59Z'),
            ('pending', '2027-07-10T03:17:01Z'),
            ('pending', '2027-07-29T00:00:00Z'),
            ('rejected', '2027-07-29T00:00:00Z');
        CREATE TABLE recommendation_submissions (created_at TEXT);
        INSERT INTO recommendation_submissions VALUES ('2027-07-10T03:16:59Z'), ('2027-07-10T03:17:01Z');
        CREATE TABLE donate_clicks (ts TEXT);
        INSERT INTO donate_clicks VALUES ('2026-07-29T02:00:00Z'), ('2026-07-29T03:00:00Z');
        CREATE TABLE donations (paid_at TEXT);
        INSERT INTO donations VALUES ('2027-01-01T00:00:00Z'), ('2027-08-29T20:59:59Z');
    `)
    db.exec(command.replaceAll("'now'", `'${day}T03:17:00Z'`))

    return db
}

describe('daily retention purge', () => {
    it.each([
        ['2027-07-30', 2, 6, 2],
        ['2027-07-31', 0, 6, 2],
        ['2027-08-29', 0, 4, 2],
        ['2027-08-30', 0, 0, 0],
        ['2027-08-31', 0, 0, 0],
    ] as const)(
        'purges all rows from the promised day onwards: %s at 03:17 UTC',
        (day, volunteers, adoptions, donations) => {
            const db = purge(day)
            expect(db.prepare('SELECT * FROM volunteers').all()).toHaveLength(volunteers)
            expect(db.prepare('SELECT * FROM sign_adoptions').all()).toHaveLength(adoptions)
            expect(db.prepare('SELECT * FROM donations').all()).toHaveLength(donations)
        }
    )

    it('keeps approvals and honours the 50-day and 13-month boundaries before the final purge', () => {
        const db = purge('2027-08-29')
        expect(db.prepare('SELECT * FROM sign_adoptions ORDER BY status, created_at').all()).toEqual([
            { created_at: '2027-01-01T00:00:00Z', status: 'approved' },
            { created_at: '2027-07-10T03:17:01Z', status: 'pending' },
            { created_at: '2027-07-29T00:00:00Z', status: 'pending' },
            { created_at: '2027-07-29T00:00:00Z', status: 'rejected' },
        ])
        expect(db.prepare('SELECT * FROM recommendation_submissions').all()).toEqual([
            { created_at: '2027-07-10T03:17:01Z' },
        ])
        expect(db.prepare('SELECT * FROM donate_clicks').all()).toEqual([{ ts: '2026-07-29T03:00:00Z' }])
    })
})
