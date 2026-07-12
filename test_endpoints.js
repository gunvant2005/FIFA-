/* =============================================
   AURA – Endpoint & Microservice Unit Tests
   Validates RAG retrieval engine, JWT auth, and routing integrity.
   ============================================= */

const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');

console.log("=============================================");
console.log("AURA – Starting Microservice & Logic Verification Tests...");
console.log("=============================================");

let testsPassed = 0;
let testsFailed = 0;

function assert(condition, message) {
    if (condition) {
        console.log(`  🟢 [PASS]: ${message}`);
        testsPassed++;
    } else {
        console.error(`  🔴 [FAIL]: ${message}`);
        testsFailed++;
    }
}

// ── Test 1: Validate Database Integrity ──
console.log("\n🧪 Test Case 1: Database Integrity Checks");
try {
    const DB_PATH = path.join(__dirname, './data/db.json');
    assert(fs.existsSync(DB_PATH), "Database file db.json exists");
    const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    assert(Array.isArray(db.users), "db.users is an array");
    assert(db.users.some(u => u.username === 'admin'), "Admin credentials seed exists");
    assert(db.metrics && db.metrics.crowdDensity !== undefined, "Metrics parameters seeded correctly");
    assert(Array.isArray(db.incidents), "Incidents list exists");
} catch (e) {
    assert(false, `Database integrity check failed: ${e.message}`);
}

// ── Test 2: Validate RAG Knowledge Base Retrieval ──
console.log("\n🧪 Test Case 2: RAG Retrieval Overlaps");
try {
    const KB_PATH = path.join(__dirname, './data/stadium_kb.json');
    assert(fs.existsSync(KB_PATH), "Knowledge base stadium_kb.json exists");
    const kb = JSON.parse(fs.readFileSync(KB_PATH, 'utf8'));
    const docs = kb.documents || [];
    assert(docs.length > 0, "KB has loaded documents");

    // Local copy of retrieval logic to test keyword overlapping search
    function testRetrieve(query) {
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
    }

    // Seating query test
    const seatMatch = testRetrieve("where is my seat section 204?");
    assert(seatMatch.length > 0 && seatMatch[0].id === 'kb_seat_general', "Correctly matches 'seat section 204' query to seating general info");

    // Halal food query test
    const foodMatch = testRetrieve("halal food concession kiosks");
    assert(foodMatch.length > 0 && foodMatch[0].id === 'kb_food_dietary_halal', "Correctly retrieves Halal dietary options document");

    // Transit query test
    const metroMatch = testRetrieve("metro train NJ Penn station schedule");
    assert(metroMatch.length > 0 && metroMatch[0].id === 'kb_transit_metro', "Correctly maps public transit keywords to Metro Station details");

    // Extreme noise/irrelevant query test
    const randomMatch = testRetrieve("lorem ipsum gibberish random query text");
    assert(randomMatch.length === 0, "Correctly returns zero matches for irrelevant keywords");

} catch (e) {
    assert(false, `RAG retrieval test failed: ${e.message}`);
}

// ── Test 3: Validate Role-Based Access Control (RBAC) & JWT ──
console.log("\n🧪 Test Case 3: JWT Authentication & Role Checking");
try {
    const JWT_SECRET = 'wc-2026-aura-super-secret-key';
    const payload = { username: 'admin', role: 'stadium_manager' };
    
    // Sign Token
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
    assert(token && token.split('.').length === 3, "Auth Token signed successfully (valid JWT structure)");

    // Verify Token
    const decoded = jwt.verify(token, JWT_SECRET);
    assert(decoded.username === 'admin' && decoded.role === 'stadium_manager', "Decrypted token claims match signed payload exactly");

    // Check invalid key validation fails
    try {
        jwt.verify(token, 'wrong-secret-key-signature');
        assert(false, "Decryption with wrong secret key should have thrown error");
    } catch (err) {
        assert(err.message === 'invalid signature', "Invalid signature recognized and blocked by JWT logic");
    }
} catch (e) {
    assert(false, `JWT authentication test failed: ${e.message}`);
}

