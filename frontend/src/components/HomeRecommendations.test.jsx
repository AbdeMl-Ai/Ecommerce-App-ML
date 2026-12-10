import { render, screen } from '@testing-library/react';
import HomeRecommendations from './HomeRecommendations';

let mockUserId;
let mockHybridResult;
let mockPopularityResult;

jest.mock('react-redux', () => ({
  useSelector: (selector) => selector({ auth: { userInfo: mockUserId ? { _id: mockUserId } : null } }),
}));
jest.mock('../slices/recommendationsApiSlice', () => ({
  useGetHybridRecommendationsQuery: () => mockHybridResult,
  useGetPopularityRecommendationsQuery: () => mockPopularityResult,
}));
jest.mock('./RecommendationSection', () => ({ title, products }) => (
  <div><h2>{title}</h2><span>{products.length}</span></div>
));

beforeEach(() => {
  mockUserId = undefined;
  mockHybridResult = {
    currentData: undefined,
    isLoading: false,
    isFetching: false,
    error: undefined,
    refetch: jest.fn(),
  };
  mockPopularityResult = {
    currentData: { recommendations: [{ product_id: 'popular-1' }] },
    isLoading: false,
    isFetching: false,
    error: undefined,
    refetch: jest.fn(),
  };
});

test('uses popularity immediately for anonymous users', () => {
  render(<HomeRecommendations />);

  expect(screen.getByRole('heading', { name: 'Popular Products' })).toBeInTheDocument();
  expect(screen.getByText('1')).toBeInTheDocument();
});

test('falls back to popularity when a signed-in user has no hybrid recommendations', () => {
  mockUserId = 'user-1';
  mockHybridResult.currentData = { recommendations: [] };

  render(<HomeRecommendations />);

  expect(screen.getByRole('heading', { name: 'Popular Products' })).toBeInTheDocument();
});

test('uses hybrid recommendations when they are available', () => {
  mockUserId = 'user-1';
  mockHybridResult.currentData = { recommendations: [{ product_id: 'hybrid-1' }] };

  render(<HomeRecommendations />);

  expect(screen.getByRole('heading', { name: 'Recommended for You' })).toBeInTheDocument();
  expect(screen.getByText('1')).toBeInTheDocument();
});
