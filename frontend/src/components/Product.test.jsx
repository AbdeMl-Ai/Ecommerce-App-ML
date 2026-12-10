import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Product from './Product';

const product = {
  _id: 'product-1',
  name: 'Test product',
  image: 'synthetic-electronics.jpg',
  brand: 'Test',
  rating: 4,
  numReviews: 2,
  price: 10,
  countInStock: 1,
};

test('normalizes a relative recommendation image and falls back once on error', () => {
  render(<MemoryRouter><Product product={product} /></MemoryRouter>);

  const image = screen.getByRole('img', { name: 'Test product' });
  expect(image).toHaveAttribute('src', '/images/sample.jpg');

  fireEvent.error(image);

  expect(image.onerror).toBeNull();
  expect(image).toHaveAttribute('src', '/images/sample.jpg');
});
