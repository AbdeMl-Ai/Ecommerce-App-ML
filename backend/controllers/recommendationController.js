import asyncHandler from '../middleware/asyncHandler.js';
import { logger } from '../observability/logger.js';
import Product from '../models/productModel.js';
import mongoose from 'mongoose';
import { readCache, writeCache, invalidateCacheByPattern } from '../utils/productCache.js';


const getMlServiceUrl = () => (process.env.ML_SERVICE_URL || 'http://127.0.0.1:8001').replace(/\/+$/, '');

const fetchFromMlService = async (path, res, timeoutMs = 3000) => {
  const mlServiceUrl = getMlServiceUrl();
  const url = `${mlServiceUrl}${path}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetch(url, { signal: controller.signal });
  } catch (error) {
    res.status(502);
    throw new Error(`ML service unavailable at ${mlServiceUrl}: ${error.message}`);
  } finally {
    clearTimeout(timeoutId);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    res.status(response.status);
    throw new Error(data.detail || `ML service returned status ${response.status}`);
  }

  return data;
};

const parseTopN = (rawTopN, res) => {
  if (rawTopN === undefined) return 5;
  const parsed = Number(rawTopN);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 50) {
    res.status(400);
    throw new Error('top_n must be an integer between 1 and 50');
  }
  return parsed;
};

const serveCachedRecommendation = async ({ req, res, cacheKey, mlPath }) => {
  const cached = await readCache(cacheKey, { requestId: req.id });
  if (cached) {
    res.set('X-Cache', 'HIT');
    logger.info({ requestId: req.id, cacheKey, cache: 'HIT' }, 'Recommendation cache hit');
    return cached;
  }

  const data = await fetchFromMlService(mlPath, res);
  res.set('X-Cache', 'MISS');
  await writeCache(cacheKey, data, { requestId: req.id });
  logger.info({ requestId: req.id, cacheKey, cache: 'MISS' }, 'Recommendation cache miss');
  return data;
};

const getRecommendationProductId = (recommendation) => (
  recommendation?.product_id
  ?? recommendation?.productId
  ?? recommendation?._id
  ?? recommendation?.id
);

const hydrateRecommendations = async (data) => {
  const recommendations = Array.isArray(data?.recommendations) ? data.recommendations : [];
  const ids = recommendations
    .map(getRecommendationProductId)
    .filter((id) => id !== undefined && id !== null && mongoose.isValidObjectId(String(id)))
    .map(String);

  if (!ids.length) return { ...data, recommendations: [] };

  const products = await Product.find({ _id: { $in: ids } }).lean();
  const productsById = new Map(products.map((product) => [String(product._id), product]));

  return {
    ...data,
    recommendations: recommendations.flatMap((recommendation) => {
      const id = getRecommendationProductId(recommendation);
      const product = productsById.get(String(id));
      return product ? [{ ...recommendation, ...product, _id: product._id, product_id: String(product._id) }] : [];
    }),
  };
};

const serveHydratedRecommendations = async ({ req, res, cacheKey, mlPath }) => {
  const data = await serveCachedRecommendation({ req, res, cacheKey, mlPath });
  res.json(await hydrateRecommendations(data));
};

const getPopularityRecommendations = asyncHandler(async (req, res) => {
  const topN = parseTopN(req.query.top_n, res);
  const userId = req.query.user_id ? String(req.query.user_id) : 'anonymous';
  const params = new URLSearchParams({ top_n: String(topN) });
  if (req.query.user_id) {
    params.set('user_id', userId);
  }

  const cacheKey = `rec:popularity:u=${encodeURIComponent(userId)}:n=${topN}`;
  await serveHydratedRecommendations({
    req,
    res,
    cacheKey,
    mlPath: `/recommendations/popularity?${params.toString()}`,
  });
});

const getContentRecommendations = asyncHandler(async (req, res) => {
  const topN = parseTopN(req.query.top_n, res);
  const { userId } = req.params;
  const params = new URLSearchParams({ top_n: String(topN) });
  const cacheKey = `rec:content:u=${encodeURIComponent(userId)}:n=${topN}`;

  await serveHydratedRecommendations({
    req,
    res,
    cacheKey,
    mlPath: `/recommendations/content/${encodeURIComponent(userId)}?${params.toString()}`,
  });
});

const getCollaborativeRecommendations = asyncHandler(async (req, res) => {
  const topN = parseTopN(req.query.top_n, res);
  const { userId } = req.params;
  const params = new URLSearchParams({ top_n: String(topN) });
  const cacheKey = `rec:collab:u=${encodeURIComponent(userId)}:n=${topN}`;

  await serveHydratedRecommendations({
    req,
    res,
    cacheKey,
    mlPath: `/recommendations/collaborative/${encodeURIComponent(userId)}?${params.toString()}`,
  });
});

const getHybridRecommendations = asyncHandler(async (req, res) => {
  const topN = parseTopN(req.query.top_n, res);
  const alpha = req.query.alpha !== undefined ? Number(req.query.alpha) : 0.5;
  if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) {
    res.status(400);
    throw new Error('alpha must be a number between 0 and 1');
  }

  const { userId } = req.params;
  const params = new URLSearchParams({ top_n: String(topN), alpha: String(alpha) });
  const cacheKey = `rec:hybrid:u=${encodeURIComponent(userId)}:n=${topN}:a=${alpha}`;

  await serveHydratedRecommendations({
    req,
    res,
    cacheKey,
    mlPath: `/recommendations/hybrid/${encodeURIComponent(userId)}?${params.toString()}`,
  });
});

const getSimilarRecommendations = asyncHandler(async (req, res) => {
  const topN = parseTopN(req.query.top_n, res);
  const { productId } = req.params;
  const params = new URLSearchParams({ top_n: String(topN) });
  const cacheKey = `rec:similar:p=${encodeURIComponent(productId)}:n=${topN}`;

  await serveHydratedRecommendations({
    req,
    res,
    cacheKey,
    mlPath: `/recommendations/similar/${encodeURIComponent(productId)}?${params.toString()}`,
  });
});

const reloadRecommendations = asyncHandler(async (req, res) => {
  const mlServiceUrl = getMlServiceUrl();
  const url = `${mlServiceUrl}/reload`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  let response;
  try {
    response = await fetch(url, { method: 'POST', signal: controller.signal });
  } catch (error) {
    res.status(502);
    throw new Error(`ML service unavailable at ${mlServiceUrl}: ${error.message}`);
  } finally {
    clearTimeout(timeoutId);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    res.status(response.status);
    throw new Error(data.detail || `ML service returned status ${response.status}`);
  }

  await invalidateCacheByPattern('rec:*', { requestId: req.id });
  logger.info({ requestId: req.id, stats: data }, 'Recommendations reloaded from ML service');
  res.json(data);
});

export {
  getPopularityRecommendations,
  getContentRecommendations,
  getCollaborativeRecommendations,
  getHybridRecommendations,
  getSimilarRecommendations,
  reloadRecommendations,
};