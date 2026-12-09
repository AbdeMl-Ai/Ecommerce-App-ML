import mongoose from "mongoose";

const interactionSchema = mongoose.Schema(
    {
    user: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: "User",
    },
    product: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: "Product",
    },
    eventType: {
        type: String,
        required: true,
        enum: ["view", "add_to_cart", "purchase"]
    },
    sessionId: {
        type: String,
    },
},
    {
        timestamps: true,
    }
);

interactionSchema.index({"user": 1, createdAt: -1});
interactionSchema.index({"product": 1, createdAt: -1});
interactionSchema.index({"eventType": 1});

const Interaction = mongoose.model("Interaction", interactionSchema)
export default Interaction
