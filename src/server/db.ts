import type { Claim, DemoUser, Listing, ThankStory } from "@/lib/types";

// Server-side in-memory store for the REST API (demo mode).
// NOTE: resets on server restart. For persistence, set Supabase env vars
// and swap these helpers for Supabase queries (schema in supabase/schema.sql).
const now = () => new Date().toISOString();

const seedListings: Listing[] = [
  {
    id: "seed_sofa",
    donorId: "seed_donor",
    donorName: "Adaeze O.",
    title: "2-Seater Fabric Sofa — Barely Used",
    description: "Moving out, sofa in great shape. No stains, from a pet-free home.",
    category: "Furniture",
    location: "Lekki Phase 1, Lagos",
    originStory: "Bought this when my daughter was born. Hope it brings another family joy.",
    photos: [],
    selectionMethod: "fcfs",
    status: "available",
    deliveryCode: "482913",
    createdAt: now(),
  },
  {
    id: "seed_books",
    donorId: "seed_donor2",
    donorName: "Tunde B.",
    title: "Box of 30+ Novels & Textbooks",
    description: "Mixed novels and JAMB/WAEC prep texts. Great for a student.",
    category: "Books",
    location: "Yaba, Lagos",
    originStory: "These books got me through university. Time for them to help someone else.",
    photos: [],
    selectionMethod: "manual",
    status: "available",
    deliveryCode: "771204",
    createdAt: now(),
  },
  {
    id: "seed_baby",
    donorId: "seed_donor3",
    donorName: "Mrs. Eze",
    title: "Baby Cot + Stroller Combo",
    description: "Neatly used baby cot and stroller. Cleaned and disinfected.",
    category: "Kids & Baby",
    location: "Ikeja, Lagos",
    originStory: "My twins outgrew these. Reloving them to another mum.",
    photos: [],
    selectionMethod: "manual",
    status: "available",
    deliveryCode: "309155",
    createdAt: now(),
  },
  {
    id: "seed_fridge",
    donorId: "seed_donor4",
    donorName: "Emeka N.",
    title: "LG 200L Single-Door Fridge",
    description: "Works perfectly. Relocating abroad so I can't take it. Needs a good home.",
    category: "Electronics",
    location: "Surulere, Lagos",
    originStory: "Served my family well for 3 years. Hoping it feeds another household.",
    photos: [],
    selectionMethod: "fcfs",
    status: "available",
    deliveryCode: "192837",
    createdAt: now(),
  },
  {
    id: "seed_clothes",
    donorId: "seed_donor5",
    donorName: "Fatima A.",
    title: "Bag of Women's Clothes — Size M",
    description: "15 pieces including tops, skirts and a blazer. All clean and in good condition.",
    category: "Clothes",
    originStory: "Wardrobe declutter. These deserve to be worn, not stored.",
    photos: [],
    selectionMethod: "fcfs",
    status: "available",
    deliveryCode: "556677",
    createdAt: now(),
  },
  {
    id: "seed_desk",
    donorId: "seed_donor6",
    donorName: "Chidi O.",
    title: "Wooden Study Desk + Chair",
    description: "Solid wood desk with a padded chair. Minor scratch on one leg, otherwise great.",
    category: "Furniture",
    location: "Enugu",
    originStory: "My son left for university abroad. The desk just sits empty now.",
    photos: [],
    selectionMethod: "manual",
    status: "available",
    deliveryCode: "334455",
    createdAt: now(),
  },
  {
    id: "seed_toys",
    donorId: "seed_donor7",
    donorName: "Ngozi K.",
    title: "Children's Toys Bundle — Ages 3–8",
    description: "Lego sets, board games, puzzles and soft toys. Kids have outgrown them.",
    category: "Kids & Baby",
    location: "Port Harcourt",
    originStory: "These toys brought so much laughter. Pass the joy on.",
    photos: [],
    selectionMethod: "fcfs",
    status: "available",
    deliveryCode: "889900",
    createdAt: now(),
  },
  {
    id: "seed_laptop",
    donorId: "seed_donor8",
    donorName: "Seun F.",
    title: "HP Laptop — Core i5, 8GB RAM",
    description: "Upgraded to a newer machine. This one runs Windows 11 smoothly. Charger included.",
    category: "Electronics",
    location: "Victoria Island, Lagos",
    originStory: "This laptop helped me start my business. Time for it to help someone start theirs.",
    photos: [],
    selectionMethod: "manual",
    status: "available",
    deliveryCode: "112233",
    createdAt: now(),
  },
  {
    id: "seed_pots",
    donorId: "seed_donor9",
    donorName: "Amaka I.",
    title: "Full Kitchen Pot Set — 6 Pieces",
    description: "Non-stick pots and pans set. Used but very well maintained. No peeling.",
    category: "Kitchen",
    location: "Ibadan",
    originStory: "Got a new set as a gift. Didn't want these to go to waste.",
    photos: [],
    selectionMethod: "fcfs",
    status: "available",
    deliveryCode: "445566",
    createdAt: now(),
  },
  {
    id: "seed_bike",
    donorId: "seed_donor10",
    donorName: "Biodun L.",
    title: "Children's Bicycle — Age 6–10",
    description: "Red and black 20-inch bike. Tyres are good, brakes work fine. Helmet included.",
    category: "Other",
    location: "Lekki Phase 2, Lagos",
    originStory: "My boy learned to ride on this. Ready to teach the next kid.",
    photos: [],
    selectionMethod: "fcfs",
    status: "available",
    deliveryCode: "667788",
    createdAt: now(),
  },
  {
    id: "seed_microwave",
    donorId: "seed_donor11",
    donorName: "Yetunde M.",
    title: "Midea 20L Microwave Oven",
    description: "Fully functional. Only giving away because we got a bigger model.",
    category: "Electronics",
    location: "Ikorodu, Lagos",
    originStory: "No drama — just an upgrade. Someone should benefit from this.",
    photos: [],
    selectionMethod: "fcfs",
    status: "in_transit",
    deliveryCode: "998877",
    createdAt: now(),
  },
  {
    id: "seed_clothes2",
    donorId: "seed_donor12",
    donorName: "Hassan U.",
    title: "Men's Clothes Bundle — Size L",
    description: "10+ shirts, 4 trousers, 2 blazers. Office and casual wear. Dry-cleaned.",
    category: "Clothes",
    location: "Kano",
    originStory: "Lost weight and none of these fit anymore. Rather give than discard.",
    photos: [],
    selectionMethod: "manual",
    status: "available",
    deliveryCode: "223344",
    createdAt: now(),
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
  const rest: Omit<DemoUser, "password"> = {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    karmaPoints: u.karmaPoints,
    createdAt: u.createdAt,
  };
  return rest;
}
