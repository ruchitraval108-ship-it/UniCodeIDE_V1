import mongoose from 'mongoose';

const batchSchema = new mongoose.Schema(
  {
    universityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'University',
      required: [true, 'University reference is required'],
      index: true,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: [true, 'Department reference is required'],
      index: true,
    },
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: [true, 'Academic session reference is required'],
      index: true,
    },
    semesterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Semester',
      default: null,
    },
    name: {
      type: String,
      required: [true, 'Batch name is required'],
      trim: true,
    },
    code: {
      type: String,
      required: [true, 'Batch code is required'],
      uppercase: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE'],
      default: 'ACTIVE',
    },
  },
  {
    timestamps: true,
  }
);

batchSchema.index({ universityId: 1, code: 1 }, { unique: true });
batchSchema.index({ universityId: 1, departmentId: 1 });

export const Batch = mongoose.models.Batch || mongoose.model('Batch', batchSchema);
