import api from "../../api/axios";

const getActiveCampaigns = async () => {
  const response = await api.get("/promotions/active");
  return response.data.data;
};

const validateCampaign = async (code) => {
  const response = await api.post("/promotions/validate", { code });
  return response.data.data;
};

const getLoyaltyStatus = async () => {
  const response = await api.get("/promotions/loyalty");
  return response.data.data;
};

const getAllCampaigns = async () => {
  const response = await api.get("/promotions/campaigns");
  return response.data.data;
};

const createCampaign = async (campaign) => {
  const response = await api.post("/promotions/campaigns", campaign);
  return response.data.data;
};

const updateCampaign = async (campaignId, campaign) => {
  const response = await api.put(`/promotions/campaigns/${campaignId}`, campaign);
  return response.data.data;
};

const deleteCampaign = async (campaignId) => {
  await api.delete(`/promotions/campaigns/${campaignId}`);
};

export default {
  getActiveCampaigns,
  validateCampaign,
  getLoyaltyStatus,
  getAllCampaigns,
  createCampaign,
  updateCampaign,
  deleteCampaign,
};
