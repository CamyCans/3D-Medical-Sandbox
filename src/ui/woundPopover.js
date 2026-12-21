import { CAST_PARTS, TOURNIQUET_PARTS } from '../entities/npcAnatomy.js';

/**
 * Manages the floating contextual treatment menu anchored right next to the
 * currently selected 3D gunshot wound during Inspect Mode.
 * Uses structural signature diffing so buttons never thrash and clicks always fire.
 * @param {{
 *   onTreatment: (action: string, partId: string, woundId: number | null) => void,
 *   onClose?: () => void
 * }} callbacks
 * @returns {object} Popover API.
 */
export function createWoundPopover(callbacks) {
  const el = document.getElementById('wound-popover');
  let activePartId = null;
  let activeWoundId = null;
  let lastSig = '';

  if (el) {
    el.addEventListener('mousedown', (event) => event.stopPropagation());
    el.addEventListener('click', (event) => {
      event.stopPropagation();
      const closeBtn = event.target.closest('[data-popover-close]');
      if (closeBtn) {
        close();
        callbacks.onClose?.();
        return;
      }
      const btn = event.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const partId = btn.dataset.part || activePartId;
      const woundId = btn.dataset.wound ? Number(btn.dataset.wound) : activeWoundId;
      callbacks.onTreatment(action, partId, woundId);
    });
  }

  function open(partId, woundId) {
    activePartId = partId;
    activeWoundId = woundId;
    lastSig = '';
    if (el) el.classList.add('is-open');
  }

  function close() {
    activePartId = null;
    activeWoundId = null;
    lastSig = '';
    if (el) el.classList.remove('is-open');
  }

  function buildHtml(anatomy, partId, wound) {
    const limb = anatomy.limbs[partId];
    const badges = [];
    if (wound.isArterial) badges.push('<span class="w-badge is-crit">Arterial</span>');
    if (wound.hasBullet) badges.push('<span class="w-badge is-warn">Bullet Lodged</span>');
    if (wound.disinfected) badges.push('<span class="w-badge is-ok">Sterile</span>');
    if (wound.bandaged) badges.push('<span class="w-badge is-info">Bandaged</span>');
    if (wound.internalBleedRate > 0) badges.push('<span class="w-badge is-crit">Int. Bleed</span>');

    const woundActions = [];
    if (wound.bandaged) {
      woundActions.push(`<button class="med-btn is-sm is-warning" data-action="remove-bandage" data-part="${partId}" data-wound="${wound.id}" type="button">Remove Bandage</button>`);
    } else {
      if (wound.hasBullet) {
        woundActions.push(`<button class="med-btn is-sm is-accent" data-action="extract-bullet" data-part="${partId}" data-wound="${wound.id}" type="button">Remove Bullet</button>`);
      }
      if (!wound.disinfected) {
        woundActions.push(`<button class="med-btn is-sm" data-action="disinfect" data-part="${partId}" data-wound="${wound.id}" type="button">Disinfect</button>`);
      }
      woundActions.push(`<button class="med-btn is-sm is-ok" data-action="apply-bandage" data-part="${partId}" data-wound="${wound.id}" type="button">Bandage Wound</button>`);
    }

    const limbActions = [];
    if (limb && TOURNIQUET_PARTS.has(partId)) {
      limbActions.push(
        limb.tourniquet
          ? `<button class="med-btn is-sm is-warning" data-action="remove-tq" data-part="${partId}" type="button">Remove TQ</button>`
          : `<button class="med-btn is-sm" data-action="apply-tq" data-part="${partId}" type="button">Tourniquet</button>`
      );
    }
    if (limb && CAST_PARTS.has(partId) && limb.hasCast) {
      limbActions.push(`<button class="med-btn is-sm is-warning" data-action="remove-cast" data-part="${partId}" type="button">Remove Cast</button>`);
    } else if (limb && CAST_PARTS.has(partId) && limb.boneStatus === 'fractured') {
      limbActions.push(`<button class="med-btn is-sm is-accent" data-action="apply-cast" data-part="${partId}" type="button">Apply Cast</button>`);
    }
    if (limb && limb.jointStatus === 'dislocated') {
      limbActions.push(`<button class="med-btn is-sm is-accent" data-action="relocate-joint" data-part="${partId}" type="button">Relocate Joint</button>`);
    }

    return (
      `<div class="popover-head">` +
        `<div>` +
          `<span class="popover-kicker">Wound #${wound.id}</span>` +
          `<strong>${wound.severity} &middot; ${wound.weaponName || 'Pistol'}</strong>` +
        `</div>` +
        `<button class="icon-button popover-close" data-popover-close="1" type="button" aria-label="Close wound menu">` +
          `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
            `<line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />` +
          `</svg>` +
        `</button>` +
      `</div>` +
      `<div class="wound-badges">${badges.join('')}</div>` +
      `<div class="popover-bleed">Bleed: <strong>${wound.bleedRate.toFixed(1)} mL/s</strong>${wound.internalBleedRate > 0 ? ` &middot; Int: <strong>${wound.internalBleedRate.toFixed(1)} mL/s</strong>` : ''}</div>` +
      `<div class="med-actions">${woundActions.join('')}</div>` +
      (limbActions.length > 0 ? `<div class="popover-divider"></div><div class="med-actions">${limbActions.join('')}</div>` : '')
    );
  }

  /**
   * Positions and updates the floating popover beside the selected 3D wound.
   * @param {object} anatomy NPC anatomy state.
   * @param {boolean} inspectMode Whether Inspect Mode is active.
   * @param {{ x: number, y: number, visible: boolean } | null} screenPos Projected wound coordinates.
   */
  function update(anatomy, inspectMode, screenPos) {
    if (!el || !inspectMode || !activePartId || activeWoundId === null || !screenPos || !screenPos.visible) {
      if (el) el.classList.remove('is-open');
      return;
    }

    const wounds = anatomy.woundsByPart[activePartId] || [];
    const wound = wounds.find((w) => w.id === activeWoundId);
    if (!wound) {
      close();
      return;
    }

    const limb = anatomy.limbs[activePartId] || {};
    const sig = `${activePartId}|${wound.id}|${wound.hasBullet ? 1 : 0}${wound.disinfected ? 1 : 0}${wound.bandaged ? 1 : 0}|${limb.boneStatus}|${limb.hasCast ? 1 : 0}|${limb.jointStatus}|${limb.tourniquet ? 1 : 0}`;
    if (sig !== lastSig) {
      el.innerHTML = buildHtml(anatomy, activePartId, wound);
      lastSig = sig;
    }

    // Anchor to the right of the wound if space allows (avoiding the right inspection panel), else left
    const popW = 248;
    const popH = 175;
    const rightLimit = window.innerWidth - 365;
    const placeRight = screenPos.x + 28 + popW < rightLimit;
    const rawLeft = placeRight ? screenPos.x + 26 : screenPos.x - popW - 26;
    const left = Math.max(16, Math.min(window.innerWidth - popW - 16, rawLeft));
    const top = Math.max(76, Math.min(window.innerHeight - popH - 76, screenPos.y - 42));

    el.classList.toggle('is-left', !placeRight);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    el.classList.add('is-open');
  }

  return {
    open,
    close,
    update,
    isOpen: () => activeWoundId !== null,
    getWoundId: () => activeWoundId
  };
}
