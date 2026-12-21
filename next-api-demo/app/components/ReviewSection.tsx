"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { FormEvent } from "react";
import { formatDate } from "@/lib/date-format";
import type { PublicReview } from "@/lib/reviews";
import type { Product } from "@/types/product";
import type { StoreUser } from "@/types/store";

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
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const sampleReviews = product.reviews ?? [];
  const verifiedCount = product.reviewCount ?? 0;

  async function send(url: string, options: RequestInit, success: string) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(url, options);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setMessage({ text: success, isError: false });
      startRefresh(() => router.refresh());
      return true;
    } catch (error) {
      setMessage({ text: (error instanceof Error && error.message) || "That did not work. Please try again.", isError: true });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submitReview(event: FormEvent) {
    event.preventDefault();
    if (rating === 0) {
      setMessage({ text: "Choose a rating from 1 to 5 stars.", isError: true });
      return;
    }
    await send(`/api/products/${product.id}/reviews`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rating, comment }),
    }, ownReview ? "Your review was updated." : "Thank you. Your review is now visible.");
  }

  async function deleteReview(id: number) {
    if (!window.confirm("Delete this review?")) return;
    const deleted = await send(`/api/reviews/${id}`, { method: "DELETE" }, "The review was deleted.");
    if (deleted && id === ownReview?.id) {
      setRating(0);
      setComment("");
    }
  }

  return (
    <section className="productReviews" id="product-reviews" aria-labelledby="reviews-heading" aria-busy={isRefreshing}>
      <div className="detailSectionHeading"><p className="marketEyebrow">SHOPPER VOICES</p><h2 id="reviews-heading">Customer reviews</h2></div>
      <div className="reviewSummary"><strong>★ {product.rating.toFixed(1)}</strong><span>{verifiedCount > 0 ? `out of 5 from ${verifiedCount} verified ${verifiedCount === 1 ? "buyer" : "buyers"}` : "sample rating. No verified reviews yet."}</span></div>
      {message && <p className={message.isError ? "checkoutError" : "cartNotice"} role={message.isError ? "alert" : "status"}>{message.text}</p>}

      {canReview ? (
        <form className="reviewForm" onSubmit={(event) => void submitReview(event)}>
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
            {ownReview && <button className="reviewDelete" type="button" disabled={busy} onClick={() => void deleteReview(ownReview.id)}>Delete my review</button>}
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
              {user?.role === "admin" && <button className="reviewDelete" type="button" disabled={busy} onClick={() => void deleteReview(review.id)}>Remove review</button>}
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
