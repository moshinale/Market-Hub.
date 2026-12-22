import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found | MarketHub" };

export default function NotFound() {
  return (
    <main className="emailActionPage">
      <section className="emailActionCard">
        <Link className="accountBrand" href="/shop"><span>Market</span>Hub</Link>
        <p className="accountEyebrow">PAGE NOT FOUND</p>
        <h1>We can’t find that page</h1>
        <p className="emailActionIntro">The link may be wrong, or the page may have been removed.</p>
        <p className="emailActionBack"><Link href="/shop">Back to the shop</Link></p>
      </section>
    </main>
  );
}