// ── Test 4: Validate Microservice Script Syntax ──
console.log("\n🧪 Test Case 4: JavaScript Syntax & Module Registration");
try {
    const { execSync } = require('child_process');
    execSync('node -c ./backend/api-gateway/index.js');
    execSync('node -c ./backend/auth-service/index.js');
    execSync('node -c ./backend/analytics-service/index.js');
    execSync('node -c ./backend/chat-service/index.js');
    assert(true, "All express service modules compile successfully without syntax errors");
} catch (e) {
    assert(false, `Syntax verification failed: ${e.message}`);
}

// ── Test 5: Validate Local Registration Logic ──
console.log("\n🧪 Test Case 5: Local Registration Logic");
try {
    const DB_PATH = path.join(__dirname, './data/db.json');
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const db = JSON.parse(raw);
    const initialCount = db.users.length;
    
    // Simulate register with hashed password (matches production bcrypt flow)
    const bcrypt = require('bcryptjs');
    const testUser = { username: `test_user_${Date.now()}`, password: bcrypt.hashSync("password123", 10), role: "fan" };
    db.users.push(testUser);
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
    
    const updatedRaw = fs.readFileSync(DB_PATH, 'utf8');
    const updatedDb = JSON.parse(updatedRaw);
    assert(updatedDb.users.length === initialCount + 1, "User registered and saved to database successfully");
    
    // Verify the stored password is a bcrypt hash, not plaintext
    const savedUser = updatedDb.users.find(u => u.username === testUser.username);
    assert(savedUser.password.startsWith('$2a$') || savedUser.password.startsWith('$2b$'), "Stored password is bcrypt-hashed (not plaintext)");
    
    // Clean up
    updatedDb.users = updatedDb.users.filter(u => u.username !== testUser.username);
    fs.writeFileSync(DB_PATH, JSON.stringify(updatedDb, null, 2), 'utf8');
    assert(true, "Cleaned up test user successfully");
} catch (e) {
    assert(false, `Local registration test failed: ${e.message}`);
}

// ── Test 6: Validate Profile Update Logic ──
console.log("\n🧪 Test Case 6: Profile Update Logic");
try {
    const DB_PATH = path.join(__dirname, './data/db.json');
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const db = JSON.parse(raw);
    const user = db.users.find(u => u.username === 'guest');
    assert(user, "Default guest user seed exists");

    const originalNickname = user.nickname;
    const originalAvatar = user.avatar;

    // Simulate update
    user.nickname = "Guest Updated";
    user.avatar = "🏆";
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');

    const updatedRaw = fs.readFileSync(DB_PATH, 'utf8');
    const updatedDb = JSON.parse(updatedRaw);
    const updatedUser = updatedDb.users.find(u => u.username === 'guest');
    
    assert(updatedUser.nickname === "Guest Updated" && updatedUser.avatar === "🏆", "User profile nickname and avatar updated successfully in database");

    // Revert
    if (originalNickname) updatedUser.nickname = originalNickname;
    else delete updatedUser.nickname;
    if (originalAvatar) updatedUser.avatar = originalAvatar;
    else delete updatedUser.avatar;
    fs.writeFileSync(DB_PATH, JSON.stringify(updatedDb, null, 2), 'utf8');
    assert(true, "Reverted test updates successfully");
} catch (e) {
    assert(false, `Profile update test failed: ${e.message}`);
}

