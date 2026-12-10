import connectDB, { disconnectDB } from '../config/db.js';
import Interaction from '../models/interactionModel.js';
import Product from '../models/productModel.js';
import User from '../models/userModel.js';

const SYNTHETIC_TAG = '[SYNTH]';
const SYNTHETIC_EMAIL_DOMAIN = 'synth-ecom.local';
const SYNTH_SESSION_PREFIX = 'synth_sess_';
const TARGET_INTERACTIONS = 7000;

const parseUserPreferences = (userName) => {
  const match = userName.match(/\(([^)]+)\)/);
  if (!match) return [];
  return match[1]
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
};

const pickEventType = () => {
  const r = Math.random();
  if (r < 0.7) return 'view';
  if (r < 0.92) return 'add_to_cart';
  return 'purchase';
};

const pickWeightedProduct = (preferredProducts, allProducts) => {
  if (preferredProducts.length > 0 && Math.random() < 0.78) {
    return preferredProducts[Math.floor(Math.random() * preferredProducts.length)];
  }
  return allProducts[Math.floor(Math.random() * allProducts.length)];
};

const buildSyntheticInteractions = (synthUsers, synthProducts, neededCount, startSeq) => {
  const productsByCategory = new Map();
  for (const prod of synthProducts) {
    const list = productsByCategory.get(prod.category) || [];
    list.push(prod);
    productsByCategory.set(prod.category, list);
  }

  const docs = [];
  const now = Date.now();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

  for (let i = 0; i < neededCount; i += 1) {
    const seq = startSeq + i + 1;
    const user = synthUsers[i % synthUsers.length];
    const prefs = parseUserPreferences(user.name);

    const preferredProducts = prefs.flatMap((cat) => productsByCategory.get(cat) || []);
    const product = pickWeightedProduct(preferredProducts, synthProducts);
    const eventType = pickEventType();
    const randomOffset = Math.floor(Math.random() * thirtyDaysMs);
    const createdAt = new Date(now - randomOffset);

    docs.push({
      user: user._id,
      product: product._id,
      eventType,
      sessionId: `${SYNTH_SESSION_PREFIX}${user._id.toString().slice(-6)}_${Math.floor(seq / 10)}`,
      createdAt,
      updatedAt: createdAt,
    });
  }

  return docs;
};

const run = async () => {
  try {
    await connectDB();

    const synthUsers = await User.find({
      email: { $regex: `@${SYNTHETIC_EMAIL_DOMAIN}$` },
    })
      .select('_id name')
      .lean();

    const synthProducts = await Product.find({
      name: { $regex: `^\\${SYNTHETIC_TAG}` },
    })
      .select('_id category')
      .lean();

    if (synthUsers.length === 0 || synthProducts.length === 0) {
      throw new Error('Synthetic users or synthetic products not found. Run product and user generators first.');
    }

    const existingSynthCount = await Interaction.countDocuments({
      sessionId: { $regex: `^${SYNTH_SESSION_PREFIX}` },
    });

    const needed = Math.max(0, TARGET_INTERACTIONS - existingSynthCount);
    const newInteractions = buildSyntheticInteractions(
      synthUsers,
      synthProducts,
      needed,
      existingSynthCount
    );

    if (newInteractions.length > 0) {
      await Interaction.insertMany(newInteractions, { ordered: false });
    }

    const byEvent = await Interaction.aggregate([
      { $match: { sessionId: { $regex: `^${SYNTH_SESSION_PREFIX}` } } },
      { $group: { _id: '$eventType', count: { $sum: 1 } } },
    ]);

    const totalSynthInteractions = await Interaction.countDocuments({
      sessionId: { $regex: `^${SYNTH_SESSION_PREFIX}` },
    });
    const totalInteractionsInDB = await Interaction.countDocuments();

    console.log(
      JSON.stringify(
        {
          addedSyntheticInteractions: newInteractions.length,
          totalSynthInteractions,
          totalInteractionsInDB,
          breakdownByEventType: byEvent,
        },
        null,
        2
      )
    );
  } catch (error) {
    console.error('Error generating synthetic interactions:', error.message);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
};

run();