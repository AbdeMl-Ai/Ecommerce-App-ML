import mongoose from 'mongoose';
import asyncHandler from '../middleware/asyncHandler.js';
import Interaction from '../models/interactionModel.js';
import Product from '../models/productModel.js';


const ALLOWED_EVENT_TYPES = ['view', 'add_to_cart', 'purchase'];

const createInteraction = asyncHandler(async (req, res) => {
  const { productId, eventType, sessionId } = req.body;

  if (!mongoose.isValidObjectId(productId)) {
    res.status(400);
    throw new Error('Invalid product ID');
  }
  if (!ALLOWED_EVENT_TYPES.includes(eventType)) {
    res.status(400);
    throw new Error('Invalid event type');
  }

  const productExists = await Product.exists({ _id: productId });
  if (!productExists) {
    res.status(404);
    throw new Error('Product not found');
  }

  const interaction = await Interaction.create({
    user: req.user._id,
    product: productId,
    eventType,
    sessionId,
  });

  res.status(201).json(interaction);
});

export { createInteraction };