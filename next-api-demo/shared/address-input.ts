import { z } from "zod";

// Shared by the routes that add and edit a saved address.
export const addressFields = {
  label: z.string("Enter an address label.").trim().min(1, "Enter an address label.").max(40, "Use at most 40 characters for the label."),
  recipientName: z.string("Enter the recipient's name.").trim().min(2, "Enter the recipient's name.").max(100, "Use at most 100 characters for the name."),
  streetAddress: z.string("Enter a street address.").trim().min(5, "Enter a street address with at least 5 characters.").max(240, "Use at most 240 characters for the address."),
  city: z.string("Enter a city.").trim().min(2, "Enter a city.").max(100, "Use at most 100 characters for the city."),
  phone: z.string("Enter a phone number.").trim().max(40, "Use at most 40 characters for the phone number."),
};
export const addressSchema = z.object(addressFields);
