/* =============================================
   AURA – Unified Serverless Backend API
   Consolidates Auth, User, Analytics, and Chat services
   into a single Express application suitable for Vercel.
   ============================================= */

const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const app = express();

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

const JWT_SECRET = process.env.JWT_SECRET || 'wc-2026-aura-super-secret-key';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// Paths resolved using process.cwd() for Vercel environment compatibility
const DB_PATH = path.join(process.cwd(), 'data/db.json');
const SYSTEM_PROMPTS_PATH = path.join(process.cwd(), 'ai-services/genai-chat/prompt_templates/system_prompts.json');
const KB_PATH = path.join(process.cwd(), 'data/stadium_kb.json');

// Default initial state fallback in case data/db.json is missing or ignored by git
const fallbackDB = {
    "users": [
        {
            "username": "admin",
            "password": "$2a$10$V1a79xQvK2N.11Rqy6fLku9W2t6tMebCymB47Pux1C2a8Lg7jFhP6",
            "role": "stadium_manager"
        }
    ],
    "metrics": {
        "fanCount": 68156,
        "crowdDensity": 88,
        "activeIncidents": 3,
        "transportArrivals": 13776
    },
    "incidents": [
        {
            "id": 1,
            "type": "🚨 Medical Alert",
            "status": "active",
            "summary": "AI Summary: Fan in Section 118 reported dizziness. Medical team dispatched. Vitals being monitored. Heat-related — water distributed to surrounding rows.",
            "zone": "Zone B",
            "time": "3 min ago"
        },
        {
            "id": 2,
            "type": "⚠️ Crowd Surge",
            "status": "critical",
            "summary": "AI Summary: Zone G experiencing 93% density. Crowd flow algorithm activated. Staff redirecting fans via South concourse. ETA to resolve: 8 minutes.",
            "zone": "Zone G",
            "time": "7 min ago"
        },
        {
            "id": 3,
            "type": "✅ Gate Malfunction",
            "status": "resolved",
            "summary": "AI Summary: Gate C scanner #3 experienced intermittent failure. Backup scanner activated within 30 seconds. No significant queue buildup. Root cause: firmware update needed.",
            "zone": "Gate C",
            "time": "22 min ago"
        }
    ],
    "resources": [
        {
            "icon": "🏥",
            "name": "Medical Kits",
            "value": "24/30",
            "pct": 80,
            "color": "#00e676"
        },
        {
            "icon": "🚧",
            "name": "Barriers",
            "value": "45/50",
            "pct": 90,
            "color": "#00d4ff"
        },
        {
            "icon": "💧",
            "name": "Water Stations",
            "value": "18/20",
            "pct": 90,
            "color": "#448aff"
        },
        {
            "icon": "📻",
            "name": "Radios",
            "value": "92/100",
            "pct": 92,
            "color": "#f5a623"
        }
    ]
};

// In-memory cache for database state
let memoryDB = null;

// Automatically migrate plain text passwords to bcrypt hashes
function migratePasswords(users) {
    let updated = false;
    users.forEach(user => {
        if (user.password && !user.password.startsWith('$2a$') && !user.password.startsWith('$2b$')) {
            user.password = bcrypt.hashSync(user.password, 10);
            updated = true;
        }
    });
    return updated;
}

function readDB() {
    if (memoryDB) return memoryDB;
    try {
        if (fs.existsSync(DB_PATH)) {
            const raw = fs.readFileSync(DB_PATH, 'utf8');
            memoryDB = JSON.parse(raw);
            if (migratePasswords(memoryDB.users || [])) {
                writeDB(memoryDB);
                console.log("[Unified API] Hashed and migrated plain-text user passwords successfully.");
            }
            return memoryDB;
        }
    } catch (e) {
        console.error("Error reading database file, using fallback:", e.message);
    }
    memoryDB = JSON.parse(JSON.stringify(fallbackDB));
    if (migratePasswords(memoryDB.users || [])) {
        console.log("[Unified API] Hashed and migrated plain-text fallback user passwords successfully.");
    }
    return memoryDB;
}

function writeDB(db) {
    memoryDB = db;
    try {
        const dir = path.dirname(DB_PATH);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
        return true;
    } catch (e) {
        console.warn("Database write failed (likely read-only serverless environment). Using in-memory fallback:", e.message);
        return true;
    }
}

