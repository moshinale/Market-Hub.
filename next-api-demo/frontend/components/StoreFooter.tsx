import Link from "next/link";
import type { StoreUser } from "@/shared/types/store";

export default function StoreFooter({ user }: { user: StoreUser }) {
  return (
    <footer className="marketFooter">
      <Link className="marketBrand" href="/shop"><span>Market</span>Hub</Link>
      <p>Everyday finds, all in one place.</p>
      {user?.role === "customer" && <Link className="marketTextButton" href="/wishlist">My wishlist</Link>}
      {!user && <Link className="marketTextButton" href="/signup">Create an account</Link>}
    </footer>
  );
}
