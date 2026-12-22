export type Product = {
  id: number;
  title: string;
  description: string;
  category: string;
  brand?: string | null;
  sku?: string | null;
  price: number;
  discountPercentage: number;
  rating: number;
  // Verified reviews from real customers; sample reviews are not counted.
  reviewCount?: number;
  stock: number;
  thumbnail: string;
  images?: string[];
  availabilityStatus?: string;
  warrantyInformation?: string | null;
  shippingInformation?: string | null;
  returnPolicy?: string | null;
  minimumOrderQuantity?: number;
  weight?: number | null;
  dimensions?: { width: number; height: number; depth: number } | null;
  reviews?: {
    rating: number;
    comment: string;
    date: string;
    reviewerName: string;
  }[];
  isActive: boolean;
};
