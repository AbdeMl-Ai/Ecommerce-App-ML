import {
  app, request, startDatabase, stopDatabase, resetDatabase, createProduct,
} from './helpers.js';

beforeAll(startDatabase);
afterAll(stopDatabase);
beforeEach(resetDatabase);

afterEach(() => {
  delete global.fetch;
});

test('similar recommendations hydrate ML product IDs from MongoDB', async () => {
  const product = await createProduct({ name: 'Similar product', image: '/similar.jpg' });
  const other = await createProduct({ name: 'Recommended product', image: '/recommended.jpg' });

  global.fetch = async (url) => {
    expect(url).toBe(`http://127.0.0.1:8001/recommendations/similar/${other._id}?top_n=3`);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        model: 'content_similar',
        product_id: String(other._id),
        recommendations: [{ product_id: String(product._id), name: 'ML name', price: 1 }],
      }),
    };
  };

  const response = await request(app)
    .get(`/api/recommendations/similar/${other._id}?top_n=3`)
    .expect(200);

  expect(response.body.recommendations).toHaveLength(1);
  expect(response.body.recommendations[0]).toMatchObject({
    _id: String(product._id),
    product_id: String(product._id),
    name: 'Similar product',
    image: '/similar.jpg',
  });
});

test('hybrid and popularity endpoints forward configurable query parameters', async () => {
  const product = await createProduct();
  const calls = [];
  global.fetch = async (url) => {
    calls.push(url);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        recommendations: [{ product_id: String(product._id) }],
      }),
    };
  };

  await request(app).get('/api/recommendations/hybrid/user-1?top_n=4&alpha=0.25').expect(200);
  await request(app).get('/api/recommendations/popularity?top_n=2&user_id=user-1').expect(200);

  expect(calls).toEqual([
    'http://127.0.0.1:8001/recommendations/hybrid/user-1?top_n=4&alpha=0.25',
    'http://127.0.0.1:8001/recommendations/popularity?top_n=2&user_id=user-1',
  ]);
});
