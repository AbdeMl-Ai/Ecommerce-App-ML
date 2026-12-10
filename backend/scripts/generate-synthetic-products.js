import connectDB, { disconnectDB } from '../config/db.js';
import Product from '../models/productModel.js';
import User from '../models/userModel.js';


const SYNTHETIC_TAG = '[SYNTH]';
const TARGET_COUNT = 120;

const CATALOG_CONFIG = [
  {
    category: 'Electronics',
    brands: ['SonicWave', 'PulseTech', 'VortexLab', 'ApexGear'],
    items: ['Wireless Headphones', 'Mechanical Keyboard', 'USB-C Hub', 'Smart Lamp', 'Webcam Pro'],
    priceRange: [25, 220],
  },
  {
    category: 'Home & Kitchen',
    brands: ['NordicHome', 'UrbanBrew', 'PureCook', 'CasaLiving'],
    items: ['Ceramic Kettle', 'Air Fryer Compact', 'Espresso Grinder', 'Storage Set', 'Table Mixer'],
    priceRange: [20, 180],
  },
  {
    category: 'Fitness & Outdoors',
    brands: ['PeakStride', 'TrailForge', 'CoreFlex', 'SummitPro'],
    items: ['Yoga Mat Pro', 'Resistance Bands', 'Insulated Bottle', 'Trail Backpack', 'Jump Rope'],
    priceRange: [15, 130],
  },
  {
    category: 'Fashion & Accessories',
    brands: ['AtelierNord', 'KuroWear', 'SolisStyle', 'ThreadLine'],
    items: ['Cotton Hoodie', 'Canvas Tote', 'Minimalist Watch', 'Running Cap', 'Leather Belt'],
    priceRange: [18, 150],
  },
];

const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const randomPrice = (min, max) => Number((Math.random() * (max - min) + min).toFixed(2));

const getOwnerUserId = async () => {
  const existingUser = await User.findOne().select('_id').lean();
  if (!existingUser) {
    throw new Error('No User found in database. Create or seed at least one user before generating products.');
  }
  return existingUser._id;
};

const buildSyntheticProducts = (ownerId, existingCount) => {
  const needed = Math.max(0, TARGET_COUNT - existingCount);
  const docs = [];

  for (let i = 0; i < needed; i += 1) {
    const seq = existingCount + i + 1;
    const group = CATALOG_CONFIG[i % CATALOG_CONFIG.length];
    const brand = group.brands[i % group.brands.length];
    const baseItem = group.items[i % group.items.length];
    const [minPrice, maxPrice] = group.priceRange;

    docs.push({
      user: ownerId,
      name: `${SYNTHETIC_TAG} ${brand} ${baseItem} #${seq}`,
      image: `/images/synthetic-${group.category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`,
      brand,
      category: group.category,
      description: `${SYNTHETIC_TAG} Synthetic ${baseItem.toLowerCase()} from ${brand} in ${group.category}.`,
      price: randomPrice(minPrice, maxPrice),
      countInStock: randomInt(5, 100),
    });
  }

  return docs;
};

const run = async () => {
  try {
    await connectDB();

    const ownerId = await getOwnerUserId();
    const existingSynthCount = await Product.countDocuments({
      name: { $regex: `^\\${SYNTHETIC_TAG}` },
    });

    const newProducts = buildSyntheticProducts(ownerId, existingSynthCount);

    if (newProducts.length > 0) {
      await Product.insertMany(newProducts, { ordered: false });
    }

    const totalSynthCount = await Product.countDocuments({
      name: { $regex: `^\\${SYNTHETIC_TAG}` },
    });
    const totalProductsCount = await Product.countDocuments();

    console.log(
      JSON.stringify(
        {
          addedSyntheticProducts: newProducts.length,
          totalSyntheticProducts: totalSynthCount,
          totalProductsInDB: totalProductsCount,
        },
        null,
        2
      )
    );
  } catch (error) {
    console.error('Error generating synthetic products:', error.message);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
};

run();