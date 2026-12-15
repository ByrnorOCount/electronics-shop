import api from "../../api/axios";

/**
 * Registers a new user.
 * @param {object} userData - The user's registration data (first_name, last_name, email, password).
 */
const register = async (userData) => {
  const response = await api.post("/auth/register", userData);
  return response.data;
};

/**
 * Logs in a user.
 * @param {object} userData - The user's login credentials (email, password).
 * @returns {Promise<object>} The user and token data.
 */
const login = async (userData) => {
  const response = await api.post("/auth/login", userData);
  return response.data; // Return the whole response data for the slice to handle
};

/**
 * Logs out the user by calling the backend endpoint.
 */
const logout = async () => {
  const response = await api.post("/auth/logout");
  return response.data;
};

/**
 * Fetches the current user's profile from the backend.
 * This relies on the httpOnly cookie being sent automatically by the browser.
 * @returns {Promise<object>} The user object.
 */
const getMe = async () => {
  const response = await api.get("/users/me"); // This now uses the unified endpoint
  return response.data.data;
};

const getSocialAccounts = async () => {
  const response = await api.get("/auth/social-accounts");
  return response.data.data;
};

const unlinkSocialAccount = async (provider) => {
  const response = await api.delete(`/auth/social-accounts/${provider}`);
  return response.data.data;
};

const getTwoFactorStatus = async () => {
  const response = await api.get("/auth/2fa/status");
  return response.data.data;
};

const setupTwoFactor = async () => {
  const response = await api.post("/auth/2fa/setup");
  return response.data.data;
};

const enableTwoFactor = async (code) => {
  const response = await api.post("/auth/2fa/enable", { code });
  return response.data.data;
};

const disableTwoFactor = async (payload) => {
  const response = await api.post("/auth/2fa/disable", payload);
  return response.data.data;
};

const verifyTwoFactor = async (payload) => {
  const response = await api.post("/auth/2fa/verify", payload);
  return response.data.data;
};

const authService = {
  register,
  login,
  logout,
  getMe,
  getSocialAccounts,
  unlinkSocialAccount,
  getTwoFactorStatus,
  setupTwoFactor,
  enableTwoFactor,
  disableTwoFactor,
  verifyTwoFactor,
};

export default authService;
