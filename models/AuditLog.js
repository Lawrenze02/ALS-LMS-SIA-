'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

/** Append-only record of sensitive actions (who did what to whom, and when). */
const auditLogSchema = new Schema({
  actor: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  actorEmail: { type: String, default: '' },
  action: { type: String, required: true, maxlength: 60 },
  targetType: { type: String, default: '', maxlength: 40 },
  target: { type: Schema.Types.ObjectId, default: null },
  detail: { type: String, default: '', maxlength: 500 },
  ip: { type: String, default: '', maxlength: 64 },
  at: { type: Date, default: Date.now, index: true },
});

module.exports = mongoose.model('AuditLog', auditLogSchema);
