import { INTERACTIONS_URL } from "../constants";
import { apiSlice } from "./apiSlice";

export const interactionsApiSlice = apiSlice.injectEndpoints({
    endpoints: (builder) => ({
        logInteraction: builder.mutation({
            query: ({ productId, eventType, sessionId }) => ({
                url: `/${INTERACTIONS_URL}`,
                method: 'POST',
                body: { productId, eventType, sessionId },
            }),
        }),
    })
});

export const { useLogInteractionMutation } = interactionsApiSlice;