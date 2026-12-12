import * as shippingService from "./shipping.service.js";
import httpStatus from "http-status";
import ApiResponse from "../../core/utils/ApiResponse.js";

/**
 * Calculate a local simulated shipping quote for the user's cart.
 * @route POST /api/shipping/calculate-fee
 * @access Private
 */
export const calculateFee = async (req, res, next) => {
  const { address, zone } = req.body;
  const userId = req.user.id;

  try {
    const fee = await shippingService.getCartShippingFee(
      userId,
      address,
      zone
    );
    res
      .status(httpStatus.OK)
      .json(
        new ApiResponse(
          httpStatus.OK,
          fee,
          "Shipping fee calculated successfully."
        )
      );
  } catch (error) {
    next(error);
  }
};

export const getProvinces = async (req, res, next) => {
  try {
    const provinces = await shippingService.getProvinces();
    res
      .status(httpStatus.OK)
      .json(new ApiResponse(httpStatus.OK, provinces));
  } catch (error) {
    next(error);
  }
};

export const getProvider = async (req, res, next) => {
  try {
    res
      .status(httpStatus.OK)
      .json(
        new ApiResponse(httpStatus.OK, {
          provider: shippingService.getProvider(),
        })
      );
  } catch (error) {
    next(error);
  }
};

export const getWardsByProvince = async (req, res, next) => {
  try {
    const wards = await shippingService.getWardsByProvince(
      Number(req.params.provinceId)
    );
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, wards));
  } catch (error) {
    next(error);
  }
};
