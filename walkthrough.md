# Walkthrough — Quality, Security, and Accessibility Audit Improvements

This walkthrough details the improvements applied across the entire AURA platform code to elevate its code quality, security standards, and accessibility conformance.

---

## 🛠️ Complete Summary of Improvements

### 1. Consolidated Frontend API Configuration (Code Quality)
* **Files Modified**: 
  * [config.js](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/frontend/web-portal/js/config.js#L200) (Centralized config)
  * [auth.js](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/frontend/web-portal/js/auth.js#L5)
  * [ChatView.js](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/frontend/web-portal/js/views/ChatView.js#L5)
  * [DashboardView.js](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/frontend/web-portal/js/views/DashboardView.js#L7)
  * [OperationsView.js](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/frontend/web-portal/js/views/OperationsView.js#L6)
* **Changes**: Consolidated the duplicated `BACKEND_URL` fallback mapping into a single exported variable inside `config.js` and imported it across all views. This simplifies domain config changes.

---

### 🔑 2. Secure Cryptographic Password Hashing (Security)
* **Files Modified**:
  * [package.json](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/package.json#L26) (Dependencies)
  * [index.js](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/backend/auth-service/index.js#L6) (Auth Service)
  * [index.js](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/backend/user-service/index.js#L7) (User Service)
  * [index.js](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/api/index.js#L9) (Vercel Serverless Unified API)
* **Changes**:
  * Added the `"bcryptjs": "^2.4.3"` package.
  * Replaced plain-text authentication in local microservices and serverless Vercel endpoints with bcrypt hashing and validation checking.
  * Added **Automatic Password Migration**: On boot, the server checks all records in `data/db.json`. Any raw plain-text password (like `password123` or `dsnkhdsds`) is automatically cryptographically hashed and saved back to the database.

---

### 🛡️ 3. Tightened Domain CORS Origins (Security)
* **Files Modified**:
  * [index.js](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/backend/api-gateway/index.js#L15)
  * [index.js](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/backend/auth-service/index.js#L15)
  * [index.js](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/backend/user-service/index.js#L14)
  * [index.js](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/api/index.js#L11)
* **Changes**: Replaced wide-open CORS rules (`app.use(cors())`) with secure origin validation checks. The API gateway and endpoints now only permit traffic originating from:
  * Local addresses (`localhost`, `127.0.0.1`, local LAN subnet IPs).
  * Vercel domains (`*.vercel.app` preview/production links).
  * Requests without Origin headers (e.g. Server-to-server or script requests).

---

### ♿ 4. SVG Map Keyboard & Screen Reader Integration (Accessibility)
* **Files Modified**:
  * [index.html](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/frontend/web-portal/index.html#L368) (Markup)
  * [NavigatorView.js](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/frontend/web-portal/js/views/NavigatorView.js#L20) (Map Controllers)
  * [navigator.css](file:///c:/Users/dhake/OneDrive/Apps/Desktop/FIFA%202/frontend/web-portal/css/views/navigator.css#L127) (Styles)
* **Changes**:
  * Injected `tabindex="0"` and `role="button"` on all stadium zone SVG path elements to enable full keyboard tab navigation.
  * Registered `focus` and `blur` listeners to display the density tooltips directly above the focused zone when navigation with `Tab` is used.
  * Registered `keydown` listeners so keyboard users can press `Enter` or `Space` on a focused zone to highlight and log details via dynamic toast alerts.
  * Configured dynamic `aria-label` updates on zones (e.g. *"Zone B. Crowd density 82%. Status High."*) that adapt in real time to crowd sensors, keeping screen readers fully synced with dynamic visuals.
  * Added styling in `navigator.css` to show a clean focus highlight border (`stroke: var(--accent-cyan)`) when interactive map zones are selected.

---

## 🚀 Verification and Staging

### 1. Local Dependencies Setup
Run this command in your project root to fetch the newly added `bcryptjs` library:
```powershell
npm install
```

### 2. Auto-Deployment to GitHub & Vercel
Run your push controller script to commit all changes and upload them. Vercel will automatically fetch the new dependencies, build, and deploy:
```powershell
.\push_repo.ps1
```
