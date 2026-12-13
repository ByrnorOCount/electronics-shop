import api from "../../api/axios";

/**
 * Updates the logged-in user's profile information.
 * @param {object} userData - An object containing the fields to update (e.g., { first_name, last_name, email }).
 * @returns {Promise<object>} A promise that resolves to the updated user object.
 */
const updateUserProfile = async (userData) => {
  const response = await api.put("/users/me", userData);
  return response.data.data;
};

/**
 * Changes the logged-in user's password.
 * @param {object} passwordData - An object containing { currentPassword, newPassword }.
 * @returns {Promise<object>} A promise that resolves to the success message.
 */
const changePassword = async (passwordData) => {
  const response = await api.put("/users/me/password", passwordData);
  return response.data.data;
};

const getSavedCheckoutInformation = async () => {
  const response = await api.get("/users/me/saved-checkout");
  return response.data.data.addresses || [];
};

const saveSavedCheckoutInformation = async (addresses) => {
  const response = await api.put("/users/me/saved-checkout", { addresses });
  return response.data.data.addresses || [];
};

const userService = {
  updateUserProfile,
  changePassword,
  getSavedCheckoutInformation,
  saveSavedCheckoutInformation,
};

export default userService;
