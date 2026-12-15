import React, { useEffect } from "react";
import { useAppSelector, useAppDispatch } from "../../store/hooks";
import { fetchWishlist } from "./wishlistSlice";
import ProductCard from "../products/components/ProductCard";
import Spinner from "../../components/ui/Spinner";
import { Link } from "react-router-dom";

export default function WishlistPage() {
  const dispatch = useAppDispatch();
  const { items, status, error } = useAppSelector((state) => state.wishlist);
  const { token } = useAppSelector((state) => state.auth);

  useEffect(() => {
    if (!token) return undefined;

    const refreshWishlist = () => {
      dispatch(fetchWishlist());
    };

    refreshWishlist();
    window.addEventListener("focus", refreshWishlist);

    return () => {
      window.removeEventListener("focus", refreshWishlist);
    };
  }, [token, dispatch]);

  let content;

  if (status === "loading") {
    content = (
      <div className="flex justify-center py-12">
        <Spinner size={10} />
      </div>
    );
  } else if (status === "succeeded" && items.length === 0) {
    content = (
      <div className="text-center bg-white p-12 rounded-lg shadow-sm">
        <p className="text-gray-600 mb-4">Your wishlist is empty.</p>
        <p className="text-sm text-gray-500 mb-6">
          Add products you love to your wishlist to see them here.
        </p>
        <Link
          to="/products"
          className="px-6 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
        >
          Discover Products
        </Link>
      </div>
    );
  } else if (status === "succeeded") {
    content = (
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
        {items.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            showStockLabel
          />
        ))}
      </div>
    );
  } else if (status === "failed") {
    content = <p className="text-center text-red-500">Error: {error}</p>;
  }

  return (
    <main className="flex-grow max-w-6xl mx-auto px-4 py-12 w-full">
      <h1 className="text-3xl font-bold mb-8">My Wishlist</h1>
      {content}
    </main>
  );
}
