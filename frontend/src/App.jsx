import React, { useEffect, useRef } from "react";
import { Routes, Route, Outlet } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import logger from "./utils/logger";
import Layout from "./components/layout/Layout";
import HomePage from "./pages/home/HomePage";
import api from "./api/axios";
import ProductsPage from "./features/products/ProductsPage";
import ProductDetailPage from "./features/products/ProductDetailPage";
import LoginPage from "./features/auth/LoginPage";
import RegisterPage from "./features/auth/RegisterPage";
import AboutPage from "./pages/AboutPage";
import CareersPage from "./pages/CareersPage";
import SupportPage from "./features/support/SupportPage";
import TicketDetailPage from "./features/support/TicketDetailPage";
import WarrantyPage from "./pages/WarrantyPage";
import NotFoundPage from "./pages/NotFoundPage";
import CartPage from "./features/cart/CartPage";
import CartSyncManager from "./features/cart/components/CartSyncManager";
import WishlistPage from "./features/wishlist/WishlistPage";
import CheckoutPage from "./features/checkout-orders/CheckoutPage";
import CheckoutSuccessPage from "./features/checkout-orders/CheckoutSuccessPage";
import OrderConfirmationPage from "./features/checkout-orders/OrderConfirmationPage";
import OrderHistoryPage from "./features/checkout-orders/OrderHistoryPage";
import SettingsPage from "./features/user/SettingsPage";
import NotificationsPage from "./features/notifications/NotificationsPage";
import ProfilePage from "./features/user/ProfilePage";
import ProtectedRoute from "./features/auth/components/ProtectedRoute";
import DashboardHomePage from "./pages/DashboardHomePage";
import DashboardLayout from "./components/layout/DashboardLayout";
import StaffSupportPage from "./features/staff/StaffSupportPage";
import StaffOrdersPage from "./features/staff/StaffOrdersPage";
import StaffProductsPage from "./features/staff/StaffProductsPage";
import AdminCategoriesPage from "./features/admin/AdminCategoriesPage";
import AdminUsersPage from "./features/admin/AdminUsersPage";
import AdminAnalyticsPage from "./features/admin/AdminAnalyticsPage";
import AdminLogsPage from "./features/admin/AdminLogsPage";
import ComparePage from "./features/products/ComparePage";
import AdminPromotionsPage from "./features/admin/AdminPromotionsPage";
import { useAppDispatch } from "./store/hooks";
import { checkAuthStatus } from "./features/auth/authSlice";

/**
 * Fetches the CSRF token from the backend to enable secure requests.
 * This is a key part of the Double-Submit Cookie CSRF protection pattern.
 * It's called once when the application loads.
 */
const initializeCsrf = async () => {
  try {
    await api.get("/csrf-token");
  } catch (error) {
    logger.error("Failed to fetch CSRF token:", error);
  }
};

function App() {
  const dispatch = useAppDispatch();
  const authCheckStarted = useRef(false);
  // Fetch the CSRF token when the application first loads.
  // This ensures that subsequent state-changing API calls (POST, PUT, DELETE)
  // will have the necessary token to pass the backend's security check.
  useEffect(() => {
    // Clean up the URL if it contains the Facebook OAuth redirect artifact.
    if (window.location.hash && window.location.hash === "#_=_") {
      // Use replaceState to remove the hash from the URL without reloading the page.
      window.history.replaceState(
        null,
        document.title,
        window.location.pathname + window.location.search
      );
    }

    initializeCsrf();
    const isSocialLoginCallback =
      new URLSearchParams(window.location.search).get("status") === "success";
    if (!isSocialLoginCallback && !authCheckStarted.current) {
      authCheckStarted.current = true;
      dispatch(checkAuthStatus());
    }
  }, [dispatch]);
  return (
    <>
      <CartSyncManager />
      <Toaster position="top-center" reverseOrder={false} />
      <Routes>
        {/* The root Outlet no longer needs to provide context for the modal */}
        <Route path="/" element={<Outlet />}>
          <Route element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="products" element={<ProductsPage />} />
            <Route path="products/:id" element={<ProductDetailPage />} />
            <Route path="compare" element={<ComparePage />} />
            <Route path="cart" element={<CartPage />} />
            {/* Checkout and order pages are protected */}
            <Route
              path="/checkout"
              element={
                <ProtectedRoute>
                  <CheckoutPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/checkout/success"
              element={
                <ProtectedRoute>
                  <CheckoutSuccessPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/order-confirmation"
              element={
                <ProtectedRoute>
                  <OrderConfirmationPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/orders"
              element={
                <ProtectedRoute>
                  <OrderHistoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/wishlist"
              element={
                <ProtectedRoute>
                  <WishlistPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />

            <Route path="about" element={<AboutPage />} />
            <Route path="careers" element={<CareersPage />} />
            <Route path="support" element={<SupportPage />} />
            <Route
              path="support/ticket/:ticketId"
              element={
                <ProtectedRoute>
                  <TicketDetailPage />
                </ProtectedRoute>
              }
            />
            <Route path="support/warranty" element={<WarrantyPage />} />
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>

        {/* Staff routes */}
        <Route
          path="/staff"
          element={
            <ProtectedRoute roles={["staff", "admin"]}>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardHomePage />} />
          <Route path="support" element={<StaffSupportPage />} />
          <Route path="products" element={<StaffProductsPage />} />
          <Route path="orders" element={<StaffOrdersPage />} />
          <Route
            path="support/ticket/:ticketId"
            element={<TicketDetailPage />}
          />
        </Route>

        {/* Admin routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={["admin"]}>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardHomePage />} />
          <Route path="categories" element={<AdminCategoriesPage />} />
          <Route path="analytics" element={<AdminAnalyticsPage />} />
          <Route path="logs" element={<AdminLogsPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="promotions" element={<AdminPromotionsPage />} />
        </Route>
      </Routes>
    </>
  );
}

export default App;
