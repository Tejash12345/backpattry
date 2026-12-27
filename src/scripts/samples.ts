// Demo restaurants, so the site is not empty before real owners join.
//   npm run samples          adds the ones that are missing, never changes existing data
//   npm run samples remove   takes them out again, except those that already have orders
import "dotenv/config";
import mongoose from "mongoose";
import { connectToDatabase } from "../config/db";
import Order from "../models/order";
import Restaurant from "../models/restaurant";

type Sample = {
  name: string;
  city: string;
  // Rupees. Stored in paise, like every other price.
  delivery: number;
  minutes: number;
  cuisines: string[];
  // Free photo on Unsplash.
  photo: string;
  menu: [string, number][];
};

const SAMPLES: Sample[] = [
  {
    name: "Golconda Biryani",
    city: "Hyderabad",
    delivery: 39,
    minutes: 40,
    cuisines: ["Biryani", "Hyderabadi Biryani", "Hyderabadi", "Mughlai"],
    photo: "1589302168068-964664d93dc0",
    menu: [
      ["Chicken Dum Biryani", 289],
      ["Mutton Dum Biryani", 379],
      ["Veg Dum Biryani", 219],
      ["Paneer Biryani", 249],
      ["Egg Biryani", 229],
      ["Chicken 65", 239],
      ["Mirchi ka Salan", 79],
      ["Double ka Meetha", 99],
    ],
  },
  {
    name: "Banana Leaf Tiffins",
    city: "Hyderabad",
    delivery: 25,
    minutes: 25,
    cuisines: ["South Indian", "Dosa", "Masala Dosa", "Idli", "Vada", "Pesarattu"],
    photo: "1668236543090-82eba5ee5976",
    menu: [
      ["Masala Dosa", 89],
      ["Ghee Karam Dosa", 109],
      ["Pesarattu Upma", 99],
      ["Idli (2 pieces)", 45],
      ["Medu Vada (2 pieces)", 55],
      ["Onion Uttapam", 95],
      ["Poori with Potato Curry", 79],
      ["Filter Coffee", 35],
    ],
  },
  {
    name: "Ruchi Andhra Meals",
    city: "Hyderabad",
    delivery: 30,
    minutes: 35,
    cuisines: ["Thali", "Andhra Chicken Curry", "Gongura Mutton", "Pulihora"],
    photo: "1742281257687-092746ad6021",
    menu: [
      ["Andhra Veg Meals", 179],
      ["Andhra Chicken Meals", 259],
      ["Gongura Mutton", 349],
      ["Andhra Chicken Curry", 249],
      ["Gutti Vankaya Curry", 169],
      ["Pulihora", 99],
      ["Tomato Pappu", 119],
      ["Bobbatlu (2 pieces)", 80],
    ],
  },
  {
    name: "Punjab Rasoi",
    city: "Hyderabad",
    delivery: 45,
    minutes: 40,
    cuisines: ["Butter Chicken", "Dal Makhani", "Paneer", "Tandoori", "Lassi"],
    photo: "1772730064970-a7b2735c93b9",
    menu: [
      ["Butter Chicken", 299],
      ["Paneer Butter Masala", 249],
      ["Dal Makhani", 199],
      ["Chole Bhature", 149],
      ["Tandoori Roti", 25],
      ["Butter Naan", 45],
      ["Jeera Rice", 129],
      ["Sweet Lassi", 69],
    ],
  },
  {
    name: "Coal & Skewer",
    city: "Hyderabad",
    delivery: 49,
    minutes: 45,
    cuisines: ["Kebab", "Tandoori", "Mughlai"],
    photo: "1605908580297-f3e1c02e64ff",
    menu: [
      ["Chicken Tikka", 249],
      ["Tandoori Chicken (half)", 279],
      ["Mutton Seekh Kebab", 329],
      ["Reshmi Kebab", 269],
      ["Paneer Tikka", 219],
      ["Tandoori Mushroom", 199],
      ["Rumali Roti", 30],
      ["Mint Chutney", 20],
    ],
  },
  {
    name: "Chatpata Corner",
    city: "Hyderabad",
    delivery: 20,
    minutes: 20,
    cuisines: ["Chaat", "Pani Puri", "Samosa", "Gulab Jamun"],
    photo: "1647144013544-2617adc86729",
    menu: [
      ["Pani Puri (6 pieces)", 50],
      ["Sev Puri", 70],
      ["Dahi Puri", 80],
      ["Samosa Chaat", 75],
      ["Papdi Chaat", 75],
      ["Cut Mirchi", 60],
      ["Gulab Jamun (2 pieces)", 60],
      ["Masala Chai", 25],
    ],
  },
  {
    name: "Krishna River Kitchen",
    city: "Vijayawada",
    delivery: 35,
    minutes: 40,
    cuisines: ["Fish Curry", "Andhra Chicken Curry", "Kodi Kura", "Thali"],
    photo: "1620894580123-466ad3a0ca06",
    menu: [
      ["Chepala Pulusu (fish curry)", 289],
      ["Apollo Fish", 299],
      ["Prawns Fry", 329],
      ["Natu Kodi Kura", 319],
      ["Veg Meals", 149],
      ["Ragi Sangati", 89],
      ["Steamed Rice", 60],
      ["Buttermilk", 25],
    ],
  },
  {
    name: "Bezawada Idli House",
    city: "Vijayawada",
    delivery: 20,
    minutes: 20,
    cuisines: ["Idli", "Vada", "Sambar", "South Indian", "Pongal"],
    photo: "1589301760014-d929f3979dbc",
    menu: [
      ["Ghee Podi Idli", 69],
      ["Sambar Idli", 65],
      ["Plain Idli (3 pieces)", 45],
      ["Sambar Vada", 65],
      ["Ven Pongal", 79],
      ["Punugulu", 59],
      ["Mysore Bonda", 55],
      ["Filter Coffee", 30],
    ],
  },
  {
    name: "Marina Dosa Point",
    city: "Chennai",
    delivery: 29,
    minutes: 30,
    cuisines: ["Dosa", "Masala Dosa", "Uttapam", "Rasam", "South Indian"],
    photo: "1743517894265-c86ab035adef",
    menu: [
      ["Ghee Roast Dosa", 119],
      ["Podi Dosa", 99],
      ["Rava Dosa", 109],
      ["Tomato Uttapam", 95],
      ["Kuzhi Paniyaram", 85],
      ["Mini Tiffin", 159],
      ["Rasam Rice", 89],
      ["Degree Coffee", 40],
    ],
  },
  {
    name: "Chettinad Parotta Stall",
    city: "Chennai",
    delivery: 35,
    minutes: 35,
    cuisines: ["Kothu Parotta", "Chettinad Chicken", "Meen Kuzhambu"],
    photo: "1683533761804-5fc12be0f684",
    menu: [
      ["Chicken Kothu Parotta", 189],
      ["Egg Kothu Parotta", 149],
      ["Chettinad Chicken", 269],
      ["Pepper Chicken Fry", 249],
      ["Meen Kuzhambu", 279],
      ["Veg Salna", 89],
      ["Parotta (2 pieces)", 50],
      ["Paruppu Payasam", 79],
    ],
  },
  {
    name: "Juhu Chaat Cart",
    city: "Mumbai",
    delivery: 25,
    minutes: 25,
    cuisines: ["Vada Pav", "Chaat", "Pani Puri", "Samosa"],
    photo: "1586357507341-3fbe59f2a5d9",
    menu: [
      ["Vada Pav", 35],
      ["Pav Bhaji", 139],
      ["Pani Puri (6 pieces)", 60],
      ["Bhel Puri", 70],
      ["Ragda Pattice", 90],
      ["Misal Pav", 110],
      ["Samosa (2 pieces)", 50],
      ["Cutting Chai", 20],
    ],
  },
  {
    name: "Paratha Gully",
    city: "Mumbai",
    delivery: 30,
    minutes: 30,
    cuisines: ["Paratha", "Paneer", "Lassi"],
    photo: "1708783741187-ff1d081d87da",
    menu: [
      ["Aloo Paratha", 89],
      ["Paneer Paratha", 119],
      ["Gobi Paratha", 99],
      ["Mixed Veg Paratha", 109],
      ["Methi Thepla (3 pieces)", 79],
      ["Paneer Bhurji", 179],
      ["Curd", 35],
      ["Mango Lassi", 89],
    ],
  },
];

