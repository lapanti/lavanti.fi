// POST /api/suosittele/cleanup — retry interrupted storage operations with the inbox token.
import { handleCleanup, type RecommendationEnv } from '../../../src/lib/recommendationSubmissions'

export const onRequestPost = ({ env, request }: { env: RecommendationEnv; request: Request }) =>
    handleCleanup(request, env)
