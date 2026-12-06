import type { Claim, DemoUser, Listing, ThankStory } from "@/lib/types";

// Server-side in-memory store — used only as fallback when Supabase is not configured.
// All API routes now use Supabase directly. This file keeps local dev working.
const now = () => new Date().toISOString();

const seedListings: Listing[] = [
  {
    id: "seed_sofa", donorId: "seed_donor", donorName: "Adaeze O.",
    title: "2-Seater Fabric Sofa — Barely Used",
    description: "Moving out, sofa in great shape. No stains, from a pet-free home.",
    category: "Furniture", condition: "Good", location: "Lekki Phase 1, Lagos",
    originStory: "Bought this when my daughter was born.",
    photos: [], estimatedValue: 45000, valueCurrency: "NGN",
    needsReview: false, selectionMethod: "fcfs", status: "available", deliveryCode: "482913", createdAt: now(),
  },
  {
    id: "seed_books", donorId: "seed_donor2", donorName: "Tunde B.",
    title: "Box of 30+ Novels & Textbooks",
    description: "Mixed novels and JAMB/WAEC prep texts. Great for a student.",
    category: "Books", condition: "Good", location: "Yaba, Lagos",
    originStory: "These books got me through university.",
    photos: [], estimatedValue: 8000, valueCurrency: "NGN",
    needsReview: false, selectionMethod: "manual", status: "available", deliveryCode: "771204", createdAt: now(),
  },
  {
    id: "seed_baby", donorId: "seed_donor3", donorName: "Mrs. Eze",
    title: "Baby Cot + Stroller Combo",
    description: "Neatly used baby cot and stroller. Cleaned and disinfected.",
    category: "Kids & Baby", condition: "Good", location: "Ikeja, Lagos",
    originStory: "My twins outgrew these.",
    photos: [], estimatedValue: 35000, valueCurrency: "NGN",
    needsReview: false, selectionMethod: "manual", status: "available", deliveryCode: "309155", createdAt: now(),
  },
  {
    id: "seed_fridge", donorId: "seed_donor4", donorName: "Emeka N.",
    title: "LG 200L Single-Door Fridge",
    description: "Works perfectly. Relocating abroad.",
    category: "Electronics", condition: "Good", location: "Surulere, Lagos",
    originStory: "Served my family well for 3 years.",
    photos: [], estimatedValue: 80000, valueCurrency: "NGN",
    needsReview: false, selectionMethod: "fcfs", status: "available", deliveryCode: "192837", createdAt: now(),
  },
  {
    id: "seed_clothes", donorId: "seed_donor5", donorName: "Fatima A.",
    title: "Bag of Women's Clothes — Size M",
    description: "15 pieces including tops, skirts and a blazer.",
    category: "Clothes", condition: "Good", location: "Garki, Abuja",
    originStory: "Wardrobe declutter.",
    photos: [], estimatedValue: 12000, valueCurrency: "NGN",
    needsReview: false, selectionMethod: "fcfs", status: "available", deliveryCode: "556677", createdAt: now(),
  },
  {
    id: "seed_pots", donorId: "seed_donor6", donorName: "Amaka I.",
    title: "Full Kitchen Pot Set — 6 Pieces",
    description: "Non-stick pots and pans. Well maintained.",
    category: "Kitchen", condition: "Fair", location: "Ibadan",
    originStory: "Got a new set as a gift.",
    photos: [], estimatedValue: 15000, valueCurrency: "NGN",
    needsReview: false, selectionMethod: "fcfs", status: "available", deliveryCode: "445566", createdAt: now(),
  },
  {
    id: "seed_bag", donorId: "seed_donor7", donorName: "Ngozi K.",
    title: "Leather Handbag + 2 Heels",
    description: "Black leather handbag and two pairs of heels, size 39.",
    category: "Shoes & Bags", condition: "Like New", location: "Port Harcourt",
    originStory: "Style change.",
    photos: [], estimatedValue: 20000, valueCurrency: "NGN",
    needsReview: false, selectionMethod: "fcfs", status: "available", deliveryCode: "889900", createdAt: now(),
  },
  {
    id: "seed_bike", donorId: "seed_donor8", donorName: "Biodun L.",
    title: "Children's Bicycle — Age 6–10",
    description: "Red and black 20-inch bike. Helmet included.",
    category: "Other", condition: "Good", location: "Lekki Phase 2, Lagos",
    originStory: "My boy learned to ride on this.",
    photos: [], estimatedValue: 18000, valueCurrency: "NGN",
    needsReview: false, selectionMethod: "fcfs", status: "available", deliveryCode: "667788", createdAt: now(),
  },
];

type DB = {
  users: DemoUser[];
  listings: Listing[];
  claims: Claim[];
  stories: ThankStory[];
  sessions: Record<string, string>;
};

const g = globalThis as unknown as { __reloved_db?: DB };

export function db(): DB {
  if (!g.__reloved_db) {
    g.__reloved_db = {
      users: [],
      listings: [...seedListings],
      claims: [],
      stories: [
        {
          id: "story_1",
          listingId: "seed_sofa",
          listingTitle: "Study Desk for Final Year",
          donorName: "Chiamaka",
          recipientName: "Ibrahim",
          note: "This desk is where I will finish my final year project. Thank you!",
          photo: "",
          createdAt: now(),
        },
      ],
      sessions: {},
    };
  }
  return g.__reloved_db;
}

export function publicUser(u: DemoUser) {
  const { password: _, ...rest } = u;
  void _;
  return rest;
}
