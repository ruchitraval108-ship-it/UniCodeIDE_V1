import mongoose from 'mongoose';

const academicSessionSchema = new mongoose.Schema(
  {
    universityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'University',
      required: [true, 'University reference is required'],
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Academic session name is required (e.g. 2026-2027)'],
      trim: true,
    },
    code: {
      type: String,
      required: [true, 'Academic session code is required (e.g. AY-2026-27)'],
      uppercase: true,
      trim: true,
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
    },
    isActive: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['UPCOMING', 'ACTIVE', 'CLOSED'],
      default: 'UPCOMING',
    },
  },
  {
    timestamps: true,
  }
);

academicSessionSchema.index({ universityId: 1, code: 1 }, { unique: true });
academicSessionSchema.index({ universityId: 1, status: 1 });

export const AcademicSession =
  mongoose.models.AcademicSession || mongoose.model('AcademicSession', academicSessionSchema);
