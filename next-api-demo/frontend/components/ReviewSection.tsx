"use client";

import { revalidateLogic } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useAppForm, useFormProps } from "@/frontend/components/form";
import { apiRequest } from "@/frontend/data/api-client";
import { productQuery, reviewsQuery } from "@/frontend/data/queries";
import { getFieldErrors } from "@/frontend/utils/form-errors";
import { formatDate } from "@/shared/date-format";
import { reviewSchema } from "@/shared/review-input";
import type { ProductReviews } from "@/shared/types/api";
import type { Product } from "@/shared/types/product";
import type { StoreUser } from "@/shared/types/store";

type ReviewValues = { rating: number; comment: string };
type ReviewSectionProps = { product: Product; user: StoreUser };
const noReviews: ProductReviews = { reviews: [], canReview: false, ownReview: null };

const ratingNames = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

function Stars({ rating }: { rating: number }) {
  const filled = Math.max(0, Math.min(5, Math.round(rating)));
  return <div className="reviewStars" role="img" aria-label={`${filled} out of 5 stars`}>{"★".repeat(filled)}{"☆".repeat(5 - filled)}</div>;
}

function ReviewForm({ ownReview, busy, onSave, onDelete }: { ownReview: ProductReviews["ownReview"]; busy: boolean; onSave: (review: ReviewValues) => void; onDelete: (id: number) => void }) {
  const form = useAppForm({
    defaultValues: { rating: ownReview?.rating ?? 0, comment: ownReview?.comment ?? "" },
    // Check on submit first, then again on every change, so nobody sees errors while still typing.
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ({ value }) => getFieldErrors(reviewSchema, value) },
    onSubmit: ({ value }) => onSave(value),
  });
  const formProps = useFormProps(form);

  return (
    <form className="reviewForm" {...formProps}>
      <h3>{ownReview ? "Edit your review" : "Write a review"}</h3>
      <form.AppField name="rating">{(field) => (
        <fieldset className="ratingChoice">
          <legend>Your rating{field.state.value > 0 && `: ${ratingNames[field.state.value]}`}</legend>
          {[1, 2, 3, 4, 5].map((value) => (
            <label key={value} className={value <= field.state.value ? "filled" : undefined}>
              <input type="radio" name="rating" value={value} checked={field.state.value === value} onChange={() => field.handleChange(value)} />
              <span aria-hidden="true">★</span><span className="srOnly">{value} {value === 1 ? "star" : "stars"}, {ratingNames[value]}</span>
            </label>
          ))}
          <field.FieldError />
        </fieldset>
      )}</form.AppField>
      <form.AppField name="comment">{(field) => <field.TextAreaField className="reviewComment" label="Your review" maxLength={1000} rows={3} />}</form.AppField>
      <div className="reviewFormActions">
        <button type="submit" disabled={busy}>{busy ? "Saving…" : ownReview ? "Update review" : "Post review"}</button>
        {ownReview && <button className="reviewDelete" type="button" disabled={busy} onClick={() => onDelete(ownReview.id)}>Delete my review</button>}
      </div>
    </form>
  );
}

export default function ReviewSection({ product, user }: ReviewSectionProps) {
  const queryClient = useQueryClient();
  // The reviews come from the API. A signed-in customer also gets their own review and whether they may write one.
  const reviewList = reviewsQuery(product.id, user?.role === "customer" ? user.id : null);
  const { data: { reviews, canReview, ownReview } = noReviews, isFetching } = useQuery(reviewList);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const sampleReviews = product.reviews ?? [];
  const verifiedCount = product.reviewCount ?? 0;

  // A change also moves the product's average rating, so load the reviews and the product again.
  const { mutate: send, isPending: busy } = useMutation({
    mutationFn: ({ url, method, body }: { url: string; method: "POST" | "DELETE"; body?: object; done: string }) => apiRequest(url, { method, body }),
    onMutate: () => setMessage(null),
    onError: (error) => setMessage({ text: error.message, isError: true }),
    onSuccess: async (_result, { done }) => {
      setMessage({ text: done, isError: false });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: reviewList.queryKey }),
        queryClient.invalidateQueries({ queryKey: productQuery(product.id).queryKey }),
      ]);
    },
  });

  function saveReview(body: ReviewValues) {
    send({ url: `/api/products/${product.id}/reviews`, method: "POST", body, done: ownReview ? "Your review was updated." : "Thank you. Your review is now visible." });
  }

  function deleteReview(id: number) {
    if (window.confirm("Delete this review?")) send({ url: `/api/reviews/${id}`, method: "DELETE", done: "The review was deleted." });
  }

  return (
    <section className="productReviews" id="product-reviews" aria-labelledby="reviews-heading" aria-busy={isFetching}>
      <div className="detailSectionHeading"><p className="marketEyebrow">SHOPPER VOICES</p><h2 id="reviews-heading">Customer reviews</h2></div>
      <div className="reviewSummary">{product.rating > 0 && <strong>★ {product.rating.toFixed(1)}</strong>}<span>{product.rating === 0 ? "No reviews yet." : verifiedCount > 0 ? `out of 5 from ${verifiedCount} verified ${verifiedCount === 1 ? "buyer" : "buyers"}` : "sample rating. No verified reviews yet."}</span></div>
      {message && <p className={message.isError ? "checkoutError" : "cartNotice"} role={message.isError ? "alert" : "status"}>{message.text}</p>}

      {canReview ? (
        // A new key starts a clean form after a review is posted or deleted.
        <ReviewForm key={ownReview?.id ?? "new"} ownReview={ownReview} busy={busy} onSave={saveReview} onDelete={deleteReview} />
      ) : user?.role === "customer" && <p className="mutedText">You can review this product after it has been delivered to you.</p>}

      {reviews.length > 0 ? (
        <div className="reviewGrid">
          {reviews.map((review) => (
            <article className="reviewCard" key={review.id}>
              <Stars rating={review.rating} />
              <p>{review.comment}</p>
              <small>{review.reviewerName} · {formatDate(review.date)} · <b className="verifiedBuyer">Verified buyer</b></small>
              {user?.role === "admin" && <button className="reviewDelete" type="button" disabled={busy} onClick={() => deleteReview(review.id)}>Remove review</button>}
            </article>
          ))}
        </div>
      ) : sampleReviews.length > 0 && (
        <div className="reviewGrid">
          {sampleReviews.slice(0, 3).map((review, index) => (
            <article className="reviewCard" key={`${review.reviewerName}-${index}`}>
              <Stars rating={review.rating} />
              <p>{review.comment}</p>
              <small>{review.reviewerName} · {formatDate(review.date)} · Sample review</small>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
