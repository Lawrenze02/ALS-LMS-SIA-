'use strict';

const AuditLog = require('../models/AuditLog');

/**
 * Records a sensitive action. Never throws: a logging problem must not break
 * the request it describes.
 */
async function audit(req, action, { targetType = '', target = null, detail = '' } = {}) {
  try {
    await AuditLog.create({
      actor: req.user ? req.user._id : null,
      actorEmail: req.user ? req.user.email : '',
      action,
      targetType,
      target,
      detail: String(detail).slice(0, 500),
      ip: req.ip || '',
    });
  } catch (err) {
    console.error('[audit] could not write entry', err.message);
  }
}

module.exports = { audit };