// Fixed ids: a second run finds the same restaurants, and "remove" can touch nothing else.
const sampleId = (index: number) =>
  new mongoose.Types.ObjectId(`5a3b1e5a3b1e5a3b1e00${String(index + 1).padStart(4, "0")}`);

const toRestaurant = (sample: Sample, index: number) => ({
  _id: sampleId(index),
  // The name is on every page and order, so nobody takes it for a real restaurant.
  restaurantName: `${sample.name} (Demo)`,
  city: sample.city,
  country: "India",
  deliveryPrice: sample.delivery * 100,
  estimatedDeliveryTime: sample.minutes,
  cuisines: sample.cuisines,
  menuItems: sample.menu.map(([name, price]) => ({ name, price: price * 100 })),
  imageUrl: `https://images.unsplash.com/photo-${sample.photo}?w=1200&q=70&auto=format&fit=crop`,
  lastUpdated: new Date(),
});

const add = async () => {
  const existing = await Restaurant.find({ _id: { $in: SAMPLES.map((_, i) => sampleId(i)) } })
    .select("_id")
    .lean();
  const ids = new Set(existing.map(({ _id }) => String(_id)));
  const missing = SAMPLES.map(toRestaurant).filter(({ _id }) => !ids.has(String(_id)));
  await Restaurant.create(missing);
  console.log(`Added ${missing.length}, already there ${ids.size}`);
};

const remove = async () => {
  const ids = SAMPLES.map((_, i) => sampleId(i));
  const ordered = await Order.distinct("restaurant", { restaurant: { $in: ids } });
  const { deletedCount } = await Restaurant.deleteMany({
    _id: { $in: ids, $nin: ordered },
  });
  console.log(`Removed ${deletedCount}, kept ${ordered.length} with orders`);
};

const run = async () => {
  const command = process.argv[2] ?? "add";
  if (command !== "add" && command !== "remove") {
    throw new Error(`Unknown command "${command}". Use "add" or "remove".`);
  }
  await connectToDatabase();
  await (command === "add" ? add() : remove());
};

run()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