// System Prompts Helper
function getSystemPrompt(role) {
    try {
        if (fs.existsSync(SYSTEM_PROMPTS_PATH)) {
            const raw = fs.readFileSync(SYSTEM_PROMPTS_PATH, 'utf8');
            const prompts = JSON.parse(raw);
            return prompts[role] || "";
        }
    } catch (e) {
        console.error("Error reading system prompts:", e.message);
    }
    if (role === "general_stadium_assistant") {
        return "You are AURA, the AI Unified Real-time Assistant for the FIFA World Cup 2026. Provide fans, staff, and volunteers with helpful, accurate information.";
    }
    return "";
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

// Health Check
app.get('/health', (req, res) => {
    res.json({ service: 'aura-unified-api', status: 'UP', timestamp: new Date() });
});

app.get('/api/health', (req, res) => {
    res.json({ service: 'aura-unified-api', status: 'UP', timestamp: new Date() });
});

// ── Auth Service Endpoints ──

app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body;
    const db = readDB();
    const users = db.users || [];
    const user = users.find(u => u.username === username);
    const isValid = user && bcrypt.compareSync(password, user.password);

    if (isValid) {
        const token = jwt.sign(
            { username: user.username, role: user.role },
            JWT_SECRET,
            { expiresIn: '24h' }
        );
        res.json({ success: true, token, role: user.role });
    } else {
        res.status(401).json({ success: false, message: 'Invalid username or password' });
    }
});

app.post('/api/auth/register', (req, res) => {
    const { username, password, role, staffPasscode } = req.body;
    if (!username || !password) {
        return res.status(400).json({ success: false, message: 'Username and password are required' });
    }

    // Input length validation to prevent abuse
    if (username.length > 50) {
        return res.status(400).json({ success: false, message: 'Username must be 50 characters or fewer' });
    }
    if (password.length > 128) {
        return res.status(400).json({ success: false, message: 'Password must be 128 characters or fewer' });
    }

    // Server-side staff passcode verification
    const STAFF_PASSCODE = process.env.STAFF_PASSCODE || 'FIFA2026';
    if (role === 'stadium_manager') {
        if (!staffPasscode || staffPasscode !== STAFF_PASSCODE) {
            return res.status(403).json({ success: false, message: 'Invalid staff passcode' });
        }
    }

    const db = readDB();
    const users = db.users || [];
    const existing = users.find(u => u.username === username);
    if (existing) {
        return res.status(409).json({ success: false, message: 'Username is already taken' });
    }
    
    const userRole = role === 'stadium_manager' ? 'stadium_manager' : 'fan';
    const hashedPassword = bcrypt.hashSync(password, 10);
    const newUser = { username, password: hashedPassword, role: userRole };
    users.push(newUser);
    db.users = users;
    if (writeDB(db)) {
        res.json({ success: true, message: 'User registered successfully', role: userRole });
    } else {
        res.status(500).json({ success: false, message: 'Internal server error saving user' });
    }
});

// ── User Service Endpoints ──

app.post('/api/user/update', (req, res) => {
    const { token, nickname, avatar, newPassword } = req.body;
    if (!token) return res.status(400).json({ success: false, message: 'Authentication token is required' });
    
    jwt.verify(token, JWT_SECRET, (err, decoded) => {
        if (err) return res.status(401).json({ success: false, message: 'Invalid or expired token' });
        
        const db = readDB();
        const user = db.users.find(u => u.username === decoded.username);
        if (!user) return res.status(404).json({ success: false, message: 'User not found' });
        
        if (nickname) user.nickname = nickname;
        if (avatar) user.avatar = avatar;
        if (newPassword) {
            user.password = bcrypt.hashSync(newPassword, 10);
        }
        
        if (writeDB(db)) {
            res.json({ 
                success: true, 
                message: 'Profile updated successfully', 
                nickname: user.nickname || user.username, 
                avatar: user.avatar || '⚽' 
            });
        } else {
            res.status(500).json({ success: false, message: 'Database save failure' });
        }
    });
});

// ── Analytics Service Endpoints ──

app.get('/api/metrics', (req, res) => {
    const db = readDB();
    
    let metrics = db.metrics || { fanCount: 67842, crowdDensity: 78, activeIncidents: 3, transportArrivals: 12450 };
    metrics.fanCount += Math.round((Math.random() - 0.3) * 15);
    metrics.crowdDensity = Math.max(40, Math.min(98, metrics.crowdDensity + Math.round((Math.random() - 0.5) * 2)));
    metrics.transportArrivals += Math.round(Math.random() * 20);
    
    db.metrics = metrics;
    writeDB(db);

    res.json(metrics);
});

app.get('/api/incidents', verifyStaffToken, (req, res) => {
    const db = readDB();
    res.json(db.incidents || []);
});

