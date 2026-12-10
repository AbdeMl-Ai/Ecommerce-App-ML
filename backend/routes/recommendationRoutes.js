import express from 'express';
import {
  getCollaborativeRecommendations,
  getContentRecommendations,
  getHybridRecommendations,
  getPopularityRecommendations,
  getSimilarRecommendations,
  reloadRecommendations,
} from '../controllers/recommendationController.js';

const router = express.Router();

router.post('/reload', reloadRecommendations);
router.get('/popularity', getPopularityRecommendations);
router.get('/content/:userId', getContentRecommendations);
router.get('/collaborative/:userId', getCollaborativeRecommendations);
router.get('/hybrid/:userId', getHybridRecommendations);
router.get('/similar/:productId', getSimilarRecommendations);

export default router;