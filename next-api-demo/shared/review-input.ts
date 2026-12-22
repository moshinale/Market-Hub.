import { z } from "zod";

// Shared by the review form and the API.
const ratingMessage = "Choose a rating from 1 to 5 stars.";
export const reviewSchema = z.object({
  rating: z.number(ratingMessage).int(ratingMessage).min(1, ratingMessage).max(5, ratingMessage),
  comment: z.string().trim().min(5, "Write at least 5 characters.").max(1000, "Keep the review under 1,000 characters."),
});