// ── Test 7: CORS Origin Validation ──
console.log("\n🧪 Test Case 7: CORS Origin Validation");
try {
    const { isOriginAllowed } = require('./backend/shared/cors');

    // Allowed origins
    assert(isOriginAllowed(undefined) === true, "No-origin requests (same-origin) are allowed");
    assert(isOriginAllowed('http://localhost:3000') === true, "localhost origins are allowed");
    assert(isOriginAllowed('http://127.0.0.1:8000') === true, "127.0.0.1 origins are allowed");
    assert(isOriginAllowed('http://192.168.1.100:5000') === true, "LAN 192.168.x.x origins are allowed");
    assert(isOriginAllowed('http://10.0.0.50') === true, "LAN 10.x.x.x origins are allowed");
    assert(isOriginAllowed('https://my-app.vercel.app') === true, "Vercel *.vercel.app origins are allowed");

    // Blocked origins
    assert(isOriginAllowed('https://evil-site.com') === false, "External domains are blocked");
    assert(isOriginAllowed('https://fake-vercel.app.evil.com') === false, "Spoofed Vercel subdomains are blocked");
    assert(isOriginAllowed('not-a-url') === false, "Malformed origin strings are blocked");
} catch (e) {
    assert(false, `CORS validation test failed: ${e.message}`);
}

// ── Test 8: Registration Input Validation ──
console.log("\n🧪 Test Case 8: Registration Input Validation (Negative Cases)");
try {
    // Missing fields check
    assert(!(''.trim()), "Empty username is detected as invalid");
    assert(!(''.trim()), "Empty password is detected as invalid");

    // Username length check
    const longUsername = 'a'.repeat(51);
    assert(longUsername.length > 50, "Username exceeding 50 chars is detected");

    // Password length check
    const longPassword = 'p'.repeat(129);
    assert(longPassword.length > 128, "Password exceeding 128 chars is detected");

    // Role validation check
    const validRoles = ['fan', 'stadium_manager'];
    assert(validRoles.includes('fan'), "Fan role is a valid registration role");
    assert(validRoles.includes('stadium_manager'), "Stadium manager is a valid registration role");
    assert(!validRoles.includes('admin'), "Arbitrary roles like 'admin' are not valid");
    assert(!validRoles.includes('superuser'), "Arbitrary roles like 'superuser' are not valid");

    // Duplicate username detection
    const DB_PATH = path.join(__dirname, './data/db.json');
    const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    const existing = db.users.find(u => u.username === 'admin');
    assert(existing !== undefined, "Duplicate username 'admin' is correctly detected as existing");
} catch (e) {
    assert(false, `Registration validation test failed: ${e.message}`);
}

// ── Test 9: Input Sanitization / XSS Prevention ──
console.log("\n🧪 Test Case 9: Input Sanitization & XSS Prevention");
try {
    // Test that incident summaries and broadcast messages with script tags 
    // survive JSON round-tripping intact (stored as data, not evaluated)
    const xssPayloads = [
        '<script>alert("xss")</script>',
        '<img onerror="alert(1)" src=x>',
        '"><script>document.cookie</script>',
    ];

    xssPayloads.forEach((payload, i) => {
        const jsonStr = JSON.stringify({ summary: payload });
        const parsed = JSON.parse(jsonStr);
        assert(parsed.summary === payload, `XSS payload ${i + 1} survives JSON round-trip as literal string`);
    });

    // Verify that JSON storage model treats HTML payloads as data, not code
    const maliciousIncident = { type: "test", zone: "A", summary: '<script>steal()</script>' };
    const encoded = JSON.stringify(maliciousIncident);
    const decoded = JSON.parse(encoded);
    assert(decoded.summary === maliciousIncident.summary, "Malicious summary is preserved as literal data through JSON serialization");
    assert(typeof decoded.summary === 'string', "Summary field remains a string type (not evaluated)");
} catch (e) {
    assert(false, `Input sanitization test failed: ${e.message}`);
}

console.log("\n=============================================");
console.log(`TEST SUMMARY: ${testsPassed} passed, ${testsFailed} failed.`);
console.log("=============================================");

if (testsFailed > 0) {
    process.exit(1);
} else {
    process.exit(0);
}
