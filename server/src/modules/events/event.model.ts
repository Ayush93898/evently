import mongoose, { Document, Schema } from 'mongoose';

export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre';

export const EVENT_CATEGORIES: EventCategory[] = ['concert', 'conference', 'sports', 'theatre'];

export interface IEvent extends Document {
  _id: mongoose.Types.ObjectId;
  eventCode: string;
  name: string;
  artist?: string;
  description: string;
  category: EventCategory;
  venue: string;
  city: string;
  date: Date;
  ticketPricePaise: number;
  totalSeats: number;
  availableSeats: number;
  imageUrl?: string;
  createdBy: mongoose.Types.ObjectId;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SerializedEvent {
  id: string;
  eventCode: string;
  name: string;
  artist?: string;
  description: string;
  category: EventCategory;
  venue: string;
  city: string;
  date: string;
  ticketPricePaise: number;
  totalSeats: number;
  availableSeats: number;
  imageUrl?: string;
  createdBy: string;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const eventSchema = new Schema<IEvent>(
  {
    eventCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 160,
    },
    artist: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 3000,
    },
    category: {
      type: String,
      enum: EVENT_CATEGORIES,
      required: true,
    },
    venue: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    city: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    date: {
      type: Date,
      required: true,
    },
    ticketPricePaise: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'ticketPricePaise must be a non-negative integer.',
      },
    },
    totalSeats: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'totalSeats must be a positive integer.',
      },
    },
    availableSeats: {
      type: Number,
      required: true,
      min: 0,
      validate: [
        {
          validator: Number.isInteger,
          message: 'availableSeats must be a non-negative integer.',
        },
        {
          validator: function (this: IEvent, value: number) {
            return value <= this.totalSeats;
          },
          message: 'availableSeats must never exceed totalSeats.',
        },
      ],
    },
    imageUrl: {
      type: String,
      trim: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Indexes per database design specification (no duplicates)
eventSchema.index({ date: 1 });
eventSchema.index({ category: 1, date: 1 });
eventSchema.index({ city: 1, date: 1 });
eventSchema.index({ name: 'text', artist: 'text', venue: 'text', city: 'text' });

export function serializeEvent(event: IEvent): SerializedEvent {
  return {
    id: event._id.toString(),
    eventCode: event.eventCode,
    name: event.name,
    artist: event.artist,
    description: event.description,
    category: event.category,
    venue: event.venue,
    city: event.city,
    date: event.date.toISOString(),
    ticketPricePaise: event.ticketPricePaise,
    totalSeats: event.totalSeats,
    availableSeats: event.availableSeats,
    imageUrl: event.imageUrl,
    createdBy: event.createdBy.toString(),
    deletedAt: event.deletedAt ? event.deletedAt.toISOString() : null,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
  };
}

export const EventModel = mongoose.model<IEvent>('Event', eventSchema);
