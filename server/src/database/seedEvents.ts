import mongoose from 'mongoose';
import { env } from '../config/env';
import { UserModel } from '../modules/auth/user.model';
import { EventCategory, EventModel } from '../modules/events/event.model';
import { connectDatabase, disconnectDatabase } from './connect';

function daysFromNow(days: number, hourUtc = 14, minuteUtc = 0): Date {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  date.setUTCHours(hourUtc, minuteUtc, 0, 0);
  return date;
}

export interface SeedEventDefinition {
  eventCode: string;
  name: string;
  artist?: string;
  description: string;
  category: EventCategory;
  venue: string;
  city: string;
  daysAhead: number;
  hourUtc: number;
  ticketPricePaise: number;
  totalSeats: number;
  availableSeats: number;
  imageUrl: string;
}

// Reusing the exact curated stage/event photography from the Midnight Editorial design export
export const DESIGN_IMAGES = {
  concertArena:
    'https://lh3.googleusercontent.com/aida/ALJJyrDS0f0AB7YFeh8WOYzikXUn7O9qRSg0P2u51hx32QfPrh8pu1WuYPxHQiUOaFbQXVSbOuF8DBNHGZS5-OMblfz44638a3Oc8MLg5qE_m0olcL9ajeJYsI6R-pG3KFyFLZaOV8GPpm_pgAQn1yE5U0XycyxKbdfnYNjR2GwWZ7FRfV0b8NicAa6FL9Q0NpdR8LnprM9Yh6cfL5ZU0aYlto8NuidsYwML0TwQvJ7Me7pDJ83ys21tn1lI9y3hHWhaJEY',
  sportsStadium:
    'https://lh3.googleusercontent.com/aida/ALJJyrBXsT5oc54Ye9JqTAYbR2sRqyr22VdV08yxx92U-1seW9c4ryHS4jagenhSH7z0aCWY5LQhlk_H5sDK_4TOW7m7ul96WjKhSA6uuI4deVamq_PJwWEnGHCjrikJxw-XOIcxms2wU5HUJvD_3dnLYowMdJfECaq8IcDztwQCJc969Zv0QdXlZA4v0g_8NyyT0Mj_i6bdDjmuvFNi1Xgm9SACVbkRUhqzrwN4uGPTxLXHg0lHBm5szgA8uSX_ZgT6',
  conferenceSummit:
    'https://lh3.googleusercontent.com/aida/ALJJyrD2dNWFkqEDqxBW22RK-iNZTdk6BP3Za3byXQcfDXDarj8TudyNlvT4oP6Nddj3TONrlUN20IHajLrLY3CGpdnApWlrjBijRRIsNnqa9HKHXU8sr-D9C7oqoppJzEGUjR7LYFWMwU7Sdnu_zRTxfw_PRoQqe2HlxBn2gePBgH8Nzkzx-P3YNtQSOH-Tp9kVrrc4Zq1lB52f-TWwVTdU58eTcbECKX8TUKwK1E5S-EvfkIv9scjDSiSjDKuoMfnNVA',
  theatreStage:
    'https://lh3.googleusercontent.com/aida/ALJJyrC93BOPkiaZtUny0dC7xIqYjOBt8zLu5zUnfCcxeh3DW5FblTkrIQ3iQjt8dGLg4KJy5X2HrNaYGClXdz17zQNxFw5myvSw-sfzBICIOsuv3qHLWlmUM4-GQH4--tBteZs-AFGw-BmkAGn7WllVd1hkEDrTCBmroFjqCuPvHQ1G-lcvX5LiorvXMiw2zB0nERjLthtaFBxz-dEOBFRyQAEqqVX3eindXG3Nh2ly38ZAlUA-phOAS2KttbiVa5I',
  acousticConcert:
    'https://lh3.googleusercontent.com/aida/ALJJyrDQr_4qAQ0g72aQLhO-eBMDHH13FhGMmdWesKX-JJ59VEnyQcHhM4yym5lLH5HYOgqwQSRo7IZmCBBCeG-H5naDwsptq5xuVTGK7IE4ed8tbgtaEkyXcTw-V12jG9uyRWDXMmxIS52uscpoocF8WMu-n7loopSFCV3SllrFqEO6w4axKSxJrVSNgXSw0W60Qekiw1smVxIRnFHE2uIkvm2QUJku0ATAZDq9dEifTrvHgkh7BO8Wa6C5wd2qnuQ',
  electronicWarehouse:
    'https://lh3.googleusercontent.com/aida/ALJJyrC2plfqMUCTYGEHlAfbIWjmEn_HSc3ryvuIB_Jzk7wck41gQxpfVsuVk5GxgQj4s21n7gaF2UmDfjF2zSPwz3jBvQwWnnFDZKY71CX5-do3Q0Z1i4mSpl0Lxapc2Ob-aVk_F6KrqtAkCXxgVTaQpQtZSODNgdFb95FSLXrKZrpe0quZn7Nod06LXxvhCDh0dSANi155yuUNT2bwSZlibQtNFNJf7rYv9JAe3vttukAnsHixsvzVaVQzYiKRETZ5cg8',
};

