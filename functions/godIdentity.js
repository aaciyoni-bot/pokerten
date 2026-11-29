'use strict';

const accessSecret = 'POKERTEN_GOD_ACCOUNTS';

function isGodAuth(auth) {
  if (!auth?.uid || auth.token?.email_verified !== true || typeof auth.token.email !== 'string') return false;
  const email = auth.token.email.trim().toLowerCase();
  if (!email) return false;
  try {
    const accounts = JSON.parse(process.env[accessSecret] || '[]');
    return Array.isArray(accounts) && accounts.every(value => typeof value === 'string' && value.length > 0) && accounts.includes(email);
  } catch {
    return false;
  }
}

// Authenticate privileged operations before invoking the handler, including
// its cached-receipt path. All existing membership and funding checks still run.
function restrictedCallable(onCall, options, restricted, handle) {
  return onCall({...options, secrets:[accessSecret]}, async request => {
    if (restricted(request.data || {}) && !isGodAuth(request.auth)) {
      const {HttpsError} = require('firebase-functions/v2/https');
      throw new HttpsError(request.auth?.uid ? 'permission-denied' : 'unauthenticated', 'Not allowed');
    }
    return handle(request);
  });
}
module.exports = {accessSecret, isGodAuth, restrictedCallable};
