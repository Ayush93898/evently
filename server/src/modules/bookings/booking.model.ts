import mongoose, { Document, Schema } from 'mongoose';

export type BookingStatus = 'confirmed' | 'cancelled';

export interface IBooking extends Document {
  _id: mongoose.Types.ObjectId;
  bookingReference: string;
  userId: mongoose.Types.ObjectId;
  eventId: mongoose.Types.ObjectId;
  tickets: number;
  ticketPriceAtBookingPaise: number;
  totalPricePaise: number;
  status: BookingStatus;
  bookedAt: Date;
  cancelledAt: Date | null;
}

const bookingSchema = new Schema<IBooking>(
  {
    bookingReference: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    eventId: {
      type: Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
    },
    tickets: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'tickets must be a positive integer.',
      },
    },
    ticketPriceAtBookingPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'ticketPriceAtBookingPaise must be a non-negative integer.',
      },
    },
    totalPricePaise: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'totalPricePaise must be a non-negative integer.',
      },
    },
    status: {
      type: String,
      enum: ['confirmed', 'cancelled'],
      default: 'confirmed',
      required: true,
    },
    bookedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: false,
  },
);

bookingSchema.index({ userId: 1, bookedAt: -1 });
bookingSchema.index({ eventId: 1, status: 1 });

export const BookingModel = mongoose.model<IBooking>('Booking', bookingSchema);
