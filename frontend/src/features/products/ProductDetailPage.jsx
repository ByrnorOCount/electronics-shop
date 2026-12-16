import React, { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useAppSelector } from "../../store/hooks";
import { useApi } from "../../hooks/useApi";
import { productService } from "../../api";
import toast from "react-hot-toast";
import { useCartActions } from "../cart/useCartActions";
import { useWishlistActions } from "../wishlist/useWishlistActions";
import ProductCard from "./components/ProductCard";
import Spinner from "../../components/ui/Spinner";
import ChatbotWidget from "../chatbot/ChatbotWidget";
import ComparisonTray from "./components/ComparisonTray";
import {
  getProductComparisonType,
  useProductComparison,
} from "./useProductComparison";

const RECENTLY_VIEWED_STORAGE_KEY = "electronics-shop:recently-viewed";

const formatSpecificationLabel = (key) =>
  key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/^./, (character) => character.toUpperCase());

const formatSpecificationValue = (value) => {
  if (Array.isArray(value)) return value.join(", ");
  if (value && typeof value === "object") return JSON.stringify(value);
  return String(value);
};

const ProductDetailPage = () => {
  const { id } = useParams();
  const [recentlyViewedProducts, setRecentlyViewedProducts] = useState([]);
  const { comparisonIds, comparisonCategoryId, comparisonType, toggleComparison, clearComparison } =
    useProductComparison();
  const [reviewData, setReviewData] = useState({
    reviews: [],
    averageRating: 0,
    reviewCount: 0,
    canReview: false,
    reviewReason: "Sign in to write a review.",
  });
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const {
    data: product,
    isLoading,
    isError,
    request: fetchProduct,
  } = useApi(productService.getProductById);
  const {
    data: similarProductsData,
    isLoading: isLoadingSimilar,
    request: fetchRecommendedProducts,
  } = useApi(productService.getRecommendations);
  const { addItem: addItemToCart } = useCartActions();
  const {
    addItem: addToWishlist,
    removeItem: removeFromWishlist,
    isLoading: isWishlistLoading,
  } = useWishlistActions();

  const similarProducts = similarProductsData;

  useEffect(() => {
    let isCurrentPage = true;

    const loadProductContext = async () => {
      if (!id) return;

      try {
        const viewedProduct = await fetchProduct(id);
        if (!isCurrentPage || !viewedProduct) return;

        let previousProductIds = [];
        try {
          const storedIds = JSON.parse(
            window.localStorage.getItem(RECENTLY_VIEWED_STORAGE_KEY) || "[]",
          );
          if (Array.isArray(storedIds)) {
            previousProductIds = storedIds
              .map(Number)
              .filter(
                (productId) =>
                  Number.isInteger(productId) &&
                  productId > 0 &&
                  productId !== Number(viewedProduct.id),
              )
              .slice(0, 5);
          }
          window.localStorage.setItem(
            RECENTLY_VIEWED_STORAGE_KEY,
            JSON.stringify([Number(viewedProduct.id), ...previousProductIds]),
          );
        } catch {
          previousProductIds = [];
        }

        fetchRecommendedProducts(
          [Number(viewedProduct.id), ...previousProductIds],
          5
        ).catch(() => {});

        const products = await Promise.all(
          previousProductIds.map(async (productId) => {
            try {
              return await productService.getProductById(productId);
            } catch {
              return null;
            }
          }),
        );

        if (isCurrentPage) {
          setRecentlyViewedProducts(products.filter(Boolean));
        }
      } catch {
        setRecentlyViewedProducts([]);
      }
    };

    loadProductContext();

    return () => {
      isCurrentPage = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]); // Rerun when the product ID in the URL changes

  useEffect(() => {
    if (!id) return;

    let isCurrentPage = true;
    productService
      .getProductReviews(id)
      .then((data) => {
        if (isCurrentPage) setReviewData(data);
      })
      .catch(() => {
        if (isCurrentPage) {
          setReviewData({
            reviews: [],
            averageRating: 0,
            reviewCount: 0,
            canReview: false,
            reviewReason: "Reviews are unavailable.",
          });
        }
      });

    return () => {
      isCurrentPage = false;
    };
  }, [id]);

  const { token } = useAppSelector((state) => state.auth);
  const wishlistItems = useAppSelector((state) => state.wishlist.items);
  // Safely check if the product is wishlisted, even if product is not yet loaded.
  const isWishlisted = product
    ? wishlistItems.some((item) => item.id === product.id)
    : false;
  const navigate = useNavigate();
  const [isWishlistHovered, setIsWishlistHovered] = useState(false);

  const handleComparisonToggle = () => {
    if (!product) return;
    const result = toggleComparison(product);
    if (!result.changed && result.reason === "limit") {
      toast.error("You can compare up to 4 products.", {
        id: "comparison-limit",
      });
    } else if (!result.changed && result.reason === "category") {
      toast.error("Choose products from the same subcategory to compare.", {
        id: "comparison-category",
      });
    }
  };

  const handleAddToCart = async () => {
    if (!product) return;
    // The useCartActions hook handles all logic for guests vs. logged-in users.
    // It also provides user feedback via toasts.
    addItemToCart(product);
  };

  const handleWishlistToggle = async () => {
    if (!product) return;

    if (!token) {
      // Redirect to login if a guest tries to use the wishlist
      toast.error("Please log in to use the wishlist.");
      navigate("/login", { state: { from: `/products/${product.id}` } });
      return;
    }

    if (isWishlisted) {
      removeFromWishlist(product.id);
    } else {
      // The hook handles adding the full product object
      addToWishlist(product);
    }
  };

  const handleReviewSubmit = async (event) => {
    event.preventDefault();
    if (!token) {
      navigate("/login", { state: { from: `/products/${product.id}` } });
      return;
    }

    setIsSubmittingReview(true);
    try {
      await productService.submitProductReview(
        product.id,
        reviewRating,
        reviewText
      );
      toast.success("Review submitted.");
      setReviewText("");
      setReviewRating(5);
      const updated = await productService.getProductReviews(product.id);
      setReviewData(updated);
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Could not submit your review."
      );
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const isCurrentlyLoading = isWishlistLoading(product?.id);

  const StockDisplay = ({ stock }) => {
    if (stock === 0) {
      return <p className="text-red-600 font-semibold mb-6">Out of Stock</p>;
    }
    if (stock <= 10) {
      return (
        <p className="text-orange-500 font-semibold mb-6">
          Low Stock: {stock} remaining
        </p>
      );
    }
    return (
      <p className="text-green-600 font-semibold mb-6">
        In Stock ({stock} available)
      </p>
    );
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-96">
        <Spinner size={12} />
      </div>
    );
  }
  if (isError)
    return (
      <div className="text-center p-8 text-red-500">Product not found.</div>
    );
  // Don't render the component until the product has been fetched.
  if (!product) return null;

  const specificationEntries =
    product.specifications &&
    typeof product.specifications === "object" &&
    !Array.isArray(product.specifications)
      ? Object.entries(product.specifications).filter(
          ([, value]) => value !== null && value !== undefined && value !== "",
        )
      : [];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 w-full">
      <div className="bg-white p-8 rounded-lg shadow-md">
        <div className="flex flex-col md:flex-row gap-8">
          <img
            src={product.image_url || "https://via.placeholder.com/400"}
            alt={product.name}
            className="w-full md:w-1/2 rounded-lg shadow-lg object-cover"
          />
          <div className="flex flex-col justify-center gap-y-4">
            <div>
              <h1 className="text-4xl font-bold">{product.name}</h1>
              {product.category_name && (
                <p className="text-md text-gray-500 mt-1">
                  Category: {product.category_name}
                </p>
              )}
            </div>
            <p className="text-2xl text-gray-900">
              ${Number(product.price).toFixed(2)}
            </p>
            <p className="text-lg text-gray-800 leading-relaxed">
              {product.description}
            </p>

            <StockDisplay stock={product.stock} />

            {/* Recommendation message for low/no stock */}
            {product.stock <= 5 && ( // This div already has mb-6, which is fine as it's a distinct block
              <div className="bg-yellow-100 border-l-4 border-yellow-500 text-yellow-700 p-4 rounded-md">
                <p className="font-bold">
                  {product.stock === 0
                    ? "This item is out of stock."
                    : "Stock is running low!"}
                </p>
                <p>
                  Why not{" "}
                  <Link
                    to="/products"
                    className="underline hover:text-yellow-800"
                  >
                    check out other products
                  </Link>{" "}
                  {product.category_name && (
                    <>or browse items in the same category below?</>
                  )}
                </p>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-4">
              <button
                onClick={handleAddToCart}
                disabled={product.stock === 0}
                className="bg-green-600 text-white font-bold py-3 px-6 rounded hover:bg-green-700 transition duration-300 flex-1 text-center disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {product.stock === 0 ? "Out of Stock" : "Add to Cart"}
              </button>
              <button
                type="button"
                onClick={handleComparisonToggle}
                className={`font-bold py-3 px-6 rounded flex-1 text-center ${
                  comparisonIds.includes(product.id)
                    ? "bg-indigo-100 text-indigo-700"
                    : "bg-indigo-600 text-white hover:bg-indigo-700"
                }`}
                disabled={
                  (
                    !comparisonIds.includes(product.id) &&
                    comparisonCategoryId &&
                    comparisonCategoryId !== product.category_id
                  ) || (
                    !comparisonIds.includes(product.id) &&
                    comparisonType &&
                    getProductComparisonType(product) &&
                    comparisonType !== getProductComparisonType(product)
                  )
                }
              >
                {comparisonIds.includes(product.id)
                  ? "Added to Comparison"
                  : "Compare"}
              </button>
              {isWishlisted ? (
                <button
                  onClick={handleWishlistToggle}
                  onMouseEnter={() => setIsWishlistHovered(true)}
                  onMouseLeave={() => setIsWishlistHovered(false)}
                  disabled={isCurrentlyLoading}
                  className="bg-red-400 text-white font-bold py-3 px-6 rounded hover:bg-red-500 transition duration-300 flex-1 text-center disabled:bg-gray-400"
                >
                  <span className="inline-block w-42">
                    {isCurrentlyLoading
                      ? "Updating..."
                      : isWishlistHovered
                        ? "Remove from Wishlist"
                        : "Added to Wishlist"}
                  </span>
                </button>
              ) : (
                <button
                  onClick={handleWishlistToggle}
                  disabled={isCurrentlyLoading}
                  className="bg-red-600 text-white font-bold py-3 px-6 rounded hover:bg-red-700 transition duration-300 flex-1 text-center disabled:bg-gray-400"
                >
                  <span className="inline-block w-40">Add to Wishlist</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <section className="mt-10" aria-labelledby="product-reviews-heading">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="product-reviews-heading" className="text-2xl font-bold">
              Ratings & reviews
            </h2>
            <p className="mt-1 text-gray-600">
              {reviewData.reviewCount === 0
                ? "No verified purchases have reviewed this product yet."
                : `${reviewData.averageRating.toFixed(1)} out of 5 from ${reviewData.reviewCount} review${reviewData.reviewCount === 1 ? "" : "s"}`}
            </p>
          </div>
          {reviewData.reviewCount > 0 && (
            <span
              className="text-lg font-semibold text-amber-600"
              aria-label={`${reviewData.averageRating.toFixed(1)} out of 5 stars`}
            >
              {"★".repeat(Math.round(reviewData.averageRating))}
              <span className="text-gray-300">
                {"★".repeat(5 - Math.round(reviewData.averageRating))}
              </span>
            </span>
          )}
        </div>

        {reviewData.canReview ? (
          <form
            onSubmit={handleReviewSubmit}
            className="mb-8 rounded-lg border border-gray-200 bg-white p-5"
          >
            <h3 className="mb-3 font-semibold">Write a review</h3>
            <label className="mb-3 block text-sm font-medium text-gray-700">
              Rating
              <select
                value={reviewRating}
                onChange={(event) => setReviewRating(Number(event.target.value))}
                className="ml-3 rounded border border-gray-300 px-3 py-2"
              >
                {[5, 4, 3, 2, 1].map((rating) => (
                  <option key={rating} value={rating}>
                    {rating} star{rating === 1 ? "" : "s"}
                  </option>
                ))}
              </select>
            </label>
            <textarea
              rows="4"
              value={reviewText}
              onChange={(event) => setReviewText(event.target.value)}
              minLength={10}
              maxLength={2000}
              required
              className="w-full rounded-md border border-gray-300 px-3 py-2"
              placeholder="Share how this product performed..."
            />
            <button
              type="submit"
              disabled={isSubmittingReview}
              className="mt-3 rounded bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {isSubmittingReview ? "Submitting..." : "Submit review"}
            </button>
          </form>
        ) : (
          reviewData.reviewReason && (
            <p className="mb-8 rounded-md bg-gray-50 p-4 text-sm text-gray-600">
              {reviewData.reviewReason}
            </p>
          )
        )}

        {reviewData.reviews.length > 0 && (
          <div className="space-y-4">
            {reviewData.reviews.map((review) => (
              <article
                key={review.id}
                className="rounded-lg border border-gray-200 bg-white p-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold text-gray-900">
                      {review.first_name} {review.last_name}
                    </p>
                    <p
                      className="text-sm text-amber-600"
                      aria-label={`${review.rating} out of 5 stars`}
                    >
                      {"★".repeat(review.rating)}
                      <span className="text-gray-300">
                        {"★".repeat(5 - review.rating)}
                      </span>
                    </p>
                  </div>
                  <time
                    className="text-xs text-gray-500"
                    dateTime={review.created_at}
                  >
                    {new Date(review.created_at).toLocaleDateString()}
                  </time>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-gray-700">
                  {review.review}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      {specificationEntries.length > 0 && (
        <section
          className="mt-10"
          aria-labelledby="product-specifications-heading"
        >
          <div className="mb-4">
            <h2
              id="product-specifications-heading"
              className="text-2xl font-bold"
            >
              Technical specifications
            </h2>
            <p className="mt-1 text-gray-600">
              Core hardware and connection details.
            </p>
          </div>
          <dl className="divide-y divide-gray-200 border-y border-gray-300">
            {specificationEntries.map(([key, value], index) => (
              <div
                key={key}
                className={`grid gap-1 px-3 py-3 sm:grid-cols-[minmax(12rem,1fr)_2fr] sm:gap-6 ${
                  index % 2 === 0 ? "bg-gray-50" : "bg-white"
                }`}
              >
                <dt className="text-sm font-semibold text-gray-800">
                  {formatSpecificationLabel(key)}
                </dt>
                <dd className="break-words text-sm font-medium text-gray-950">
                  {formatSpecificationValue(value)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section aria-labelledby="product-guide-heading" className="mt-10">
        <div className="mb-4">
          <h2 id="product-guide-heading" className="text-2xl font-bold">
            Product guide
          </h2>
          <p className="mt-1 text-gray-600">
            Ask about specifications, project ideas, or coding with this
            product.
          </p>
        </div>
        <ChatbotWidget product={product} />
        <p className="mt-2 text-xs text-gray-500">
          Supplemental research may use manufacturer guides and Wikipedia; store
          price and stock come from ElectroShop.
        </p>
      </section>

      {similarProducts && similarProducts.length > 1 && (
        <div className="mt-12">
          <h2 className="text-3xl font-bold mb-6 text-center">
            Similar Products
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {similarProducts
              .filter((p) => p.id !== product.id) // Exclude the current product
              .map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
          </div>
        </div>
      )}

      {recentlyViewedProducts.length > 0 && (
        <section className="mt-12" aria-labelledby="recently-viewed-heading">
          <h2 id="recently-viewed-heading" className="mb-6 text-2xl font-bold">
            Recently viewed
          </h2>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {recentlyViewedProducts.map((recentProduct) => (
              <ProductCard key={recentProduct.id} product={recentProduct} />
            ))}
          </div>
        </section>
      )}
      <ComparisonTray
        comparisonIds={comparisonIds}
        clearComparison={clearComparison}
      />
    </div>
  );
};

export default ProductDetailPage;
