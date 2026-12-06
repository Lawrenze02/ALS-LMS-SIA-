'use strict';

/**
 * Session-backed flash messages. `req.flash(type, message)` queues a message
 * for the NEXT page; messages queued on a previous request are exposed to the
 * views as `flash` and then cleared.
 */
module.exports = function flash(req, res, next) {
  req.flash = (type, message) => {
    if (!req.session) return;
    if (!Array.isArray(req.session.flash)) req.session.flash = [];
    req.session.flash.push({ type, message });
  };

  res.locals.flash = Array.isArray(req.session && req.session.flash) ? req.session.flash : [];
  if (req.session) delete req.session.flash;
  next();
};
