import { RECOMMENDATIONS_URL } from '../constants';
import { apiSlice } from './apiSlice';

export const recommendationsApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getHybridRecommendations: builder.query({
      query: ({ userId, topN = 5, alpha }) => ({
        url: `${RECOMMENDATIONS_URL}/hybrid/${encodeURIComponent(userId)}`,
        params: { top_n: topN, ...(alpha !== undefined ? { alpha } : {}) },
      }),
      keepUnusedDataFor: 0,
    }),
    getSimilarRecommendations: builder.query({
      query: ({ productId, topN = 5 }) => ({
        url: `${RECOMMENDATIONS_URL}/similar/${encodeURIComponent(productId)}`,
        params: { top_n: topN },
      }),
      keepUnusedDataFor: 0,
    }),
    getPopularityRecommendations: builder.query({
      query: ({ topN = 5, userId } = {}) => ({
        url: `${RECOMMENDATIONS_URL}/popularity`,
        params: { top_n: topN, ...(userId ? { user_id: userId } : {}) },
      }),
      keepUnusedDataFor: 0,
    }),
  }),
});

export const {
  useGetHybridRecommendationsQuery,
  useGetSimilarRecommendationsQuery,
  useGetPopularityRecommendationsQuery,
} = recommendationsApiSlice;
