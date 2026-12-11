/**
 * Realistic Nepali reference data used to override orval's generic
 * faker.string.alpha() mocks with something that actually looks like
 * HisabKitab data — shop names, products, people, places, PAN numbers.
 * Every mock handler override (see ../handlers.ts) draws from here
 * instead of inventing its own ad-hoc strings.
 */

export const NEPALI_FULL_NAMES = [
  "Ramesh Shrestha",
  "Sita Gurung",
  "Bijay Tamang",
  "Anita Thapa",
  "Suresh Maharjan",
  "Kabita Rai",
  "Prakash Shrestha",
  "Nirmala Karki",
  "Dipesh Adhikari",
  "Sabina Lama",
  "Bikash Khadka",
  "Sunita Poudel",
  "Rajendra Bhattarai",
  "Pooja Magar",
  "Santosh Basnet",
];

const FIRST_NAMES = [
  "Ramesh", "Sita", "Bijay", "Anita", "Suresh", "Kabita", "Prakash", "Nirmala",
  "Dipesh", "Sabina", "Bikash", "Sunita", "Rajendra", "Pooja", "Santosh",
  "Krishna", "Gopal", "Hari", "Bishnu", "Narayan", "Deepak", "Sandeep", "Kiran",
  "Nabin", "Sagar", "Manoj", "Anil", "Mina", "Radha", "Laxmi", "Gita", "Shanti",
  "Binita", "Sarmila", "Kalpana", "Rekha", "Puja", "Durga", "Ashok", "Ganesh",
];

const LAST_NAMES = [
  "Shrestha", "Gurung", "Tamang", "Thapa", "Maharjan", "Rai", "Karki",
  "Adhikari", "Lama", "Khadka", "Poudel", "Bhattarai", "Magar", "Basnet",
  "Acharya", "Shah", "Khatri", "Bista", "Chhetri", "Limbu",
];

/** `count` unique "First Last" names, drawn from a first × last name grid large enough to avoid collisions. */
export function generateUniqueNames(count: number): string[] {
  const names = new Set<string>();
  while (names.size < count) {
    names.add(`${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`);
  }
  return [...names];
}

export const SHOP_NAMES = [
  "Shrestha Kirana Pasal",
  "Everest General Store",
  "Himalayan Trading Center",
  "New Gurung Kirana Store",
  "Thapa Brothers Mart",
  "Lalitpur Fresh Mart",
  "Pokhara Lake Side Store",
  "Annapurna General Store",
];

export const CITIES = [
  { city: "Kathmandu", area: "New Road" },
  { city: "Kathmandu", area: "Baneshwor" },
  { city: "Kathmandu", area: "Koteshwor" },
  { city: "Lalitpur", area: "Patan Durbar Square" },
  { city: "Lalitpur", area: "Jawalakhel" },
  { city: "Pokhara", area: "Lakeside" },
  { city: "Pokhara", area: "Mahendrapul" },
  { city: "Bhaktapur", area: "Durbar Square" },
];

export function randomAddress(): string {
  const { city, area } = pick(CITIES);
  return `${area}, ${city}`;
}

/** 9-digit Nepal PAN number, formatted as the real estate commonly displays it. */
export function randomPan(): string {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

/** +977-98XXXXXXXX mobile format. */
export function randomPhone(): string {
  const prefix = pick(["98", "97"]);
  const rest = String(Math.floor(10000000 + Math.random() * 89999999));
  return `+977-${prefix}${rest}`;
}

export interface NepaliProduct {
  name: string;
  brand: string;
  unit: string;
  category: string;
  purchasePrice: number;
  sellingPrice: number;
}

export const NEPALI_PRODUCTS: NepaliProduct[] = [
  { name: "Wai Wai Noodles", brand: "Wai Wai", unit: "packet", category: "Grocery", purchasePrice: 18, sellingPrice: 25 },
  { name: "Rice (25kg)", brand: "Himali Rice", unit: "sack", category: "Grocery", purchasePrice: 2800, sellingPrice: 3200 },
  { name: "Mustard Oil (5L)", brand: "Priya", unit: "tin", category: "Grocery", purchasePrice: 820, sellingPrice: 950 },
  { name: "Dettol Soap", brand: "Dettol", unit: "piece", category: "Personal Care", purchasePrice: 42, sellingPrice: 55 },
  { name: "Dettol Antiseptic Liquid (125ml)", brand: "Dettol", unit: "bottle", category: "Personal Care", purchasePrice: 95, sellingPrice: 120 },
  { name: "Surf Excel Detergent (1kg)", brand: "Surf Excel", unit: "packet", category: "Household", purchasePrice: 180, sellingPrice: 210 },
  { name: "Coca-Cola (1.5L)", brand: "Coca-Cola", unit: "bottle", category: "Beverages", purchasePrice: 85, sellingPrice: 110 },
  { name: "Real Juice (1L)", brand: "Real", unit: "carton", category: "Beverages", purchasePrice: 140, sellingPrice: 175 },
  { name: "Wai Wai Xpress (cup)", brand: "Wai Wai", unit: "piece", category: "Grocery", purchasePrice: 30, sellingPrice: 40 },
  { name: "Lux Soap", brand: "Lux", unit: "piece", category: "Personal Care", purchasePrice: 38, sellingPrice: 50 },
  { name: "Colgate Toothpaste (100g)", brand: "Colgate", unit: "piece", category: "Personal Care", purchasePrice: 95, sellingPrice: 120 },
  { name: "Tata Salt (1kg)", brand: "Tata", unit: "packet", category: "Grocery", purchasePrice: 22, sellingPrice: 28 },
  { name: "Sunsilk Shampoo (180ml)", brand: "Sunsilk", unit: "bottle", category: "Personal Care", purchasePrice: 150, sellingPrice: 185 },
  { name: "Classmate Notebook", brand: "Classmate", unit: "piece", category: "Stationery", purchasePrice: 35, sellingPrice: 50 },
  { name: "Nescafe Classic (50g)", brand: "Nescafe", unit: "jar", category: "Beverages", purchasePrice: 280, sellingPrice: 340 },
  { name: "Harpic Toilet Cleaner (500ml)", brand: "Harpic", unit: "bottle", category: "Household", purchasePrice: 130, sellingPrice: 165 },
];

export const CATEGORY_NAMES = [
  "Grocery",
  "Beverages",
  "Household",
  "Personal Care",
  "Stationery",
];

export const SUPPLIER_NAMES = [
  "Himalayan Distributors Pvt. Ltd.",
  "Everest FMCG Suppliers",
  "Kathmandu Wholesale Traders",
  "Annapurna Distribution House",
  "Pokhara Valley Suppliers",
  "Gorkha Trading Company",
  "Bagmati Wholesale Mart",
  "Sagarmatha Enterprises",
  "Lumbini Agro Distributors",
  "Narayani Consumer Goods",
  "Koshi FMCG Pvt. Ltd.",
  "Chitwan Traders Association",
  "Dharan Wholesale Depot",
  "Birgunj Import House",
  "Butwal Distribution Network",
];

export const BUSINESS_TYPES = [
  "Kirana / General Store",
  "Electronics",
  "Pharmacy",
  "Clothing & Apparel",
  "Hardware",
];

export function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function pickMany<T>(arr: readonly T[], count: number): T[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(count, arr.length));
}

/** NPR amount, biased toward realistic shop-sized numbers rather than huge/tiny faker floats. */
export function randomNpr(min = 100, max = 50000): number {
  return Math.round((min + Math.random() * (max - min)) * 100) / 100;
}

export function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

export function daysFromNowIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}