export const SEED_EVENTS: SeedEventDefinition[] = [
  {
    eventCode: 'EVT-MUM-018',
    name: 'Midnight Echoes: India Arena Tour',
    artist: 'Midnight Echoes',
    description:
      'Following sold-out amphitheatre dates across Europe, Midnight Echoes brings their bespoke 360-degree lighting rig and full live brass section to Mumbai for one open-air evening. Gates open at 6:00 PM IST with an opening ambient electronic set.',
    category: 'concert',
    venue: 'Jio World Garden, BKC',
    city: 'Mumbai',
    daysAhead: 25,
    hourUtc: 14,
    ticketPricePaise: 249900,
    totalSeats: 3000,
    availableSeats: 184,
    imageUrl: DESIGN_IMAGES.concertArena,
  },
  {
    eventCode: 'EVT-MUM-026',
    name: 'Premier T20 Night Clash: Mumbai vs Bengaluru',
    artist: 'Mumbai & Bengaluru XI',
    description:
      'Floodlit rivalry under the Wankhede skyline with premium upper-deck and pavilion seating. Gates open 90 minutes before first ball with live pre-match commentary.',
    category: 'sports',
    venue: 'Wankhede Stadium',
    city: 'Mumbai',
    daysAhead: 38,
    hourUtc: 14,
    ticketPricePaise: 180000,
    totalSeats: 18000,
    availableSeats: 92,
    imageUrl: DESIGN_IMAGES.sportsStadium,
  },
  {
    eventCode: 'EVT-BLR-008',
    name: 'India Systems & Design Summit',
    artist: 'Principal Architects Collective',
    description:
      'Two-track flagship engineering and design systems conference featuring distributed systems deep-dives, live architecture critiques, and hands-on design token workshops.',
    category: 'conference',
    venue: 'BIEC Exhibition Centre',
    city: 'Bengaluru',
    daysAhead: 52,
    hourUtc: 4,
    ticketPricePaise: 450000,
    totalSeats: 1500,
    availableSeats: 410,
    imageUrl: DESIGN_IMAGES.conferenceSummit,
  },
  {
    eventCode: 'EVT-MUM-031',
    name: 'The Glass Courtyard — Revival',
    artist: 'Prithvi Repertory Ensemble',
    description:
      'An intimate contemporary drama staged in the round at Prithvi Theatre, exploring memory, architecture, and family resilience across three decades in coastal Maharashtra.',
    category: 'theatre',
    venue: 'Prithvi Theatre, Juhu',
    city: 'Mumbai',
    daysAhead: 31,
    hourUtc: 13,
    ticketPricePaise: 95000,
    totalSeats: 220,
    availableSeats: 64,
    imageUrl: DESIGN_IMAGES.theatreStage,
  },
  {
    eventCode: 'EVT-DEL-014',
    name: 'Anuv Jain: Guldasta Acoustic Night',
    artist: 'Anuv Jain',
    description:
      'A stripped-back acoustic evening featuring string quartet arrangements and unreleased compositions in the heart of New Delhi.',
    category: 'concert',
    venue: 'Jawaharlal Nehru Indoor Stadium',
    city: 'New Delhi',
    daysAhead: 45,
    hourUtc: 14,
    ticketPricePaise: 149900,
    totalSeats: 2500,
    availableSeats: 310,
    imageUrl: DESIGN_IMAGES.acousticConcert,
  },
  {
    eventCode: 'EVT-GOA-009',
    name: 'Afterhours: Electronic Warehouse Set',
    artist: 'Afterhours Collective',
    description:
      'Precision spatial audio, kinetic cyan laser choreography, and six hours of melodic techno and broken-beat electronics in an industrial heritage space.',
    category: 'concert',
    venue: 'Bayview Foundry, Panjim',
    city: 'Goa',
    daysAhead: 42,
    hourUtc: 16,
    ticketPricePaise: 220000,
    totalSeats: 900,
    availableSeats: 48,
    imageUrl: DESIGN_IMAGES.electronicWarehouse,
  },
  {
    eventCode: 'EVT-HYD-022',
    name: 'Product Craft & Engineering Forum',
    artist: 'Deccan Product Guild',
    description:
      'Senior product engineers, staff designers, and founders share case studies on scaling resilient consumer platforms across India.',
    category: 'conference',
    venue: 'HICC Novotel',
    city: 'Hyderabad',
    daysAhead: 65,
    hourUtc: 3,
    ticketPricePaise: 349900,
    totalSeats: 1200,
    availableSeats: 160,
    imageUrl: DESIGN_IMAGES.conferenceSummit,
  },
  {
    eventCode: 'EVT-PUN-017',
    name: 'Deccan Derby: Pro Football Night',
    artist: 'Pune FC vs Goa United',
    description:
      'High-tempo evening league fixture under floodlights at Balewadi Stadium with dedicated fan stands and acoustic terraces.',
    category: 'sports',
    venue: 'Shree Shiv Chhatrapati Sports Complex',
    city: 'Pune',
    daysAhead: 58,
    hourUtc: 14,
    ticketPricePaise: 85000,
    totalSeats: 8000,
    availableSeats: 1240,
    imageUrl: DESIGN_IMAGES.sportsStadium,
  },
];

