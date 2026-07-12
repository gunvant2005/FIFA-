/* =============================================
   AURA – Gemini GenAI Chat Microservice
   Binds to port 8008. Uses Gemini Developer API with RAG context.
   ============================================= */

const express = require('express');
const fs = require('fs');
const path = require('path');
const { createCorsMiddleware } = require('../shared/cors');
const app = express();
const PORT = process.env.PORT || 8008;

// Load dotenv to read .env config
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const SYSTEM_PROMPTS_PATH = path.join(__dirname, '../../ai-services/genai-chat/prompt_templates/system_prompts.json');
const KB_PATH = path.join(__dirname, '../../data/stadium_kb.json');

// Restrict CORS to local development and Vercel staging/production domains
app.use(createCorsMiddleware());
app.use(express.json());

// ── In-Memory Caches (avoid disk reads on every request) ──
let _cachedKB = null;
let _cachedSystemPrompt = null;

// Load System Prompt Config (cached after first read)
function getSystemPrompt() {
    if (_cachedSystemPrompt !== null) return _cachedSystemPrompt;
    try {
        const raw = fs.readFileSync(SYSTEM_PROMPTS_PATH, 'utf8');
        const prompts = JSON.parse(raw);
        _cachedSystemPrompt = prompts.general_stadium_assistant || "";
        return _cachedSystemPrompt;
    } catch (e) {
        _cachedSystemPrompt = "You are AURA, the AI Unified Real-time Assistant for the FIFA World Cup 2026. Provide fans, staff, and volunteers with helpful, accurate information.";
        return _cachedSystemPrompt;
    }
}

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
        
        // Clean query into tokens
        const tokens = query.toLowerCase()
            .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, "")
            .split(/\s+/)
            .filter(t => t.length > 2); // filter short words

        if (tokens.length === 0) return [];

        const scoredDocs = docs.map(doc => {
            let score = 0;
            
            // Tag matches (weight 5)
            doc.tags.forEach(tag => {
                const lowerTag = tag.toLowerCase();
                if (tokens.includes(lowerTag) || query.toLowerCase().includes(lowerTag)) {
                    score += 5;
                }
            });

            // Content word overlap matches (weight 1)
            const contentLower = doc.content.toLowerCase();
            tokens.forEach(token => {
                if (contentLower.includes(token)) {
                    score += 1;
                }
            });

            return { doc, score };
        });

        // Filter out zero-score docs and sort descending
        return scoredDocs
            .filter(item => item.score > 0)
            .sort((a, b) => b.score - a.score)
            .map(item => item.doc);
    } catch (e) {
        console.error("Error retrieving context from KB:", e);
        return [];
    }
}

// Fallback response helper when offline/simulated
function getSimulatedRAGResponse(query) {
    const matches = retrieveContext(query);
    if (matches.length > 0) {
        const topMatch = matches[0];
        return `🤖 **AURA (Offline Simulator)**\n\nDirect info from stadium files: **${topMatch.title}**\n\n${topMatch.content}\n\n*💡 Running in offline RAG simulator. Set your GEMINI_API_KEY in .env for full live conversational responses!*`;
    }
    
    return `🤖 **AURA (Offline Simulator)**\n\nI couldn't find a direct match in the stadium database for your question. As your assistant, I can help you find seating zones, concessions, restrooms, exits, transit (metro/shuttles), accessibility details, and match info.\n\nTry asking: *"where is section 204?"*, *"is there halal food?"*, *"nearest restroom"*, or *"how to get to the metro?"*`;
}

app.get('/health', (req, res) => {
    res.json({ service: 'chat-service', status: 'UP', hasApiKey: !!GEMINI_API_KEY, timestamp: new Date() });
});

app.post('/chat', async (req, res) => {
    const { query } = req.body;
    if (!query) return res.status(400).json({ error: "Missing query parameter" });

    // Retrieve relevant context chunks using our local matching engine
    const matchedDocs = retrieveContext(query);
    const topMatches = matchedDocs.slice(0, 2); // Use top 2 matched document chunks

    // Simulated RAG fallback if Gemini Key is missing or invalid
    if (!GEMINI_API_KEY || GEMINI_API_KEY.startsWith("AQ.Ab8RN6")) {
        console.log("Using local offline RAG matching for query:", query);
        const responseText = getSimulatedRAGResponse(query);
        return res.json({ response: responseText, simulated: true, sources: topMatches.map(d => d.title) });
    }

    try {
        const baseSysPrompt = getSystemPrompt();
        
        // Construct grounded system instructions with RAG context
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
                temperature: 0.2 // low temp for accurate grounding
            }
        };

        const apiRes = await fetch(apiURL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!apiRes.ok) {
            const errBody = await apiRes.text();
            throw new Error(`Gemini API error ${apiRes.status}: ${errBody}`);
        }

        const data = await apiRes.json();
        const aiText = data.candidates?.[0]?.content?.parts?.[0]?.text || "I'm having trouble processing that right now. Let me know if there's anything else I can help you with!";
        
        res.json({ response: aiText, simulated: false, sources: topMatches.map(d => d.title) });

    } catch (e) {
        console.error("Gemini GenAI Connection failed:", e.message);
        res.json({ response: getSimulatedRAGResponse(query) + `\n\n*(Error connecting to Gemini: ${e.message})*`, simulated: true, error: e.message });
    }
});

app.listen(PORT, () => {
    console.log(`Chat Service running on port ${PORT}`);
});
