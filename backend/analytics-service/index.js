/* =============================================
   AURA – Analytics & Safety Operations Microservice
   Handles metrics, incidents, and broadcasts with file persistence
   Includes dynamic GenAI summaries and operational recommendations.
   ============================================= */

const express = require('express');
const fs = require('fs');
const path = require('path');
const { createCorsMiddleware } = require('../shared/cors');
const app = express();
const PORT = process.env.PORT || 8006;

// Load dotenv to read .env config
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const DB_PATH = path.join(__dirname, '../../data/db.json');
const SYSTEM_PROMPTS_PATH = path.join(__dirname, '../../ai-services/genai-chat/prompt_templates/system_prompts.json');

// Restrict CORS to local development and Vercel staging/production domains
app.use(createCorsMiddleware());
app.use(express.json());

// ── In-Memory Cache for system prompts ──
let _cachedPrompts = null;

// ── Debounced metrics write (avoids disk write on every poll) ──
let _metricsWriteTimer = null;
function debouncedWriteDB(data) {
    if (_metricsWriteTimer) clearTimeout(_metricsWriteTimer);
    _metricsWriteTimer = setTimeout(() => writeDB(data), 30000);
}

// Helper: read db
function readDB() {
    try {
        const raw = fs.readFileSync(DB_PATH, 'utf8');
        return JSON.parse(raw);
    } catch (e) {
        console.error("Error reading database", e);
        return {};
    }
}

// Helper: write db
function writeDB(data) {
    try {
        fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf8');
    } catch (e) {
        console.error("Error writing database", e);
    }
}

// Load System Prompt Config (cached after first read)
function getSystemPrompt(role) {
    if (!_cachedPrompts) {
        try {
            const raw = fs.readFileSync(SYSTEM_PROMPTS_PATH, 'utf8');
            _cachedPrompts = JSON.parse(raw);
        } catch (e) {
            _cachedPrompts = {};
        }
    }
    return _cachedPrompts[role] || "";
}

app.get('/health', (req, res) => {
    res.json({ service: 'analytics-service', status: 'UP', timestamp: new Date() });
});

// GET Metrics (polling view updates)
app.get('/metrics', (req, res) => {
    const db = readDB();
    
    // Simulate real-time slight shifts in metrics
    let metrics = db.metrics || { fanCount: 67842, crowdDensity: 78, activeIncidents: 3, transportArrivals: 12450 };
    metrics.fanCount += Math.round((Math.random() - 0.3) * 15);
    metrics.crowdDensity = Math.max(40, Math.min(98, metrics.crowdDensity + Math.round((Math.random() - 0.5) * 2)));
    metrics.transportArrivals += Math.round(Math.random() * 20);
    
    db.metrics = metrics;
    debouncedWriteDB(db); // Debounced: writes to disk at most every 30 seconds

    res.json(metrics);
});

// GET Active Incidents
app.get('/incidents', (req, res) => {
    const db = readDB();
    res.json(db.incidents || []);
});

// POST New Incident
app.post('/incidents', (req, res) => {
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

// POST Broadcast message
app.post('/broadcast', (req, res) => {
    const { target, message } = req.body;
    if (!target || !message) {
        return res.status(400).json({ error: "Missing required fields: target, message" });
    }
    console.log(`[BROADCAST TO ${target.toUpperCase()}]: ${message}`);
    res.json({ success: true, timestamp: new Date() });
});

// GET Live AI Match/Stadium Summary (GenAI Endpoint)
app.get('/metrics/summary', async (req, res) => {
    const db = readDB();
    const metrics = db.metrics || { fanCount: 67842, crowdDensity: 78, activeIncidents: 3, transportArrivals: 12450 };
    const incidents = db.incidents || [];
    const activeIncDescriptions = incidents
        .filter(i => i.status === 'active' || i.status === 'critical')
        .map(i => `[${i.type} in ${i.zone}]: ${i.summary}`).join("; ");

    // Check if Gemini API key exists
    if (!GEMINI_API_KEY || GEMINI_API_KEY.startsWith("AQ.Ab8RN6")) {
        // Smart rule-based dynamic generator (Simulated Mode)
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
        // Fallback to rules-based summary
        const summaryHTML = `
            <p>⚽ <span class="ai-highlight">Command Summary</span> — Currently <span class="ai-highlight">${metrics.fanCount.toLocaleString()} fans</span> inside MetLife.</p>
            <p>📊 Crowd density is currently <span class="ai-highlight">${metrics.crowdDensity}%</span>. Transport flows are smooth.</p>
            <p>🚨 Action: Security team dispatched to active alerts. Monitoring zones for post-goal outflow bottlenecks.</p>
        `;
        res.json({ summary: summaryHTML, simulated: true, error: e.message });
    }
});

// GET Smart Operational Recommendations (GenAI Endpoint)
app.get('/operations/recommendations', async (req, res) => {
    const db = readDB();
    const metrics = db.metrics || { fanCount: 67842, crowdDensity: 78, activeIncidents: 3, transportArrivals: 12450 };
    
    // Simulate current temperatures or zone status
    const currentTemp = 28;
    const resources = db.resources || [];
    
    if (!GEMINI_API_KEY || GEMINI_API_KEY.startsWith("AQ.Ab8RN6")) {
        // Smart rule-based dynamic recommendation generator
        const recommendations = [];
        
        // Crowd recommendation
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
        
        // Sustainability recommendation
        if (metrics.crowdDensity < 85) {
            recommendations.push({
                icon: '💡',
                title: 'Concourse Low-Occupancy Dimming',
                desc: 'Lower concourse zones show low occupancy. Dimming lights by 30% in Zones D and H would conserve energy.',
                impact: 'Save 180 kWh'
            });
        }
        
        // Temperature recommendation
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
        
        // Clean JSON text if code block wrapper is accidentally added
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
        // Fallback
        const recommendations = [
            { icon: '💡', title: 'Dim Zone D Lights', desc: 'Zone D is at 45% density. Reducing lighting by 30% would save 180 kWh with no fan impact.', impact: 'Save 180 kWh' },
            { icon: '❄️', title: 'HVAC Optimization', desc: 'AI recommends reducing cooling in Zones A, H, J by 20% due to stable evening temperatures.', impact: 'Save 240 kWh' },
            { icon: '🚧', title: 'Reroute Zone G Fans', desc: 'Zone G is experiencing high density. Open auxiliary corridor 3 to balance concourse crowd distribution.', impact: 'Reduce density 15%' }
        ];
        res.json({ recommendations, simulated: true, error: e.message });
    }
});

app.listen(PORT, () => {
    console.log(`Analytics & Operations Service running on port ${PORT}`);
});
