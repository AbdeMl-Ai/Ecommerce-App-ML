import { normalizeProductImage } from './productImage';

const getProductId = (product) => (
  product?._id ?? product?.id ?? product?.product_id ?? product?.productId
);

const normalizeRecommendationProducts = (response) => {
  const items = Array.isArray(response)
    ? response
    : Array.isArray(response?.recommendations)
      ? response.recommendations
      : [];

  return items
    .map((item) => {
      const id = getProductId(item);
      if (id === undefined || id === null || String(id).trim() === '') return null;
      return { ...item, _id: String(id), image: normalizeProductImage(item.image) };
    })
    .filter(Boolean);
};

export default normalizeRecommendationProducts;
export { normalizeProductImage as normalizeRecommendationImage };
