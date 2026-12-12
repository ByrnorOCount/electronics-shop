import api from "../../api/axios";

const getProvinces = async () => {
  const response = await api.get("/shipping/provinces");
  return response.data.data;
};

const getProvider = async () => {
  const response = await api.get("/shipping/provider");
  return response.data.data.provider;
};

const getWardsByProvince = async (provinceId) => {
  const response = await api.get(`/shipping/provinces/${provinceId}/wards`);
  return response.data.data;
};

const getShippingQuote = async (address, zone) => {
  const response = await api.post("/shipping/calculate-fee", {
    address,
    zone,
  });
  return response.data.data;
};

const shippingService = {
  getProvinces,
  getProvider,
  getWardsByProvince,
  getShippingQuote,
};

export default shippingService;
