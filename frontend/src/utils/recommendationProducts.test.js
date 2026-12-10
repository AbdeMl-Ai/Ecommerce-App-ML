import normalizeRecommendationProducts, { normalizeRecommendationImage } from './recommendationProducts';

test('normalizes recommendation IDs and ignores invalid entries', () => {
  const result = normalizeRecommendationProducts({
    recommendations: [
      { product_id: 'product-1', name: 'One' },
      { id: 'product-2', name: 'Two' },
      { name: 'Missing ID' },
    ],
  });

  expect(result).toEqual([
    { product_id: 'product-1', name: 'One', _id: 'product-1', image: '/images/sample.jpg' },
    { id: 'product-2', name: 'Two', _id: 'product-2', image: '/images/sample.jpg' },
  ]);
});

test.each([
  [undefined, '/images/sample.jpg'],
  ['', '/images/sample.jpg'],
  ['/images/airpods.jpg', '/images/airpods.jpg'],
  ['https://example.test/product.jpg', 'https://example.test/product.jpg'],
  ['camera.jpg', '/images/camera.jpg'],
  ['/images/synthetic-electronics.jpg', '/images/sample.jpg'],
  ['synthetic-fashion-accessories.jpg', '/images/sample.jpg'],
])('normalizes recommendation image %p', (image, expected) => {
  expect(normalizeRecommendationImage(image)).toBe(expected);
});
