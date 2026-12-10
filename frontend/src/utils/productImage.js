const FALLBACK_PRODUCT_IMAGE = '/images/sample.jpg';

const normalizeProductImage = (image) => {
  const normalizedImage = typeof image === 'string' ? image.trim() : '';
  if (!normalizedImage || /synthetic-/i.test(normalizedImage)) return FALLBACK_PRODUCT_IMAGE;
  if (/^https?:\/\//i.test(normalizedImage) || normalizedImage.startsWith('/')) return normalizedImage;
  return `/images/${normalizedImage}`;
};

const handleProductImageError = (event) => {
  event.currentTarget.onerror = null;
  event.currentTarget.src = FALLBACK_PRODUCT_IMAGE;
};

export { FALLBACK_PRODUCT_IMAGE, handleProductImageError, normalizeProductImage };
