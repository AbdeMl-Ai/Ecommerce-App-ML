import { Col, Row } from 'react-bootstrap';
import ApiError from './ApiError';
import Product from './Product';

const RecommendationSection = ({
  title,
  eyebrow,
  products,
  isLoading,
  error,
  refetch,
  hideOnEmpty = false,
  hideOnError = false,
  skeletonCount = 4,
}) => {
  if (!isLoading && !error && products.length === 0 && hideOnEmpty) return null;
  if (error && hideOnError) return null;

  const headingId = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-title`;

  return (
    <section className="recommendation-section" aria-labelledby={headingId}>
      <div className="page-heading">
        <div>
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h2 id={headingId}>{title}</h2>
        </div>
      </div>
      {isLoading ? (
        <Row className="g-4" aria-label={`Loading ${title}`} aria-busy="true">
          {Array.from({ length: skeletonCount }, (_, index) => (
            <Col xs={12} sm={6} lg={4} xl={3} key={index}>
              <div className="catalog-skeleton" aria-hidden="true" />
            </Col>
          ))}
        </Row>
      ) : error ? (
        <ApiError error={error} title={`Unable to load ${title.toLowerCase()}`} onRetry={refetch} />
      ) : products.length === 0 ? (
        <p className="text-muted">No recommendations are available right now.</p>
      ) : (
        <Row className="g-4">
          {products.map((product) => (
            <Col key={product._id} xs={12} sm={6} lg={4} xl={3}>
              <Product product={product} />
            </Col>
          ))}
        </Row>
      )}
    </section>
  );
};

export default RecommendationSection;
