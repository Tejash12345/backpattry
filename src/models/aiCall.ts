import mongoose from "mongoose";

// One per question to the AI, to limit how many a customer can ask in an hour. MongoDB
// removes them by itself after that.
const aiCallSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 },
});

const AiCall = mongoose.model("AiCall", aiCallSchema);
export default AiCall;
