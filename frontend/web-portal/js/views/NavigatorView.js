/* =============================================
   AURA – Navigator View
   Interactive stadium map with density overlay
   ============================================= */

import { getDensityColor, clamp, createInterval } from '../utils.js';
import { POIS, INTERVALS } from '../config.js';

export function init() {
    initZoneColors();
    initTooltips();
    initFilters();
    renderPOIList();
}

export function enter() {
    const cleanups = [];
    // Live density updates
    cleanups.push(createInterval(updateDensities, INTERVALS.mapDensity));
    return cleanups;
}

function updateZoneAriaLabels() {
    const zones = document.querySelectorAll('.stadium-zone');
    zones.forEach(zone => {
        const zoneId = zone.dataset.zone;
        const density = zone.dataset.density;
        const colors = getDensityColor(parseInt(density));
        zone.setAttribute('aria-label', `Zone ${zoneId}. Crowd density ${density}%. Status ${colors.label}. Press Enter or Space to highlight.`);
    });
}

function initZoneColors() {
    const zones = document.querySelectorAll('.stadium-zone');
    zones.forEach(zone => {
        const density = parseInt(zone.dataset.density);
        const colors = getDensityColor(density);
        zone.style.fill = colors.fill;
        zone.style.stroke = colors.stroke;
    });
    updateZoneAriaLabels();
}

function initTooltips() {
    const zones = document.querySelectorAll('.stadium-zone');
    const tooltip = document.getElementById('zone-tooltip');

    zones.forEach(zone => {
        const showTooltip = () => {
            const density = zone.dataset.density;
            const zoneId = zone.dataset.zone;
            const colors = getDensityColor(parseInt(density));
            tooltip.innerHTML = `<strong>Zone ${zoneId}</strong><br>Density: ${density}% (${colors.label})<br>Capacity: ~6,000 seats`;
            tooltip.classList.add('visible');
        };

        const hideTooltip = () => {
            tooltip.classList.remove('visible');
        };

        zone.addEventListener('mouseenter', showTooltip);

        zone.addEventListener('mousemove', (e) => {
            const mapArea = document.querySelector('.map-area');
            const rect = mapArea.getBoundingClientRect();
            tooltip.style.left = (e.clientX - rect.left + 15) + 'px';
            tooltip.style.top = (e.clientY - rect.top - 10) + 'px';
        });

        zone.addEventListener('mouseleave', hideTooltip);

        // ── Keyboard Focus / Blur Accessibility ──
        zone.addEventListener('focus', () => {
            showTooltip();
            const bbox = zone.getBBox();
            const mapArea = document.querySelector('.map-area');
            const svg = document.getElementById('stadium-map');
            const rect = mapArea.getBoundingClientRect();

            try {
                const pt = svg.createSVGPoint();
                pt.x = bbox.x + bbox.width / 2;
                pt.y = bbox.y + bbox.height / 2;
                const screenPt = pt.matrixTransform(svg.getScreenCTM());
                tooltip.style.left = (screenPt.clientX - rect.left + 15) + 'px';
                tooltip.style.top = (screenPt.clientY - rect.top - 10) + 'px';
            } catch (err) {
                // Fallback positioning
                tooltip.style.left = '50%';
                tooltip.style.top = '10%';
            }
        });

        zone.addEventListener('blur', hideTooltip);

        // ── Keyboard Click (Enter/Space) Accessibility ──
        zone.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                const zoneId = zone.dataset.zone;
                const density = zone.dataset.density;
                const colors = getDensityColor(parseInt(density));
                import('../core/notifications.js').then(m => {
                    m.showToast('info', `Zone ${zoneId} Highlighted`, `Current density is ${density}% (${colors.label}).`);
                });
            }
        });
    });
}

function initFilters() {
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const filter = btn.dataset.filter;
            document.querySelectorAll('.poi-group').forEach(g => {
                if (filter === 'density') {
                    g.classList.remove('hidden');
                } else {
                    g.classList.toggle('hidden', g.dataset.type !== filter);
                }
            });
        });
    });
}

function renderPOIList() {
    const poiList = document.getElementById('poi-list');
    if (!poiList) return;
    poiList.innerHTML = POIS.map(p => `
        <div class="poi-item" data-type="${p.type}">
            <span>${p.icon}</span>
            <span>${p.name}</span>
        </div>
    `).join('');
}

function updateDensities() {
    const zones = document.querySelectorAll('.stadium-zone');
    zones.forEach(zone => {
        let d = parseInt(zone.dataset.density);
        d = clamp(d + Math.round((Math.random() - 0.5) * 5), 15, 98);
        zone.dataset.density = d;
        const colors = getDensityColor(d);
        zone.style.fill = colors.fill;
        zone.style.stroke = colors.stroke;
    });
    updateZoneAriaLabels();
}
