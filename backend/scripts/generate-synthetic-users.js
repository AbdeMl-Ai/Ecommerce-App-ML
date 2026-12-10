import connectDB, { disconnectDB } from '../config/db.js';
import User from '../models/userModel.js';

const SYNTHETIC_TAG = '[SYNTH]';
const TARGET_COUNT = 80;
const SYNTHETIC_EMAIL_DOMAIN = 'synth-ecom.local';

const PREFERENCE_PROFILES = [
  ['Electronics'],
  ['Home & Kitchen'],
  ['Fitness & Outdoors'],
  ['Fashion & Accessories'],
  ['Electronics', 'Home & Kitchen'],
  ['Fitness & Outdoors', 'Fashion & Accessories'],
];

const buildSyntheticUsers = (existingCount) => {
  const needed = Math.max(0, TARGET_COUNT - existingCount);
  const docs = [];

  for (let i = 0; i < needed; i += 1) {
    const seq = existingCount + i + 1;
    const prefs = PREFERENCE_PROFILES[i % PREFERENCE_PROFILES.length];

    docs.push({
      name: `${SYNTHETIC_TAG} User ${seq} (${prefs.join(', ')})`,
      email: `synth_user_${seq}@${SYNTHETIC_EMAIL_DOMAIN}`,
      password: `SynthPass!${seq}`,
      status: 'active',
      isAdmin: false,
    });
  }

  return docs;
};

const run = async () => {
  try {
    await connectDB();

    const existingSynthCount = await User.countDocuments({
      email: { $regex: `@${SYNTHETIC_EMAIL_DOMAIN}$` },
    });

    const newUsers = buildSyntheticUsers(existingSynthCount);

    if (newUsers.length > 0) {
      await User.insertMany(newUsers, { ordered: false });
    }

    const totalSynthCount = await User.countDocuments({
      email: { $regex: `@${SYNTHETIC_EMAIL_DOMAIN}$` },
    });
    const totalUsersCount = await User.countDocuments();

    console.log(
      JSON.stringify(
        {
          addedSyntheticUsers: newUsers.length,
          totalSyntheticUsers: totalSynthCount,
          totalUsersInDB: totalUsersCount,
        },
        null,
        2
      )
    );
  } catch (error) {
    console.error('Error generating synthetic users:', error.message);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
};

run();