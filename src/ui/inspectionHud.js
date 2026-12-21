import { BODY_REGIONS, getPartInspectionReport } from '../entities/npcAnatomy.js';
import {
  formatPatientStatus,
  renderLimbCardHtml,
  renderSystemicMetricsHtml,
  renderWoundListHtml
} from './inspectionTemplates.js';

/**
 * Manages the live vitals bar, cursor-free Inspect Mode banner, limb hover prompt,
 * and interactive medical inspection/treatment panel.
 * @param {{
 *   onTreatment?: (action: string, partId: string, woundId: number | null) => void,
 *   onSelectWound?: (woundId: number | null) => void,
 *   onClose?: () => void
 * }} [callbacks]
 * @returns {object} HUD controller API.
 */
export function createInspectionHud(callbacks = {}) {
  const vitalsBadge = document.getElementById('vitals-text');
  const inspectPrompt = document.getElementById('inspect-prompt');
  const inspectPromptLabel = document.getElementById('inspect-prompt-label');
  const inspectToggleBtn = document.getElementById('inspect-toggle');
  const inspectLabel = document.getElementById('inspect-label');
  const inspectBanner = document.getElementById('inspect-banner');
  const panel = document.getElementById('inspection-panel');
  const partTitle = document.getElementById('inspection-part');
  const partStatus = document.getElementById('inspection-status');
  const metricsEl = document.getElementById('inspection-metrics');
  const limbCardEl = document.getElementById('inspection-limb-card');
  const woundList = document.getElementById('wound-list');
  const closeBtn = document.getElementById('inspection-close');
  const painkillerBtn = document.getElementById('btn-painkiller');
  const xrayBtn = document.getElementById('xray-toggle');
  const xrayLabel = document.getElementById('xray-label');
  const crosshair = document.getElementById('crosshair');
  const weaponButtons = Array.from(document.querySelectorAll('.weapon-slot'));

  let openPartId = null;
  let selectedWoundId = null;
  let isInspectMode = false;
  let lastActionSignature = '';
  let lastMetricsUpdate = 0;

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      close();
      callbacks.onClose?.();
    });
  }

  if (painkillerBtn) {
    painkillerBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      callbacks.onTreatment?.('painkiller', openPartId || 'chest', null);
    });
  }

  if (panel) {
    panel.addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-action]');
      if (btn) {
        event.stopPropagation();
        const action = btn.dataset.action;
        const partId = btn.dataset.part || openPartId;
        const woundId = btn.dataset.wound ? Number(btn.dataset.wound) : null;
        callbacks.onTreatment?.(action, partId, woundId);
        return;
      }

      const item = event.target.closest('li[data-select-wound]');
      if (item) {
        selectedWoundId = Number(item.dataset.selectWound);
        callbacks.onSelectWound?.(selectedWoundId);
      }
    });
  }

  /** @param {object} anatomy */
  function updateVitals(anatomy) {
    if (!vitalsBadge) return;
    const statusLabel = formatPatientStatus(anatomy.status);
    const bloodPct = Math.round(anatomy.bloodVolume);
    const hr = Math.round(anatomy.heartRate);
    const rr = Math.round(anatomy.breathingRate);
    vitalsBadge.textContent = `${statusLabel} | HR ${hr} | RR ${rr} | Blood ${bloodPct}%`;

    const parent = vitalsBadge.parentElement;
    if (!parent) return;
    parent.classList.toggle('is-critical', anatomy.status === 'critical' || anatomy.status === 'unconscious');
    parent.classList.toggle('is-deceased', anatomy.status === 'brain_dead' || anatomy.status === 'cardiac_arrest');
  }

  /** @param {boolean} enabled */
  function setInspectMode(enabled) {
    isInspectMode = Boolean(enabled);
    if (inspectToggleBtn) {
      inspectToggleBtn.classList.toggle('is-active', isInspectMode);
      inspectToggleBtn.setAttribute('aria-pressed', String(isInspectMode));
    }
    if (inspectLabel) {
      inspectLabel.textContent = isInspectMode ? 'Inspect: On' : 'Inspect: Off';
    }
    if (inspectBanner) {
      inspectBanner.classList.toggle('is-visible', isInspectMode);
    }
    if (crosshair) {
      crosshair.classList.toggle('is-hidden', isInspectMode);
    }
    if (isInspectMode && inspectPrompt) {
      inspectPrompt.classList.remove('is-visible');
    }
  }

  /** @param {string | null} partId */
  function setHoveredPart(partId) {
    const region = partId ? BODY_REGIONS[partId] : null;
    if (inspectPrompt) {
      inspectPrompt.classList.toggle('is-visible', Boolean(region) && !isInspectMode && openPartId === null);
    }
    if (inspectPromptLabel && region) {
      inspectPromptLabel.textContent = region.label;
    }
    if (crosshair) {
      crosshair.classList.toggle('is-target', Boolean(region));
    }
  }

  /**
   * Opens or switches the detailed injury panel for a specific limb.
   * @param {object} anatomy
   * @param {string} partId
   * @param {number | null} [woundId]
   */
  function openPart(anatomy, partId, woundId = null) {
    openPartId = partId;
    selectedWoundId = woundId;
    lastActionSignature = '';
    renderPanel(anatomy, partId, true);
    if (panel) panel.classList.add('is-open');
    if (inspectPrompt) inspectPrompt.classList.remove('is-visible');
  }

  function close() {
    openPartId = null;
    selectedWoundId = null;
    lastActionSignature = '';
    if (panel) panel.classList.remove('is-open');
  }

  /** @param {{ id: string, crosshairClass?: string }} weaponDef */
  function setActiveWeapon(weaponDef) {
    for (const btn of weaponButtons) {
      btn.classList.toggle('is-active', btn.dataset.weapon === weaponDef.id);
    }
    if (!crosshair) return;
    crosshair.classList.remove('is-shotgun', 'is-rifle');
    if (weaponDef.crosshairClass) {
      crosshair.classList.add(weaponDef.crosshairClass);
    }
  }

  /** @param {object} anatomy @param {boolean} [force=false] */
  function refreshIfOpen(anatomy, force = false) {
    if (openPartId) renderPanel(anatomy, openPartId, force);
  }

  /**
   * Builds a structural signature so interactive button DOM is only recreated
   * when wound/limb treatment state actually changes (prevents 60fps click loss).
   * @param {object} report
   * @returns {string}
   */
  function buildActionSignature(report) {
    const limb = report.limb || {};
    const organKey = report.organs.map((o) => `${o.id}:${Math.round(o.integrity)}`).join(',');
    const woundKey = report.wounds.map((w) => (
      `${w.id}:${w.hasBullet ? 1 : 0}${w.disinfected ? 1 : 0}${w.bandaged ? 1 : 0}:${w.isArterial ? 1 : 0}`
    )).join('|');
    return `${report.partId}|${report.status}|${limb.boneStatus}|${limb.hasCast ? 1 : 0}|${limb.jointStatus}|${limb.tourniquet ? 1 : 0}|${Math.round(limb.boneHealProgress || 0)}|${selectedWoundId}|${organKey}|${woundKey}`;
  }

  /** @param {object} anatomy @param {string} partId @param {boolean} [force=false] */
  function renderPanel(anatomy, partId, force = false) {
    const report = getPartInspectionReport(anatomy, partId);
    if (partTitle) partTitle.textContent = report.label;
    if (partStatus) {
      partStatus.textContent = report.status;
      partStatus.className = `status-pill status-${report.status.toLowerCase()}`;
    }

    const now = performance.now();
    if (metricsEl && (force || now - lastMetricsUpdate > 200)) {
      metricsEl.innerHTML = renderSystemicMetricsHtml(anatomy, report);
      lastMetricsUpdate = now;
    }

    const sig = buildActionSignature(report);
    if (!force && sig === lastActionSignature) return;
    lastActionSignature = sig;

    if (limbCardEl) {
      limbCardEl.innerHTML = renderLimbCardHtml(report);
    }
    if (woundList) {
      woundList.innerHTML = renderWoundListHtml(report, selectedWoundId);
    }
  }

  /** @param {boolean} enabled */
  function setXrayState(enabled) {
    if (xrayBtn) {
      xrayBtn.classList.toggle('is-active', enabled);
      xrayBtn.setAttribute('aria-pressed', String(enabled));
    }
    if (xrayLabel) {
      xrayLabel.textContent = enabled ? 'X-Ray: On' : 'X-Ray: Off';
    }
  }

  return {
    updateVitals,
    setInspectMode,
    setHoveredPart,
    setActiveWeapon,
    setXrayState,
    openPart,
    close,
    refreshIfOpen,
    isOpen: () => openPartId !== null,
    isInspectMode: () => isInspectMode,
    getOpenPartId: () => openPartId,
    getSelectedWoundId: () => selectedWoundId,
    setSelectedWoundId: (id) => { selectedWoundId = id; }
  };
}
