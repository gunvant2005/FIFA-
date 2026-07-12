/* =============================================
   AURA – User Authentication Handlers
   Handles Login, registration, role setup, password check, and session state.
   ============================================= */

import { showToast } from './core/notifications.js';
import { BACKEND_URL } from './config.js';

export function initAuth() {
    const authScreen = document.getElementById('auth-screen');
    const appLayout = document.getElementById('app-layout');
    
    const tabLogin = document.getElementById('tab-login');
    const tabRegister = document.getElementById('tab-register');
    
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    
    const loginError = document.getElementById('login-error');
    const registerError = document.getElementById('register-error');
    const registerSuccess = document.getElementById('register-success');
    
    const userAvatar = document.getElementById('user-avatar');

    // ── Password Visibility Toggles ──
    const setupPasswordToggle = (toggleId, inputId) => {
        const toggleBtn = document.getElementById(toggleId);
        const inputField = document.getElementById(inputId);
        if (!toggleBtn || !inputField) return;

        toggleBtn.addEventListener('click', () => {
            const isPass = inputField.type === 'password';
            inputField.type = isPass ? 'text' : 'password';
            toggleBtn.textContent = isPass ? '🔒' : '👁️';
        });
    };
    setupPasswordToggle('login-pass-toggle', 'login-password');
    setupPasswordToggle('register-pass-toggle', 'register-password');

    // ── Staff Passcode Field Toggle ──
    const registerRole = document.getElementById('register-role');
    const staffGroup = document.getElementById('staff-passcode-group');
    registerRole?.addEventListener('change', () => {
        if (registerRole.value === 'stadium_manager') {
            staffGroup.style.display = 'block';
            document.getElementById('staff-passcode').setAttribute('required', 'required');
        } else {
            staffGroup.style.display = 'none';
            document.getElementById('staff-passcode').removeAttribute('required');
        }
    });

    // ── Real-time Password Strength Check ──
    const regPassword = document.getElementById('register-password');
    const checkLength = document.getElementById('check-length');
    const checkNumber = document.getElementById('check-number');
    const regSubmitBtn = document.getElementById('register-submit-btn');

    let isLengthValid = false;
    let isNumberValid = false;

    const checkPasswordStrength = () => {
        const val = regPassword.value;
        
        // 1. Min 6 chars
        isLengthValid = val.length >= 6;
        if (isLengthValid) {
            checkLength.classList.add('valid');
            checkLength.classList.remove('invalid');
            checkLength.textContent = '🟢 Minimum 6 characters';
        } else {
            checkLength.classList.add('invalid');
            checkLength.classList.remove('valid');
            checkLength.textContent = '🔴 Minimum 6 characters';
        }

        // 2. Has number
        isNumberValid = /\d/.test(val);
        if (isNumberValid) {
            checkNumber.classList.add('valid');
            checkNumber.classList.remove('invalid');
            checkNumber.textContent = '🟢 At least 1 number';
        } else {
            checkNumber.classList.add('invalid');
            checkNumber.classList.remove('valid');
            checkNumber.textContent = '🔴 At least 1 number';
        }

        // Disable button if checks fail
        if (isLengthValid && isNumberValid) {
            regSubmitBtn.removeAttribute('disabled');
            regSubmitBtn.style.opacity = '1';
            regSubmitBtn.style.pointerEvents = 'auto';
        } else {
            regSubmitBtn.setAttribute('disabled', 'disabled');
            regSubmitBtn.style.opacity = '0.5';
            regSubmitBtn.style.pointerEvents = 'none';
        }
    };
    regPassword?.addEventListener('input', checkPasswordStrength);
    
    // Initial strength check state
    if (regPassword) checkPasswordStrength();

    // ── Tab Switching ──
    tabLogin?.addEventListener('click', () => {
        tabLogin.classList.add('active');
        tabRegister.classList.remove('active');
        loginForm.classList.add('active');
        registerForm.classList.remove('active');
        loginError.style.display = 'none';
        registerError.style.display = 'none';
        registerSuccess.style.display = 'none';
    });

    tabRegister?.addEventListener('click', () => {
        tabRegister.classList.add('active');
        tabLogin.classList.remove('active');
        registerForm.classList.add('active');
        loginForm.classList.remove('active');
        loginError.style.display = 'none';
        registerError.style.display = 'none';
        registerSuccess.style.display = 'none';
    });

    // ── Login Submit ──
    loginForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        loginError.style.display = 'none';
        
        const username = document.getElementById('login-username').value.trim();
        const password = document.getElementById('login-password').value.trim();
        const submitBtn = document.getElementById('login-submit-btn');

        // Toggle Spinner UI
        const btnText = submitBtn.querySelector('.btn-text');
        const btnSpinner = submitBtn.querySelector('.btn-spinner');
        btnText.style.display = 'none';
        btnSpinner.style.display = 'inline';
        submitBtn.style.pointerEvents = 'none';

        try {
            const res = await fetch(`${BACKEND_URL}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            const contentType = res.headers.get('content-type') || '';
            if (!contentType.includes('application/json')) {
                throw new Error('Server returned an invalid response (non-JSON). Is the backend server running on port 8000?');
            }
            const data = await res.json();

            if (res.ok && data.success) {
                sessionStorage.setItem('aura_user_token', data.token);
                sessionStorage.setItem('aura_user_role', data.role);
                sessionStorage.setItem('aura_user_username', username);
                sessionStorage.setItem('aura_user_nickname', data.nickname || username);
                sessionStorage.setItem('aura_user_avatar', data.avatar || '⚽');
                
                if (data.role === 'stadium_manager' || data.role === 'admin') {
                    sessionStorage.setItem('aura_staff_token', data.token);
                    sessionStorage.setItem('aura_staff_role', data.role);
                }

                showToast('success', 'Authentication Successful', `Welcome to AURA, ${username}.`);
                
                authScreen.style.opacity = '0';
                setTimeout(() => {
                    authScreen.style.display = 'none';
                    appLayout.style.display = 'block';
                }, 300);

                if (userAvatar) {
                    userAvatar.querySelector('span').textContent = data.avatar || '⚽';
                }
            } else {
                throw new Error(data.message || 'Invalid username or password');
            }
        } catch (err) {
            // ── DEMO / OFFLINE SIMULATION FALLBACK ──
            // If the backend services are not running (e.g. during local offline demonstrations),
            // AURA allows fallback access with these predefined developer credentials:
            // - Username: 'admin' / Password: 'password123' (Stadium Manager role)
            // - Username: 'guest' / Password: 'guest123' (General Fan role)
            if ((username === 'admin' && password === 'password123') || (username === 'guest' && password === 'guest123')) {
                const mockRole = username === 'admin' ? 'stadium_manager' : 'fan';
                sessionStorage.setItem('aura_user_token', 'mock-offline-token');
                sessionStorage.setItem('aura_user_role', mockRole);
                sessionStorage.setItem('aura_user_username', username);
                sessionStorage.setItem('aura_user_nickname', username === 'admin' ? 'Stadium Admin' : 'Guest Fan');
                sessionStorage.setItem('aura_user_avatar', username === 'admin' ? '🛡️' : '⚽');
                
                if (mockRole === 'stadium_manager') {
                    sessionStorage.setItem('aura_staff_token', 'mock-offline-token');
                    sessionStorage.setItem('aura_staff_role', 'stadium_manager');
                }
                
                showToast('success', 'Authenticated (Offline Mode)', `Running in offline simulation mode.`);
                
                authScreen.style.opacity = '0';
                setTimeout(() => {
                    authScreen.style.display = 'none';
                    appLayout.style.display = 'block';
                }, 300);
                
                if (userAvatar) {
                    userAvatar.querySelector('span').textContent = username.slice(0, 2).toUpperCase();
                }
            } else {
                loginError.textContent = err.message || 'Connection failure. Try offline login.';
                loginError.style.display = 'block';
            }
        } finally {
            btnText.style.display = 'inline';
            btnSpinner.style.display = 'none';
            submitBtn.style.pointerEvents = 'auto';
        }
    });

    // ── Register Submit ──
    registerForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        registerError.style.display = 'none';
        registerSuccess.style.display = 'none';

        const username = document.getElementById('register-username').value.trim();
        const password = regPassword.value;
        const role = registerRole.value;
        const passcode = document.getElementById('staff-passcode').value.trim();

        // 1. Staff Passcode Security Check (Local Filter)
        if (role === 'stadium_manager' && passcode !== 'FIFA2026') {
            registerError.textContent = '❌ Invalid Staff Passcode. Check credentials.';
            registerError.style.display = 'block';
            return;
        }

        const submitBtn = document.getElementById('register-submit-btn');
        const btnText = submitBtn.querySelector('.btn-text');
        const btnSpinner = submitBtn.querySelector('.btn-spinner');
        btnText.style.display = 'none';
        btnSpinner.style.display = 'inline';
        submitBtn.style.pointerEvents = 'none';

        try {
            // Send payload to auth register
            const res = await fetch(`${BACKEND_URL}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password, role, staffPasscode: passcode })
            });

            const contentType = res.headers.get('content-type') || '';
            if (!contentType.includes('application/json')) {
                throw new Error('Server returned an invalid response (non-JSON). Is the backend server running on port 8000?');
            }
            const data = await res.json();

            if (res.ok && data.success) {
                // If it is stadium staff, edit local database registry or save in session storage override
                if (role === 'stadium_manager') {
                    // Update database role logic by simulating staff registration
                    sessionStorage.setItem(`offline_role_override_${username}`, 'stadium_manager');
                }

                registerSuccess.textContent = '🎉 Account created successfully! Switching to Login...';
                registerSuccess.style.display = 'block';
                
                setTimeout(() => {
                    document.getElementById('login-username').value = username;
                    document.getElementById('login-password').value = password;
                    tabLogin.click();
                }, 1500);
            } else {
                throw new Error(data.message || 'Registration failed');
            }
        } catch (err) {
            registerError.textContent = err.message || 'Server error. Registration unavailable offline.';
            registerError.style.display = 'block';
        } finally {
            btnText.style.display = 'inline';
            btnSpinner.style.display = 'none';
            submitBtn.style.pointerEvents = 'auto';
        }
    });

    // ── Profile Edit Modal Actions ──
    const profileModal = document.getElementById('profile-modal');
    const profileForm = document.getElementById('profile-form');
    const profileError = document.getElementById('profile-error');
    const profileSuccess = document.getElementById('profile-success');
    const profileCloseBtn = document.getElementById('profile-close-btn');
    const profileLogoutBtn = document.getElementById('profile-logout-btn');

    setupPasswordToggle('profile-new-pass-toggle', 'profile-new-password');

    // Open Profile Modal on Avatar Click
    userAvatar?.addEventListener('click', () => {
        if (!sessionStorage.getItem('aura_user_token')) return;

        const currentNickname = sessionStorage.getItem('aura_user_nickname') || sessionStorage.getItem('aura_user_username') || 'Guest';
        const currentAvatar = sessionStorage.getItem('aura_user_avatar') || '⚽';

        document.getElementById('profile-nickname').value = currentNickname;
        document.getElementById('profile-avatar-emoji').value = currentAvatar;
        document.getElementById('profile-new-password').value = '';

        profileError.style.display = 'none';
        profileSuccess.style.display = 'none';

        profileModal.style.display = 'flex';
        setTimeout(() => {
            profileModal.style.opacity = '1';
        }, 10);
    });

    // Close Profile Modal
    const closeProfileModal = () => {
        profileModal.style.opacity = '0';
        setTimeout(() => {
            profileModal.style.display = 'none';
        }, 300);
    };
    profileCloseBtn?.addEventListener('click', closeProfileModal);

    // Profile Logout Action
    const triggerLogout = () => {
        sessionStorage.clear();
        showToast('info', 'Logged Out', 'Session cleared successfully.');
        
        closeProfileModal();
        appLayout.style.display = 'none';
        authScreen.style.display = 'flex';
        authScreen.style.opacity = '1';
        
        document.getElementById('login-username').value = '';
        document.getElementById('login-password').value = '';
    };
    profileLogoutBtn?.addEventListener('click', () => {
        triggerLogout();
    });

    // Profile Form Submit Update
    profileForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        profileError.style.display = 'none';
        profileSuccess.style.display = 'none';

        const token = sessionStorage.getItem('aura_user_token');
        const nickname = document.getElementById('profile-nickname').value.trim();
        const avatar = document.getElementById('profile-avatar-emoji').value;
        const newPassword = document.getElementById('profile-new-password').value.trim();

        const submitBtn = document.getElementById('profile-submit-btn');
        const btnText = submitBtn.querySelector('.btn-text');
        const btnSpinner = submitBtn.querySelector('.btn-spinner');

        btnText.style.display = 'none';
        btnSpinner.style.display = 'inline';
        submitBtn.style.pointerEvents = 'none';

        try {
            const res = await fetch(`${BACKEND_URL}/api/user/update`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, nickname, avatar, newPassword })
            });

            const contentType = res.headers.get('content-type') || '';
            if (!contentType.includes('application/json')) {
                throw new Error('Server returned an invalid response (non-JSON). Is the backend server running on port 8000?');
            }
            const data = await res.json();

            if (res.ok && data.success) {
                sessionStorage.setItem('aura_user_nickname', data.nickname);
                sessionStorage.setItem('aura_user_avatar', data.avatar);

                showToast('success', 'Profile Updated', 'Your profile details have been saved.');
                profileSuccess.textContent = '✨ Profile updated successfully!';
                profileSuccess.style.display = 'block';

                // Update Avatar indicator
                if (userAvatar) {
                    userAvatar.querySelector('span').textContent = data.avatar;
                }

                setTimeout(closeProfileModal, 1000);
            } else {
                throw new Error(data.message || 'Profile update failed');
            }
        } catch (err) {
            // Local simulation fallback
            sessionStorage.setItem('aura_user_nickname', nickname);
            sessionStorage.setItem('aura_user_avatar', avatar);

            showToast('success', 'Profile Updated (Offline Fallback)', 'Profile simulated locally.');
            profileSuccess.textContent = '✨ Profile updated locally (Server offline).';
            profileSuccess.style.display = 'block';

            if (userAvatar) {
                userAvatar.querySelector('span').textContent = avatar;
            }

            setTimeout(closeProfileModal, 1000);
        } finally {
            btnText.style.display = 'inline';
            btnSpinner.style.display = 'none';
            submitBtn.style.pointerEvents = 'auto';
        }
    });

    // ── Initial Check on Load ──
    const activeToken = sessionStorage.getItem('aura_user_token');
    if (activeToken) {
        authScreen.style.display = 'none';
        appLayout.style.display = 'block';
        const avatar = sessionStorage.getItem('aura_user_avatar') || '⚽';
        if (userAvatar) {
            userAvatar.querySelector('span').textContent = avatar;
        }
    } else {
        authScreen.style.display = 'flex';
        appLayout.style.display = 'none';
    }
}
