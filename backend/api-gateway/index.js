/* =============================================
   AURA – API Gateway Microservice
   Routes request to services + implements JWT security
   ============================================= */

const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const http = require('http');
const app = express();
const PORT = process.env.PORT || 8000;

const JWT_SECRET = process.env.JWT_SECRET || 'wc-2026-aura-super-secret-key';

// Restrict CORS to local development and Vercel staging/production domains
app.use(cors({
    origin: function (origin, callback) {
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
}));

app.use(express.json());

// Forwarding helper function
function forwardRequest(options, reqBody, res) {
    let bodyData = null;
    if (reqBody) {
        bodyData = JSON.stringify(reqBody);
        options.headers = options.headers || {};
        options.headers['Content-Length'] = Buffer.byteLength(bodyData);
        options.headers['Content-Type'] = options.headers['Content-Type'] || 'application/json';
    }

    const serviceReq = http.request(options, (serviceRes) => {
        let body = '';
        serviceRes.on('data', chunk => body += chunk);
        serviceRes.on('end', () => {
            const headers = { ...serviceRes.headers };
            delete headers['content-length'];
            delete headers['transfer-encoding'];
            delete headers['connection'];
            res.status(serviceRes.statusCode).set(headers).send(body);
        });
    });

    serviceReq.on('error', (err) => {
        console.error("Gateway forward error:", err.message);
        res.status(502).json({ error: "Service unavailable", details: err.message });
    });

    if (bodyData) {
        serviceReq.write(bodyData);
    }
    serviceReq.end();
}

// Authentication Middleware
function verifyStaffToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: "Access denied. Auth token required." });
    }

    jwt.verify(token, JWT_SECRET, (err, decoded) => {
        if (err) {
            return res.status(403).json({ error: "Invalid or expired token." });
        }
        req.user = decoded;
        next();
    });
}

app.get('/health', (req, res) => {
    res.json({ service: 'api-gateway', status: 'UP', timestamp: new Date() });
});

// Route 1: Auth Service Forwarding (8001)
app.post('/api/auth/login', (req, res) => {
    forwardRequest({
        hostname: 'localhost',
        port: 8001,
        path: '/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    }, req.body, res);
});

app.post('/api/auth/register', (req, res) => {
    forwardRequest({
        hostname: 'localhost',
        port: 8001,
        path: '/register',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    }, req.body, res);
});

// Route 2: Analytics Service Forwarding (8006)
app.get('/api/metrics', (req, res) => {
    forwardRequest({
        hostname: 'localhost',
        port: 8006,
        path: '/metrics',
        method: 'GET'
    }, null, res);
});

// Route 3: Incident Log Routing (8006 - requires staff login)
app.get('/api/incidents', verifyStaffToken, (req, res) => {
    forwardRequest({
        hostname: 'localhost',
        port: 8006,
        path: '/incidents',
        method: 'GET'
    }, null, res);
});

app.post('/api/incidents', verifyStaffToken, (req, res) => {
    forwardRequest({
        hostname: 'localhost',
        port: 8006,
        path: '/incidents',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    }, req.body, res);
});

// Route 4: Broadcaster (8006 - requires staff login)
app.post('/api/broadcast', verifyStaffToken, (req, res) => {
    forwardRequest({
        hostname: 'localhost',
        port: 8006,
        path: '/broadcast',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    }, req.body, res);
});

// Route 5: Chat Service Forwarding (8008)
app.post('/api/chat', (req, res) => {
    forwardRequest({
        hostname: 'localhost',
        port: 8008,
        path: '/chat',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    }, req.body, res);
});

// New Route 6: Operational Recommendations (8006 - requires staff login)
app.get('/api/operations/recommendations', verifyStaffToken, (req, res) => {
    forwardRequest({
        hostname: 'localhost',
        port: 8006,
        path: '/operations/recommendations',
        method: 'GET'
    }, null, res);
});

// New Route 7: Live AI Summary (8006)
app.get('/api/metrics/summary', (req, res) => {
    forwardRequest({
        hostname: 'localhost',
        port: 8006,
        path: '/metrics/summary',
        method: 'GET'
    }, null, res);
});

// Route 8: User Service Profile Update (8002)
app.post('/api/user/update', (req, res) => {
    forwardRequest({
        hostname: 'localhost',
        port: 8002,
        path: '/profile/update',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    }, req.body, res);
});

app.listen(PORT, () => {
    console.log(`API Gateway listening on port ${PORT}`);
});