export async function seedSampleEvents(creatorId?: mongoose.Types.ObjectId): Promise<number> {
  let adminId = creatorId;
  if (!adminId) {
    const admin = await UserModel.findOne({ role: 'admin' });
    adminId = admin ? admin._id : new mongoose.Types.ObjectId();
  }

  let inserted = 0;
  for (const item of SEED_EVENTS) {
    const exists = await EventModel.findOne({ eventCode: item.eventCode }).lean();
    if (exists) continue;

    await EventModel.create({
      eventCode: item.eventCode,
      name: item.name,
      artist: item.artist,
      description: item.description,
      category: item.category,
      venue: item.venue,
      city: item.city,
      date: daysFromNow(item.daysAhead, item.hourUtc),
      ticketPricePaise: item.ticketPricePaise,
      totalSeats: item.totalSeats,
      availableSeats: item.availableSeats,
      imageUrl: item.imageUrl,
      createdBy: adminId,
      deletedAt: null,
    });
    inserted++;
  }
  return inserted;
}

async function run(): Promise<void> {
  await connectDatabase(env.MONGODB_URI);
  try {
    const count = await seedSampleEvents();
    console.info(`Seeded ${count} new sample events (${SEED_EVENTS.length} total defined).`);
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module) {
  run().catch((err) => {
    console.error('Event seed failed:', err);
    process.exit(1);
  });
}
