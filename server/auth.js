// One shared username and password for the whole site, as HTTP Basic Auth.
// Off when SITE_PASSWORD is unset or empty, so local development is unchanged.
// Basic Auth sends the password with every request: use it over HTTPS only (Railway provides it).

import { timingSafeEqual } from 'node:crypto';

// Constant-time string comparison. timingSafeEqual throws on buffers of different length,
// so a length mismatch is handled by comparing against itself and then returning false.
function safeEqual(a, b) {
  const x = Buffer.from(String(a), 'utf8');
  const y = Buffer.from(String(b), 'utf8');
  if (x.length !== y.length) {
    timingSafeEqual(x, x);
    return false;
  }
  return timingSafeEqual(x, y);
}

function challenge(res) {
  res.set('WWW-Authenticate', 'Basic realm="govgraph", charset="UTF-8"');
  return res.status(401).send('Authentication required');
}

export function basicAuth(req, res, next) {
  const password = process.env.SITE_PASSWORD;
  if (!password) return next();
  if (req.path === '/health') return next();

  const username = process.env.SITE_USERNAME || 'govgraph';

  const header = req.headers.authorization ?? '';
  const [scheme, encoded] = header.split(' ');
  if (scheme?.toLowerCase() !== 'basic' || !encoded) return challenge(res);

  const decoded = Buffer.from(encoded, 'base64').toString('utf8');
  // The password may contain ':', so split on the first one only.
  const colon = decoded.indexOf(':');
  if (colon === -1) return challenge(res);
  const givenUser = decoded.slice(0, colon);
  const givenPassword = decoded.slice(colon + 1);

  // Evaluate both so the time taken does not reveal which one was wrong.
  const userOk = safeEqual(givenUser, username);
  const passwordOk = safeEqual(givenPassword, password);
  if (!(userOk && passwordOk)) return challenge(res);

  next();
}
