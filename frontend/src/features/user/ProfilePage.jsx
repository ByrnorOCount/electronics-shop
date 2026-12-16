import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { logout } from "../auth/authSlice";
import toast from "react-hot-toast";
import Modal from "../../components/ui/Modal";
import Button from "../../components/ui/Button";
import Icon from "../../components/ui/Icon";
import { promotionService } from "../../api";
import ProductCard from "../products/components/ProductCard";
import { productService } from "../../api";

export default function ProfilePage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { user } = useAppSelector((state) => state.auth);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [recommendedProducts, setRecommendedProducts] = useState([]);
  const [loyaltyStatus, setLoyaltyStatus] = useState(null);

  useEffect(() => {
    let isCurrentPage = true;
    let viewedIds = [];
    try {
      const storedIds = JSON.parse(
        window.localStorage.getItem("electronics-shop:recently-viewed") || "[]"
      );
      if (Array.isArray(storedIds)) {
        viewedIds = storedIds
          .map(Number)
          .filter((id) => Number.isInteger(id) && id > 0);
      }
    } catch {
      viewedIds = [];
    }

    productService
      .getRecommendations(viewedIds, 4)
      .then((products) => {
        if (isCurrentPage) setRecommendedProducts(products);
      })
      .catch(() => {
        if (isCurrentPage) setRecommendedProducts([]);
      });

    return () => {
      isCurrentPage = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (user?.role?.toLowerCase() !== "customer") return () => {};
    promotionService
      .getLoyaltyStatus()
      .then((status) => {
        if (active) setLoyaltyStatus(status);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  const handleLogout = () => {
    dispatch(logout());
    toast.success("You have been logged out.");
    navigate("/"); // Redirect to home after logout
  };

  const userName = user?.first_name
    ? `${user.first_name} ${user.last_name}`
    : user?.email;

  const profileLinks = [
    {
      to: "/settings",
      icon: "security",
      title: "Login & Security",
      description: "Edit login, name, and password.",
      color: "green",
    },
    {
      to: "/orders",
      icon: "orders",
      title: "Your Orders",
      description: "Track, return, or buy things again.",
      color: "blue",
    },
    {
      to: "/wishlist",
      icon: "wishlist",
      title: "Your Wishlist",
      description: "View and manage your saved items.",
      color: "red",
    },
    {
      to: "/notifications",
      icon: "notifications",
      title: "Notifications",
      description: "View your account alerts and messages.",
      color: "yellow",
    },
    {
      to: "/support",
      icon: "support",
      title: "Customer Support",
      description: "Get help with your account or orders.",
      color: "purple",
    },
  ];

  const colorClasses = {
    green: "bg-green-100 text-green-600",
    blue: "bg-blue-100 text-blue-600",
    red: "bg-red-100 text-red-600",
    yellow: "bg-yellow-100 text-yellow-600",
    purple: "bg-purple-100 text-purple-600",
    gray: "bg-gray-100 text-gray-600",
  };

  return (
    <main className="flex-grow max-w-6xl mx-auto px-4 py-12 w-full">
      <div className="mb-8">
        <h1 className="text-3xl font-bold">Welcome, {userName}!</h1>
        <p className="text-gray-600">
          Manage your account and view your activity here.
        </p>
      </div>

      {user?.role?.toLowerCase() === "customer" && user.loyalty_tier && (
        <section className="mb-8 flex flex-wrap items-center justify-between gap-4 border-l-4 border-blue-600 bg-white px-5 py-4 shadow-sm">
          <div>
            <p className="text-sm font-medium text-gray-500">Loyalty tier</p>
            <p className="text-xl font-semibold text-gray-900">
              {user.loyalty_tier}
            </p>
            <p className="text-sm text-gray-600">
              {user.loyalty_order_count} eligible{" "}
              {user.loyalty_order_count === 1 ? "order" : "orders"}
            </p>
          </div>
          <p className="text-sm text-gray-700">
            {user.loyalty_next_tier
              ? `${user.orders_to_next_tier} more eligible ${user.orders_to_next_tier === 1 ? "order" : "orders"} to ${user.loyalty_next_tier}`
              : "Highest tier reached"}
          </p>
        </section>
      )}

      {loyaltyStatus && (
        <section className="mb-8 rounded-lg border border-amber-200 bg-amber-50 px-5 py-4">
          <p className="text-sm font-medium text-amber-900">Loyalty points</p>
          <p className="text-2xl font-bold text-amber-950">
            {loyaltyStatus.points} points
          </p>
          <p className="mt-1 text-sm text-amber-800">
            100 points can be redeemed for $1.00 at checkout.
          </p>
        </section>
      )}

      {recommendedProducts.length > 0 && (
        <section className="mb-10" aria-labelledby="recommended-products-heading">
          <h2 id="recommended-products-heading" className="mb-5 text-2xl font-bold">
            Recommended for you
          </h2>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {recommendedProducts.map((product) => (
              <ProductCard key={product.id} product={product} showStockLabel />
            ))}
          </div>
        </section>
      )}

      {/* Account Navigation Links */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {profileLinks.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            className="block p-6 bg-white rounded-lg shadow-md hover:shadow-lg transition-shadow"
          >
            <div className="flex items-start">
              <div
                className={`flex-shrink-0 h-12 w-12 flex items-center justify-center rounded-full ${
                  colorClasses[link.color]
                }`}
              >
                <Icon name={link.icon} />
              </div>
              <div className="ml-4">
                <h3 className="font-semibold text-lg">{link.title}</h3>
                <p className="text-sm text-gray-600 mt-1">{link.description}</p>
              </div>
            </div>
          </Link>
        ))}

        {/* Sign Out Card */}
        <div
          className="p-6 bg-white rounded-lg shadow-md hover:shadow-lg transition-shadow flex items-start cursor-pointer"
          onClick={() => setIsLogoutModalOpen(true)}
        >
          <div
            className={`flex-shrink-0 h-12 w-12 flex items-center justify-center rounded-full ${colorClasses.gray}`}
          >
            <Icon name="sign-out" />
          </div>
          <div className="ml-4">
            <h3 className="font-semibold text-lg">Sign Out</h3>
            <p className="text-sm text-gray-600 mt-1">
              End your current session.
            </p>
          </div>
        </div>
      </div>

      {/* Logout Confirmation Modal */}
      <Modal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        title="Confirm Sign Out"
      >
        <p className="text-gray-600 mb-6">Are you sure you want to sign out?</p>
        <div className="flex justify-end gap-4">
          <Button
            variant="secondary"
            onClick={() => setIsLogoutModalOpen(false)}
          >
            Cancel
          </Button>
          <Button
            onClick={handleLogout}
            className="bg-red-600 hover:bg-red-700 text-white"
          >
            Sign Out
          </Button>
        </div>
      </Modal>
    </main>
  );
}
