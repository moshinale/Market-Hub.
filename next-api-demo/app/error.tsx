"use client";

import Link from "next/link";

// Shown when a page fails to load, for example while the database cannot be reached.
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="emailActionPage">
      <section className="emailActionCard">
        <Link className="accountBrand" href="/shop"><span>Market</span>Hub</Link>
        <p className="accountEyebrow">SOMETHING WENT WRONG</p>
        <h1>This page did not load</h1>
        <p className="emailActionIntro">Try again in a moment, or go back to the shop.</p>
        <button className="accountPrimaryButton" type="button" onClick={() => retry()}>Try again</button>
        <p className="emailActionBack"><Link href="/shop">Back to the shop</Link></p>
      </section>
    </main>
  );
}
