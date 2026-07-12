/* =============================================
   AURA – Shared CORS Configuration
   Restrict origins to local dev and Vercel domains.
   Imported by all microservices for consistency.
   ============================================= */

const cors = require('cors');

/**
 * Returns a CORS middleware configured to allow only:
 * - localhost / 127.0.0.1 (local development)
 * - 192.168.x.x / 10.x.x.x (LAN subnets)
 * - *.vercel.app (staging/production)
 * - Same-origin requests (no Origin header)
 */
function createCorsMiddleware() {
    return cors({
        origin: function (origin, callback) {
            // Allow same-origin requests (no Origin header, e.g., server-to-server)
            if (!origin) return callback(null, true);
            try {
                const hostname = new URL(origin).hostname;
                const isAllowed = hostname === 'localhost' || 
                                  hostname === '127.0.0.1' || 
                                  hostname.startsWith('192.168.') || 
                                  hostname.startsWith('10.') || 
                                  hostname.endsWith('.vercel.app');
                if (isAllowed) {
                    callback(null, true);
                } else {
                    callback(new Error('Not allowed by CORS'));
                }
            } catch (e) {
                callback(new Error('Invalid Origin'));
            }
        },
        credentials: true
    });
}

/**
 * Validates an origin string against the AURA allowlist.
 * Exported for unit testing the CORS logic directly.
 * @param {string|undefined} origin - The Origin header value
 * @returns {boolean} Whether the origin is allowed
 */
function isOriginAllowed(origin) {
    if (!origin) return true;
    try {
        const hostname = new URL(origin).hostname;
        return hostname === 'localhost' || 
               hostname === '127.0.0.1' || 
               hostname.startsWith('192.168.') || 
               hostname.startsWith('10.') || 
               hostname.endsWith('.vercel.app');
    } catch (e) {
        return false;
    }
}

module.exports = { createCorsMiddleware, isOriginAllowed };
