import httpStatus from "http-status";
import ApiResponse from "../../core/utils/ApiResponse.js";
import * as promotionService from "./promotion.service.js";

export const getActiveCampaigns = async (req, res, next) => {
  try {
    const campaigns = await promotionService.getPublicCampaigns();
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, campaigns));
  } catch (error) {
    next(error);
  }
};

export const validateCampaign = async (req, res, next) => {
  try {
    const result = await promotionService.validateCampaign(
      req.body.code,
      req.user.id
    );
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, result));
  } catch (error) {
    next(error);
  }
};

export const getLoyaltyStatus = async (req, res, next) => {
  try {
    const result = await promotionService.getLoyaltyStatus(req.user.id);
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, result));
  } catch (error) {
    next(error);
  }
};

export const getAllCampaigns = async (req, res, next) => {
  try {
    const campaigns = await promotionService.getAllCampaigns();
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, campaigns));
  } catch (error) {
    next(error);
  }
};

export const createCampaign = async (req, res, next) => {
  try {
    const campaign = await promotionService.createCampaign(req.body);
    res
      .status(httpStatus.CREATED)
      .json(new ApiResponse(httpStatus.CREATED, campaign, "Campaign created."));
  } catch (error) {
    next(error);
  }
};

export const updateCampaign = async (req, res, next) => {
  try {
    const campaign = await promotionService.updateCampaign(
      Number(req.params.campaignId),
      req.body
    );
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, campaign));
  } catch (error) {
    next(error);
  }
};

export const deleteCampaign = async (req, res, next) => {
  try {
    await promotionService.deleteCampaign(Number(req.params.campaignId));
    res.status(httpStatus.OK).json(new ApiResponse(httpStatus.OK, null));
  } catch (error) {
    next(error);
  }
};
