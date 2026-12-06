'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const clcSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, 'CLC name is required.'],
      trim: true,
      minlength: [2, 'CLC name must be at least 2 characters.'],
      maxlength: [120, 'CLC name must be 120 characters or fewer.'],
    },
    code: {
      type: String,
      required: [true, 'CLC code is required.'],
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: [30, 'CLC code must be 30 characters or fewer.'],
    },
    division: {
      type: String,
      trim: true,
      maxlength: [120, 'Division name must be 120 characters or fewer.'],
      default: '',
    },
    address: {
      type: String,
      trim: true,
      maxlength: [300, 'Address must be 300 characters or fewer.'],
      default: '',
    },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CommunityLearningCenter', clcSchema);
