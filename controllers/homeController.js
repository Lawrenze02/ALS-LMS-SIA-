'use strict';

exports.home = (req, res) => {
  if (req.user) return res.redirect('/dashboard');
  return res.redirect('/login');
};
