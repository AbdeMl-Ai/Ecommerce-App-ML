import { useSelector } from 'react-redux';
import {
  useGetHybridRecommendationsQuery,
  useGetPopularityRecommendationsQuery,
} from '../slices/recommendationsApiSlice';
import normalizeRecommendationProducts from '../utils/recommendationProducts';
import RecommendationSection from './RecommendationSection';

const parsePositiveInteger = (value, fallback) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 50 ? parsed : fallback;
};

const parseAlpha = (value) => {
  if (value === undefined || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : undefined;
};

const HomeRecommendations = ({ topN = parsePositiveInteger(process.env.REACT_APP_RECOMMENDATION_TOP_N, 5), alpha = parseAlpha(process.env.REACT_APP_RECOMMENDATION_ALPHA) }) => {
  const userId = useSelector((state) => state.auth.userInfo?._id);
  const hybridQuery = useGetHybridRecommendationsQuery(
    { userId, topN, alpha },
    { skip: !userId },
  );
  const hybridProducts = normalizeRecommendationProducts(hybridQuery.currentData);
  const hybridFinished = !hybridQuery.isLoading && !hybridQuery.isFetching;
  const shouldUsePopularity = !userId || (hybridFinished && (Boolean(hybridQuery.error) || hybridProducts.length === 0));

  const popularityQuery = useGetPopularityRecommendationsQuery(
    { topN, userId },
    { skip: !shouldUsePopularity },
  );
  const popularityProducts = normalizeRecommendationProducts(popularityQuery.currentData);
  const usePopularity = !userId || (hybridFinished && (Boolean(hybridQuery.error) || hybridProducts.length === 0));

  return (
    <RecommendationSection
      title={usePopularity ? 'Popular Products' : 'Recommended for You'}
      eyebrow={usePopularity ? 'A great place to start' : 'Picked for you'}
      products={usePopularity ? popularityProducts : hybridProducts}
      isLoading={usePopularity ? popularityQuery.isLoading || popularityQuery.isFetching : hybridQuery.isLoading || hybridQuery.isFetching}
      error={usePopularity ? popularityQuery.error : hybridQuery.error}
      refetch={usePopularity ? popularityQuery.refetch : hybridQuery.refetch}
      hideOnEmpty
    />
  );
};

export default HomeRecommendations;
