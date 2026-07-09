# AURA – AI Unified Real-time Assistant | FIFA World Cup 2026

A unified, GenAI-powered smart stadium platform designed to optimize stadium operations, enhance the fan experience, coordinate staff deployments, and manage transport/sustainability metrics in real-time at MetLife Stadium during the FIFA World Cup 2026.

## 🎯 Chosen Vertical
**Smart Stadium Operations & Tournament Fan Experience**
AURA bridges the gap between stadium organizers, venue staff, and fans. By leveraging Generative AI, it addresses major tournament challenges including multi-lingual assistance, concourse crowd management, event analytics, security deployments, transit rerouting, and smart-grid energy conservation.

---

## 🏗️ System Architecture & Logic

```
   ┌────────────────────────────────────────────────────────┐
   │                  React/Vanilla Web Portal              │
   │    (Command Center, RAG Chat, Operations, Sustainability) │
   └───────────────────────────┬────────────────────────────┘
                               │ JSON / HTTP
                               ▼
   ┌────────────────────────────────────────────────────────┐
   │             API Gateway (Port 8000)                    │
   │    - JWT Verification & Role-Based Access Control      │
   └───────────┬───────────────┼────────────────┬───────────┘
               │               │                │
               ▼               ▼                ▼
        Auth Service      Analytics/Ops     Chat Service
        (Port 8001)       (Port 8006)       (Port 8008)
             │                 │                │
             ▼                 ▼                ▼
        [ db.json ]       [ db.json ]     [ stadium_kb.json ]
        (RBAC Users)      (Incidents)     (RAG Database)
```

### 1. GenAI Features & Integrations
*   **Context-Grounded Fan Chat (RAG)**: A local keyword-overlap engine parses user queries and retrieves matching entries from `stadium_kb.json` (grounding the assistant in concessions, gates, transit routes, and wheelchair paths). This matches the query against tags and word frequencies, creating a system context prefix before calling the Gemini API (`gemini-1.5-flash`).
*   **Dynamic Command Center Summary**: The backend Analytics service pools real-time metrics (occupancy, traffic delay, incident logs) and prompts Gemini (`ops_copilot_summarizer`) to compile a bulleted HTML-safe bulletin for the operations dashboard.
*   **Ops Copilot Optimization Advice**: Real-time crowd bottlenecks and temperatures are fed to Gemini (`sustainability_advisor`) to generate on-the-fly crowd routing recommendations, HVAC load balancing, and concourse lighting reductions.

### 2. Microservice Topology
*   **API Gateway (Port 8000)**: Serves as the entryway, executing authentication checks on restricted security feeds and forwarding queries.
*   **Auth Service (Port 8001)**: Generates signed JSON Web Tokens (JWT) for the `stadium_manager` role valid for 24 hours.
*   **Analytics & Operations (Port 8006)**: Manages incident logging, broadcasts, dynamic AI operations suggestions, and stadium KPIs.
*   **Gemini Chat (Port 8008)**: Manages the local RAG retriever and queries the Gemini Developer API.

### 3. Frontend Architecture (Reactivity & Performance)
*   **State Store (`js/state.js`)**: A reactive subscriber-pattern store triggers micro-component redraws only when their specific observed state keys modify, preventing full-screen updates.
*   **Event Bus (`js/eventBus.js`)**: Decouples views by using pub/sub events for screen navigation and broadcast prompts.
*   **HiDPI Canvas Engine (`js/charts/`)**: Modular area, bar, and gauge charting components execute dynamic canvas scaling based on target device pixel ratios.
*   **Offline Resiliency Mode**: If the local servers are offline, or if `GEMINI_API_KEY` is not provided, the frontend and backend fail over to client-side templates and local offline RAG matches.

---

## 🔒 Security Architecture
*   **Defense-in-Depth**: Sensitive feeds like incident logs and broadcasting controls are secured behind the Gateway using JWT bearer verification (`Bearer <token>`).
*   **Access Control**: A lock overlay restricts the Operations view unless the staff logs in using valid credentials (e.g. `admin` / `password123`).
*   **Environment Exclusions**: Credentials and JWT secrets are stored in `.env` and kept out of Git tracking via `.gitignore`.
*   **CORS Safeguards**: Microservices use `cors()` configurations to block unauthorized cross-site requests.

---

## ♿ Accessibility Integrations (WCAG Aligned)
*   **Semantic Layouts**: Main views are demarcated with proper `<nav>`, `<main>`, `<header>`, and `<section>` structures for screen reader compatibility.
*   **Voice-to-Text Dictation**: Uses the Web Speech Recognition API (`webkitSpeechRecognition`) to support hands-free operations and assistance.
*   **Aesthetics and Contrast**: Implements a glassmorphism dark color scheme paired with high-contrast electric accents, satisfying visual reading parameters.
*   **Cognitive Aids**: The Chat Assistant renders complex seating directions in structured, numbered checklists, making them clear and easy to follow.

---

## 🚀 How to Run the Solution

### Prerequisites
*   Node.js (v18+)

### 1. Configure Environment variables
Ensure you have a `.env` file at the root. Set your Gemini API key:
```env
JWT_SECRET=wc-2026-aura-super-secret-key
GEMINI_API_KEY=your_gemini_api_key_here
```
*(If the key is left empty, AURA runs in **Offline RAG Simulator Mode**, grounding all chat searches and dashboard reports in the local database seeds.)*

### 2. Install Dependencies
Install packages at the root directory:
```bash
npm install
```

### 3. Launch Services
Run the backend process manager to spawn all 4 microservices:
```bash
npm run backend
```

### 4. Run Frontend
Launch the web server to host the portal:
```bash
npm run dev
```
Open the provided URL (typically `http://localhost:3000` or `http://localhost:5000`) in your web browser.

---

## 🧪 Testing and Validation
Run the unit test suite to validate the database seeds, RAG matching mechanics, and JWT verification:
```bash
npm run test
```

---

## 📝 Assumptions Made
1.  **Network Architecture**: All microservices run locally on `localhost` during development, utilizing the gateway for port mapping.
2.  **Speech Support**: The speech dictation feature assumes the browser supports standard SpeechRecognition bindings.
3.  **Metrics Drift**: Stadium KPI values (fan count, density) drift slightly over time to simulate a live match.