app.post('/api/incidents', verifyStaffToken, (req, res) => {
    const { type, zone, summary } = req.body;
    if (!type || !zone || !summary) {
        return res.status(400).json({ error: "Missing required fields" });
    }

    const db = readDB();
    const list = db.incidents || [];
    const newInc = {
        id: Date.now(),  // Unique timestamp-based ID (safe even if incidents are deleted)
        type,
        status: "active",
        summary,
        zone,
        time: "Just now"
    };

    list.unshift(newInc);
    db.incidents = list;
    db.metrics = db.metrics || {};
    db.metrics.activeIncidents = (db.metrics.activeIncidents || 0) + 1;
    writeDB(db);

    res.status(201).json(newInc);
});

app.post('/api/broadcast', verifyStaffToken, (req, res) => {
    const { target, message } = req.body;
    if (!target || !message) {
        return res.status(400).json({ error: "Missing required fields: target, message" });
    }
    console.log(`[BROADCAST TO ${target.toUpperCase()}]: ${message}`);
    res.json({ success: true, timestamp: new Date() });
});

app.get('/api/operations/recommendations', verifyStaffToken, async (req, res) => {
    const db = readDB();
    const metrics = db.metrics || { fanCount: 67842, crowdDensity: 78, activeIncidents: 3, transportArrivals: 12450 };
    const currentTemp = 28;
    
    if (!GEMINI_API_KEY || GEMINI_API_KEY.startsWith("AQ.Ab8RN6") || GEMINI_API_KEY === "your_gemini_api_key_here") {
        const recommendations = [];
        if (metrics.crowdDensity > 80) {
            recommendations.push({
                icon: '🚧',
                title: 'Activate Route G Reroute',
                desc: `Crowd density is at ${metrics.crowdDensity}%. AI recommends opening auxiliary corridor 3 to divert Zone G traffic.`,
                impact: 'Divert ~1,200 fans/min'
            });
        } else {
            recommendations.push({
                icon: '🚶',
                title: 'Concourse Traffic Balanced',
                desc: `Crowd density is stable at ${metrics.crowdDensity}%. Deploy staff to Gate A to guide incoming transit flows.`,
                impact: 'Maintain smooth gate entry'
            });
        }
        if (metrics.crowdDensity < 85) {
            recommendations.push({
                icon: '💡',
                title: 'Concourse Low-Occupancy Dimming',
                desc: 'Lower concourse zones show low occupancy. Dimming lights by 30% in Zones D and H would conserve energy.',
                impact: 'Save 180 kWh'
            });
        }
        recommendations.push({
            icon: '❄️',
            title: 'Optimize HVAC Zone Load',
            desc: `External temperature is ${currentTemp}°C. Reducing cooling loads by 20% in lower-occupancy Zone J will prevent over-cooling.`,
            impact: 'Save 240 kWh'
        });
        return res.json({ recommendations, simulated: true });
    }

    try {
        const sysInstruction = getSystemPrompt("sustainability_advisor") || "You are the Sustainability Optimizer. Analyze stadium energy grids and suggest micro-adjustments for lights and HVAC to maximize conservation.";
        const apiURL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`;
        
        const payload = {
            contents: [{
                role: "user",
                parts: [{
                    text: `System Instructions: ${sysInstruction}\n\nStadium Parameters:\n- Crowd Density: ${metrics.crowdDensity}%\n- Fan Count: ${metrics.fanCount}\n- Temperature: ${currentTemp}°C\n- Active Incidents: ${metrics.activeIncidents}\n\nGenerate exactly 3 smart operational recommendations for stadium staff. Return the output as a JSON array of objects, where each object has "icon" (a single emoji), "title" (short 3-5 word string), "desc" (1-2 sentence detailed description), and "impact" (a concise impact statement, e.g. "Save 180 kWh"). DO NOT wrap the output in markdown code blocks, return ONLY raw JSON.`
                }]
            }],
            generationConfig: { maxOutputTokens: 500, temperature: 0.3 }
        };

        const apiRes = await fetch(apiURL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!apiRes.ok) throw new Error("Gemini API error status " + apiRes.status);
        const result = await apiRes.json();
        const rawText = result.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
        
        let cleanedJSON = rawText.trim();
        if (cleanedJSON.startsWith("```json")) {
            cleanedJSON = cleanedJSON.slice(7);
        }
        if (cleanedJSON.endsWith("```")) {
            cleanedJSON = cleanedJSON.slice(0, -3);
        }
        
        const recommendations = JSON.parse(cleanedJSON.trim());
        res.json({ recommendations, simulated: false });
    } catch (e) {
        console.error("AI Recommendations failed, using simulated generator:", e.message);
        const recommendations = [
            { icon: '💡', title: 'Dim Zone D Lights', desc: 'Zone D is at 45% density. Reducing lighting by 30% would save 180 kWh with no fan impact.', impact: 'Save 180 kWh' },
            { icon: '❄️', title: 'HVAC Optimization', desc: 'AI recommends reducing cooling in Zones A, H, J by 20% due to stable evening temperatures.', impact: 'Save 240 kWh' },
            { icon: '🚧', title: 'Reroute Zone G Fans', desc: 'Zone G is experiencing high density. Open auxiliary corridor 3 to balance concourse crowd distribution.', impact: 'Reduce density 15%' }
        ];
        res.json({ recommendations, simulated: true, error: e.message });
    }
});

