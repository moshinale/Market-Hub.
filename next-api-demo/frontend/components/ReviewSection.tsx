"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { FormEvent } from "react";
import { apiRequest } from "@/frontend/data/api-client";
import { formatDate } from "@/shared/date-format";
import type { PublicReview } from "@/backend/services/reviews";
import type { Product } from "@/shared/types/product";
import type { StoreUser } from "@/shared/types/store";

type ReviewSectionProps = {
  product: Product;
  user: StoreUser;
  reviews: PublicReview[];
  canReview: boolean;
  ownReview: { id: number; rating: number; comment: string } | null;
};

const ratingNames = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

function Stars({ rating }: { rating: number }) {
  const filled = Math.max(0, Math.min(5, Math.round(rating)));
  return <div className="reviewStars" role="img" aria-label={`${filled} out of 5 stars`}>{"★".repeat(filled)}{"☆".repeat(5 - filled)}</div>;
}

export default function ReviewSection({ product, user, reviews, canReview, ownReview }: ReviewSectionProps) {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const [rating, setRating] = useState(ownReview?.rating ?? 0);
  const [comment, setComment] = useState(ownReview?.comment ?? "");
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const sampleReviews = product.reviews ?? [];
  const verifiedCount = product.reviewCount ?? 0;

  // Reviews are drawn by the server, so ask it for the page again after each change.
  const { mutate: send, isPending: busy } = useMutation({
    mutationFn: ({ url, method, body }: { url: string; method: "POST" | "DELETE"; body?: object; done: string }) => apiRequest(url, { method, body }),
    onMutate: () => setMessage(null),
    onError: (error) => setMessage({ text: error.message, isError: true }),
    onSuccess: (_result, { done }) => {
      setMessage({ text: done, isError: false });
      startRefresh(() => router.refresh());
    },
  });

  function submitReview(event: FormEvent) {
    event.preventDefault();
    if (rating === 0) {
      setMessage({ text: "Choose a rating from 1 to 5 stars.", isError: true });
      return;
    }
    send({ url: `/api/products/${product.id}/reviews`, method: "POST", body: { rating, comment }, done: ownReview ? "Your review was updated." : "Thank you. Your review is now visible." });
  }

  function deleteReview(id: number) {
    if (!window.confirm("Delete this review?")) return;
    send({ url: `/api/reviews/${id}`, method: "DELETE", done: "The review was deleted." }, {
      onSuccess: () => {
        if (id !== ownReview?.id) return;
        setRating(0);
        setComment("");
      },
    });
  }

  return (
    <section className="productReviews" id="product-reviews" aria-labelledby="reviews-heading" aria-busy={isRefreshing}>
      <div className="detailSectionHeading"><p className="marketEyebrow">SHOPPER VOICES</p><h2 id="reviews-heading">Customer reviews</h2></div>
      <div className="reviewSummary">{product.rating > 0 && <strong>★ {product.rating.toFixed(1)}</strong>}<span>{product.rating === 0 ? "No reviews yet." : verifiedCount > 0 ? `out of 5 from ${verifiedCount} verified ${verifiedCount === 1 ? "buyer" : "buyers"}` : "sample rating. No verified reviews yet."}</span></div>
      {message && <p className={message.isError ? "checkoutError" : "cartNotice"} role={message.isError ? "alert" : "status"}>{message.text}</p>}

      {canReview ? (
        <form className="reviewForm" onSubmit={submitReview}>
          <h3>{ownReview ? "Edit your review" : "Write a review"}</h3>
          <fieldset className="ratingChoice">
            <legend>Your rating{rating > 0 && `: ${ratingNames[rating]}`}</legend>
            {[1, 2, 3, 4, 5].map((value) => (
              <label key={value} className={value <= rating ? "filled" : undefined}>
                <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} />
                <span aria-hidden="true">★</span><span className="srOnly">{value} {value === 1 ? "star" : "stars"}, {ratingNames[value]}</span>
              </label>
            ))}
          </fieldset>
          <label className="reviewComment">Your review
            <textarea value={comment} onChange={(event) => setComment(event.target.value)} minLength={5} maxLength={1000} rows={3} required />
          </label>
          <div className="reviewFormActions">
            <button type="submit" disabled={busy}>{busy ? "Saving…" : ownReview ? "Update review" : "Post review"}</button>
            {ownReview && <button className="reviewDelete" type="button" disabled={busy} onClick={() => deleteReview(ownReview.id)}>Delete my review</button>}
          </div>
        </form>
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
