import { Request, Response } from "express";
import mongoose from "mongoose";
import Restaurant from "../models/restaurant";
import User from "../models/user";

const getCurrentUser = async (req: Request, res: Response) => {
  try {
    const currentUser = await User.findOne({ _id: req.userId });
    if (!currentUser) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json(currentUser);
  } catch (error) {
    console.log(error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

const createCurrentUser = async (req: Request, res: Response) => {
  try {
    // Take the id from the verified token, never from the request body, so a
    // caller cannot create a record for somebody else's login.
    const auth0Id = req.auth?.payload.sub;
    const { email } = req.body;

    if (!auth0Id || typeof email !== "string" || !email) {
      return res.status(400).json({ message: "Email is required" });
    }

    const existingUser = await User.findOne({ auth0Id });

    if (existingUser) {
      return res.status(200).json(existingUser);
    }

    const newUser = new User({ auth0Id, email });
    await newUser.save();

    res.status(201).json(newUser.toObject());
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error creating user" });
  }
};

const updateCurrentUser = async (req: Request, res: Response) => {
  try {
    const { name, addressLine1, country, city } = req.body;
    const user = await User.findById(req.userId);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.name = name;
    user.addressLine1 = addressLine1;
    user.city = city;
    user.country = country;

    await user.save();

    res.send(user);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error updating user" });
  }
};

const getMyFavourites = async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.userId);
    const restaurants = await Restaurant.find({
      _id: { $in: user?.favourites ?? [] },
    })
      .sort({ restaurantName: 1 })
      .lean();

    res.json(restaurants);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error fetching favourites" });
  }
};

const addFavourite = async (req: Request, res: Response) => {
  try {
    const { restaurantId } = req.params;
    const exists =
      mongoose.isValidObjectId(restaurantId) &&
      (await Restaurant.exists({ _id: restaurantId }));

    if (!exists) {
      return res.status(404).json({ message: "Restaurant not found" });
    }

    await User.updateOne(
      { _id: req.userId },
      { $addToSet: { favourites: restaurantId } }
    );
    res.sendStatus(204);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error saving favourite" });
  }
};

const removeFavourite = async (req: Request, res: Response) => {
  try {
    const { restaurantId } = req.params;

    if (!mongoose.isValidObjectId(restaurantId)) {
      return res.status(404).json({ message: "Restaurant not found" });
    }

    await User.updateOne(
      { _id: req.userId },
      { $pull: { favourites: restaurantId } }
    );
    res.sendStatus(204);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error removing favourite" });
  }
};

export default {
  getCurrentUser,
  createCurrentUser,
  updateCurrentUser,
  getMyFavourites,
  addFavourite,
  removeFavourite,
};