app.get('/api/metrics/summary', async (req, res) => {
    const db = readDB();
    const metrics = db.metrics || { fanCount: 67842, crowdDensity: 78, activeIncidents: 3, transportArrivals: 12450 };
    const incidents = db.incidents || [];
    const activeIncDescriptions = incidents
        .filter(i => i.status === 'active' || i.status === 'critical')
        .map(i => `[${i.type} in ${i.zone}]: ${i.summary}`).join("; ");

    if (!GEMINI_API_KEY || GEMINI_API_KEY.startsWith("AQ.Ab8RN6") || GEMINI_API_KEY === "your_gemini_api_key_here") {
        const densityComment = metrics.crowdDensity > 85 
            ? `Crowd density is critical at ${metrics.crowdDensity}% (warning: Zone G/E bottlenecks).`
            : `Crowd density is stable at ${metrics.crowdDensity}%. Flow is smooth.`;
            
        const incidentComment = incidents.filter(i => i.status === 'active').length > 0
            ? `Security team actively resolving ${incidents.filter(i => i.status === 'active').length} incident(s), including ${incidents[0].type} at ${incidents[0].zone}.`
            : "No active security incidents in the concourses.";

        const summaryHTML = `
            <p>⚽ <span class="ai-highlight">AURA Command Summary (Simulated AI)</span> — Currently <span class="ai-highlight">${metrics.fanCount.toLocaleString()} fans</span> in the stadium.</p>
            <p>📊 ${densityComment} Concourse operations running at normal margins.</p>
            <p>⚠️ ${incidentComment} Transport arrivals at Meadowlands are on schedule with <span class="ai-highlight">${metrics.transportArrivals.toLocaleString()} arrivals</span>.</p>
        `;
        return res.json({ summary: summaryHTML, simulated: true });
    }

    try {
        const sysInstruction = getSystemPrompt("ops_copilot_summarizer") || "You are the Operations Summarizer. Convert security alerts and crowdsensing metrics into actionable 1-sentence bulletins for the stadium manager.";
        const apiURL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`;
        
        const payload = {
            contents: [{
                role: "user",
                parts: [{
                    text: `System Instructions: ${sysInstruction}\n\nCurrent Stadium State:\n- Fan Count: ${metrics.fanCount}\n- General Crowd Density: ${metrics.crowdDensity}%\n- Active Incidents Count: ${metrics.activeIncidents}\n- Public Transport Arrivals: ${metrics.transportArrivals}\n- Active Incident Details: ${activeIncDescriptions || 'None'}\n\nFormat your output as three concise, HTML-safe paragraphs. Use '<span class="ai-highlight">' tags to highlight critical metrics or key action areas. Keep the tone professional, operations-focused, and direct.`
                }]
            }],
            generationConfig: { maxOutputTokens: 300, temperature: 0.4 }
        };

        const apiRes = await fetch(apiURL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!apiRes.ok) throw new Error("Gemini API error status " + apiRes.status);
        const result = await apiRes.json();
        const rawText = result.candidates?.[0]?.content?.parts?.[0]?.text || "Operational parameters normal.";
        
        res.json({ summary: rawText, simulated: false });
    } catch (e) {
        console.error("AI Summary failed, using simulated generator:", e.message);
        const summaryHTML = `
            <p>⚽ <span class="ai-highlight">Command Summary</span> — Currently <span class="ai-highlight">${metrics.fanCount.toLocaleString()} fans</span> inside MetLife.</p>
            <p>📊 Crowd density is currently <span class="ai-highlight">${metrics.crowdDensity}%</span>. Transport flows are smooth.</p>
            <p>🚨 Action: Security team dispatched to active alerts. Monitoring zones for post-goal outflow bottlenecks.</p>
        `;
        res.json({ summary: summaryHTML, simulated: true, error: e.message });
    }
});

// ── Chat/RAG Service Endpoints ──

// ── In-Memory KB Cache ──
let _cachedKB = null;

// Local RAG Context Retrieval Engine (KB cached in memory)
function retrieveContext(query) {
    try {
        // Load KB into memory on first call
        if (!_cachedKB) {
            if (!fs.existsSync(KB_PATH)) {
                console.warn("Knowledge base file does not exist at:", KB_PATH);
                return [];
            }
            const raw = fs.readFileSync(KB_PATH, 'utf8');
            _cachedKB = JSON.parse(raw);
        }
        const docs = _cachedKB.documents || [];
        
        const tokens = query.toLowerCase()
            .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, "")
            .split(/\s+/)
            .filter(t => t.length > 2);

        if (tokens.length === 0) return [];

        const scoredDocs = docs.map(doc => {
            let score = 0;
            
            doc.tags.forEach(tag => {
                const lowerTag = tag.toLowerCase();
                if (tokens.includes(lowerTag) || query.toLowerCase().includes(lowerTag)) {
                    score += 5;
                }
            });

            const contentLower = doc.content.toLowerCase();
            tokens.forEach(token => {
                if (contentLower.includes(token)) {
                    score += 1;
                }
            });

            return { doc, score };
        });

        return scoredDocs
            .filter(item => item.score > 0)
            .sort((a, b) => b.score - a.score)
            .map(item => item.doc);
    } catch (e) {
        console.error("Error retrieving context from KB:", e);
        return [];
    }
}

function getSimulatedRAGResponse(query) {
    const matches = retrieveContext(query);
    if (matches.length > 0) {
        const topMatch = matches[0];
        return `🤖 **AURA (Offline Simulator)**\n\nDirect info from stadium files: **${topMatch.title}**\n\n${topMatch.content}\n\n*💡 Running in offline RAG simulator. Set your GEMINI_API_KEY in .env for full live conversational responses!*`;
    }
    
    return `🤖 **AURA (Offline Simulator)**\n\nI couldn't find a direct match in the stadium database for your question. As your assistant, I can help you find seating zones, concessions, restrooms, exits, transit (metro/shuttles), accessibility details, and match info.\n\nTry asking: *"where is section 204?"*, *"is there halal food?"*, *"nearest restroom"*, or *"how to get to the metro?"*`;
}

app.post('/api/chat', async (req, res) => {
    const { query } = req.body;
    if (!query) return res.status(400).json({ error: "Missing query parameter" });

    const matchedDocs = retrieveContext(query);
    const topMatches = matchedDocs.slice(0, 2);

    if (!GEMINI_API_KEY || GEMINI_API_KEY.startsWith("AQ.Ab8RN6") || GEMINI_API_KEY === "your_gemini_api_key_here") {
        console.log("Using local offline RAG matching for query:", query);
        const responseText = getSimulatedRAGResponse(query);
        return res.json({ response: responseText, simulated: true, sources: topMatches.map(d => d.title) });
    }

    try {
        const baseSysPrompt = getSystemPrompt("general_stadium_assistant");
        let promptWithContext = baseSysPrompt;
        if (topMatches.length > 0) {
            const contextStr = topMatches.map(doc => `[Document: ${doc.title}]\n${doc.content}`).join("\n\n");
            promptWithContext += `\n\nYou MUST ground your answer strictly in the following retrieved stadium files. If the files do not contain the answer, politely tell the user you don't know rather than hallucinating details.\n\nSTADIUM CONTEXT FILES:\n${contextStr}`;
        }

        const apiURL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`;
        
        const payload = {
            contents: [
                {
                    role: "user",
                    parts: [
                        { text: `System Instructions: ${promptWithContext}\n\nUser Query: ${query}` }
                    ]
                }
            ],
            generationConfig: {
                maxOutputTokens: 500,
                temperature: 0.2
            }
        };

        const apiRes = await fetch(apiURL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!apiRes.ok) {
            const errBody = await apiRes.text();
            throw new Error(`Gemini API error status ${apiRes.status}: ${errBody}`);
        }
        
        const result = await apiRes.json();
        const responseText = result.candidates?.[0]?.content?.parts?.[0]?.text || "I'm sorry, I could not generate a response.";
        res.json({ response: responseText, simulated: false, sources: topMatches.map(d => d.title) });
    } catch (e) {
        console.error("AI Chat failed, using simulated generator:", e.message);
        const responseText = getSimulatedRAGResponse(query);
        res.json({ response: responseText, simulated: true, sources: topMatches.map(d => d.title), error: e.message });
    }
});

// Start server if run directly (for local testing/standalone execution)
if (require.main === module) {
    const PORT = process.env.PORT || 8000;
    app.listen(PORT, () => {
        console.log(`Unified AURA Backend listening on port ${PORT}`);
    });
}

module.exports = app;
