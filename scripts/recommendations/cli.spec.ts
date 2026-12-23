import { execFileSync } from 'node:child_process'
import sharp from 'sharp'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { jpeg, truncatedJpeg } from '../../tests/recommendationPhotos'
import { approve, readPhoto } from './cli'

vi.mock('node:child_process', () => ({
    execFileSync: vi.fn((program: string, args: string[]) => {
        if (program === 'git' && args[0] === 'status') return ''
        throw new Error(`Unexpected command: ${program} ${args[0]}`)
    }),
}))
vi.mock('node:readline/promises', () => ({
    createInterface: () => {
        throw new Error('Unexpected title prompt')
    },
}))

const id = '0b5e6a1c-2f3d-4e5f-8a9b-0c1d2e3f4a5b'

const mockInbox = (photo: Response) => {
    const api = vi.fn(async (url: string, { method = 'GET' }: RequestInit) => {
        const path = new URL(url).pathname
        if (method === 'GET' && path === '/api/suosittele/pending') return Response.json({ submissions: [{ id }] })
        if (method === 'GET' && path === `/api/suosittele/photo/${id}`) return photo
        throw new Error(`Unexpected request: ${method} ${path}`)
    })
    vi.stubEnv('RECOMMENDATIONS_TOKEN', 'test-inbox')
    vi.stubGlobal('fetch', api)

    return api
}

afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.clearAllMocks()
})

describe('recommendation approval', () => {
    it('normalises a readable photo without enlarging it', async () => {
        mockInbox(new Response(new Uint8Array(jpeg)))
        const result = await readPhoto(id)
        await expect(sharp(result).metadata()).resolves.toMatchObject({ format: 'jpeg', height: 2, width: 3 })
    })

    it('leaves a damaged submission pending and explains how to request a replacement or reject it', async () => {
        const api = mockInbox(new Response(new Uint8Array(truncatedJpeg)))
        const approval = approve(id)
        await expect(approval).rejects.toThrow(/Could not decode the photo.*still pending/)
        await expect(approval).rejects.toThrow(/resubmit.*new or re-saved photo/)
        await expect(approval).rejects.toThrow(`npm run recommendations -- reject ${id}`)
        expect(api).toHaveBeenCalledTimes(2)
        expect(execFileSync).toHaveBeenCalledTimes(1)
    })

    it('does not mistake an inbox failure for an unreadable photo', async () => {
        mockInbox(new Response('Unavailable', { status: 503 }))
        await expect(approve(id)).rejects.toThrow(/^GET \/photo\/.* failed: 503 Unavailable$/)
    })
})
