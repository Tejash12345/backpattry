import { Request, Response } from "express";
import mongoose from "mongoose";
import Restaurant from "../models/restaurant";

const SORT_FIELDS = ["deliveryPrice", "estimatedDeliveryTime", "lastUpdated"];

const queryString = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

// Search text is matched literally, so "(" or "+" cannot break the query.
const containsText = (text: string) =>
  new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

const getRestaurant = async (req: Request, res: Response) => {
  try {
    const restaurantId = req.params.restaurantId;

    if (!mongoose.isValidObjectId(restaurantId)) {
      return res.status(404).json({ message: "restaurant not found" });
    }

    const restaurant = await Restaurant.findById(restaurantId);
    if (!restaurant) {
      return res.status(404).json({ message: "restaurant not found" });
    }

    res.json(restaurant);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "something went wrong" });
  }
};

const searchRestaurant = async (req: Request, res: Response) => {
  try {
    const city = req.params.city;

    const searchQuery = queryString(req.query.searchQuery);
    const selectedCuisines = queryString(req.query.selectedCuisines);
    const sortOption = queryString(req.query.sortOption);
    const page = Math.max(1, parseInt(queryString(req.query.page)) || 1);

    let query: any = {};

    query["city"] = containsText(city);
    const cityCheck = await Restaurant.countDocuments(query);
    if (cityCheck === 0) {
      return res.status(404).json({
        data: [],
        pagination: {
          total: 0,
          page: 1,
          pages: 1,
        },
      });
    }

    if (selectedCuisines) {
      const cuisinesArray = selectedCuisines
        .split(",")
        .map((cuisine) => containsText(cuisine));

      query["cuisines"] = { $all: cuisinesArray };
    }

    if (searchQuery) {
      const searchRegex = containsText(searchQuery);
      query["$or"] = [
        { restaurantName: searchRegex },
        { cuisines: { $in: [searchRegex] } },
      ];
    }

    const pageSize = 10;
    const skip = (page - 1) * pageSize;

    // _id breaks ties so a restaurant cannot repeat or vanish between pages.
    const sort: Record<string, 1> = SORT_FIELDS.includes(sortOption)
      ? { [sortOption]: 1, _id: 1 }
      : { _id: 1 };

    const restaurants = await Restaurant.find(query)
      .sort(sort)
      .skip(skip)
      .limit(pageSize)
      .lean();

    const total = await Restaurant.countDocuments(query);

    const response = {
      data: restaurants,
      pagination: {
        total,
        page,
        pages: Math.ceil(total / pageSize),
      },
    };

    res.json(response);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

export default {
  getRestaurant,
  searchRestaurant,
};
