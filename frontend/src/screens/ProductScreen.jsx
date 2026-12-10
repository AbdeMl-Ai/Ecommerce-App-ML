import { useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { Row, Col, Button, Form } from 'react-bootstrap';
import { useDispatch } from 'react-redux';
import Rating from '../components/Rating';
import { useGetProductDetailQuery } from '../slices/productsApiSlice';
import Loader from '../components/Loader';
import ApiError from '../components/ApiError';
import StatusBadge from '../components/StatusBadge';
import formatCurrency from '../utils/formatCurrency';
import { addToCart } from '../slices/cartSlice';
import ProductReviews from '../components/ProductReviews';
import { useEffect } from 'react';
import { useLogInteractionMutation } from '../slices/interactionsApiSlice';
import { useGetSimilarRecommendationsQuery } from '../slices/recommendationsApiSlice';
import normalizeRecommendationProducts from '../utils/recommendationProducts';
import RecommendationSection from '../components/RecommendationSection';
import { handleProductImageError, normalizeProductImage } from '../utils/productImage';

const ProductScreen = () => {
  const { id: productId } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [logInteraction] = useLogInteractionMutation();
  const [qty, setQty] = useState(1);
  const { data: product, isLoading, error, refetch } = useGetProductDetailQuery(productId);
  const similarQuery = useGetSimilarRecommendationsQuery({ productId }, { skip: !productId });
  const similarProducts = normalizeRecommendationProducts(similarQuery.currentData);
  useEffect(() => {
  if (product?._id) {
    logInteraction({ productId: product._id, eventType: 'view' }).catch(() => {});
  }
}, [product?._id, logInteraction]);

  const addToCartHandler = () => {
  logInteraction({ productId: product._id, eventType: 'add_to_cart' }).catch(() => {});
  dispatch(addToCart({ ...product, qty }));
  navigate('/cart');
};

  return (
    <>
      <Link className="back-link" to="/products">← Back to collection</Link>
      {isLoading ? <Loader /> : error ? [400, 404].includes(error.status) ? <div className="empty-state"><h1>Product not found</h1><p>This product is unavailable or the link is incorrect.</p><a href="/products" className="btn btn-primary">Back to products</a></div> : <ApiError error={error} title="Unable to load this product" onRetry={refetch} /> : (
        <><Row className="g-4 g-lg-5 product-detail">
          <Col lg={6}><div className="detail-image"><img src={normalizeProductImage(product.image)} alt={product.name} onError={handleProductImageError} /></div></Col>
          <Col lg={6}><div className="detail-copy">
            <p className="eyebrow">{product.brand} / {product.category}</p><h1>{product.name}</h1>
            <Rating value={product.rating} text={`${product.numReviews} reviews`} />
            <p className="detail-price">{formatCurrency(product.price)}</p>
            <StatusBadge positive={product.countInStock > 0}>{product.countInStock > 0 ? 'In stock' : 'Out of stock'}</StatusBadge>
            <p className="detail-description">{product.description}</p>
            <div className="purchase-controls">
              {product.countInStock > 0 && <Form.Group controlId="product-quantity"><Form.Label>Quantity</Form.Label><Form.Select value={qty} onChange={(e) => setQty(Number(e.target.value))}>{Array.from({ length: product.countInStock }, (_, x) => <option key={x + 1} value={x + 1}>{x + 1}</option>)}</Form.Select></Form.Group>}
              <Button disabled={product.countInStock === 0} onClick={addToCartHandler}>Add to cart <span aria-hidden="true">→</span></Button>
            </div>
            <div className="purchase-note"><strong>Secure payment via Razorpay</strong><p>Available payment methods appear at checkout. Follow your order status from your account.</p></div>
          </div></Col>
        </Row><ProductReviews key={product._id} product={product} />
          <RecommendationSection
            title="Similar Products"
            eyebrow="You may also like"
            products={similarProducts}
            isLoading={similarQuery.isLoading || similarQuery.isFetching}
            error={similarQuery.error}
            refetch={similarQuery.refetch}
            hideOnEmpty
            hideOnError
          />
        </>
      )}
    </>
  );
};
export default ProductScreen;
