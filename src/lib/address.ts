import { z } from "zod";
import { site } from "@/config/site";

export const STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
  "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
] as const;

const text = (min: number, max: number) => z.string().trim().min(min).max(max).regex(/^[^<>{}]*$/, "Please remove < > { } characters");

export const AddressSchema = z.object({
  name: text(2, 60),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number"),
  email: z.union([z.literal(""), z.string().trim().max(80).email("Enter a valid email or leave it empty")]).default(""),
  line1: text(5, 120),
  line2: z.union([z.literal(""), text(1, 120)]).default(""),
  city: text(2, 60),
  state: z.enum(STATES),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a 6-digit pincode"),
});

export type Address = z.infer<typeof AddressSchema>;

/** The buyer's address is kept on their own device only, under this key. */
export const ADDR_KEY = "snagzo:address:v1";

/** Karnataka pincodes start with 56 to 59. */
export function deliverable(pincode: string): boolean {
  if (!/^[1-9]\d{5}$/.test(pincode)) return false;
  if (!site.shipping.onlyKarnataka) return true;
  const two = Number(pincode.slice(0, 2));
  return two >= 56 && two <= 59;
}
