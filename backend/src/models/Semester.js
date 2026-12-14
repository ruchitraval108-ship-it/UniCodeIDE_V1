import mongoose from 'mongoose';

const semesterSchema = new mongoose.Schema(
  {
    universityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'University',
      required: [true, 'University reference is required'],
      index: true,
    },
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: [true, 'Academic session reference is required'],
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Semester name is required (e.g. Semester 1)'],
      trim: true,
    },
    number: {
      type: Number,
      required: [true, 'Semester number is required'],
      min: 1,
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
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

semesterSchema.index({ universityId: 1, academicSessionId: 1, number: 1 }, { unique: true });

export const Semester =
  mongoose.models.Semester || mongoose.model('Semester', semesterSchema);
