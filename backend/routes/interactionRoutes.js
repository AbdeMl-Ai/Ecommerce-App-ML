import express from 'express';
const router = express.Router();
import { createInteraction } from '../controllers/interactionController.js';
import { protect } from '../middleware/authMiddleware.js';

router.route('/').post(protect, createInteraction);

export default router;