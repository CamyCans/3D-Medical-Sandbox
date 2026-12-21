import { CAST_PARTS, TOURNIQUET_PARTS } from '../entities/npcAnatomy.js';

/**
 * Formats patient status enum to a human-readable clinical label.
 * @param {string} status
 * @returns {string}
 */
export function formatPatientStatus(status) {
  switch (status) {
    case 'brain_dead': return 'Brain Dead';
    case 'cardiac_arrest': return 'Cardiac Arrest';
    case 'critical': return 'Critical';
    case 'unconscious': return 'Unconscious';
    default: return 'Alive';
  }
}

/**
 * Renders the systemic vitals summary metrics for the inspection panel.
 * @param {object} anatomy NPC anatomy state.
 * @param {object} report Part inspection report.
 * @returns {string} HTML string.
 */
export function renderSystemicMetricsHtml(anatomy, report) {
  const bloodPct = Math.round(anatomy.bloodVolume);
  const bloodMl = Math.round(anatomy.bloodVolumeMl);
  const bp = `${anatomy.bloodPressure.systolic}/${anatomy.bloodPressure.diastolic}`;
  const regenLabel = anatomy.regenActive ? 'Active' : 'Idle';

  return (
    `<div><span>Heart Rate</span><strong>${Math.round(anatomy.heartRate)} BPM</strong></div>` +
    `<div><span>Breathing</span><strong>${Math.round(anatomy.breathingRate)} RPM</strong></div>` +
    `<div><span>SpO2</span><strong>${Math.round(anatomy.spO2)}%</strong></div>` +
    `<div><span>Blood Pressure</span><strong>${bp} mmHg</strong></div>` +
    `<div><span>Blood Vol.</span><strong>${bloodMl} mL (${bloodPct}%)</strong></div>` +
    `<div><span>Ext. Bleed</span><strong>${anatomy.externalBleedMl.toFixed(1)} mL/s</strong></div>` +
    `<div><span>Int. Bleed</span><strong>${anatomy.internalBleedMl.toFixed(1)} mL/s</strong></div>` +
    `<div><span>Pain / Adren.</span><strong>${Math.round(anatomy.pain)}% / ${Math.round(anatomy.adrenaline)}%</strong></div>` +
    `<div><span>Painkiller</span><strong>${Math.round(anatomy.painkillerLevel)}%</strong></div>` +
    `<div><span>Brain Health</span><strong>${Math.round(anatomy.organs.brain.integrity)}%</strong></div>` +
    `<div><span>Regeneration</span><strong>${regenLabel}</strong></div>` +
    `<div><span>Limb Bleed</span><strong>${report.activeBleedMl.toFixed(1)} mL/s</strong></div>`
  );
}

/**
 * Renders bone, joint, artery, organ, and limb-level treatment controls.
 * @param {object} report Part inspection report.
 * @returns {string} HTML string.
 */
export function renderLimbCardHtml(report) {
  const { partId, boneLabel, jointLabel, limb, severedArtery, organs } = report;
  if (!limb) return '';

  const boneText = limb.boneStatus === 'fractured'
    ? limb.hasCast
      ? `Fractured (Casted ${Math.round(limb.boneHealProgress)}%)`
      : 'Fractured'
    : 'Intact';
  const jointText = jointLabel
    ? (limb.jointStatus === 'dislocated' ? `${jointLabel}: Dislocated` : `${jointLabel}: Intact`)
    : null;

  const canTq = TOURNIQUET_PARTS.has(partId);
  const canCast = CAST_PARTS.has(partId);

  const actions = [];
  if (canTq) {
    actions.push(
      limb.tourniquet
        ? `<button class="med-btn is-warning" data-action="remove-tq" data-part="${partId}" type="button">Remove Tourniquet</button>`
        : `<button class="med-btn" data-action="apply-tq" data-part="${partId}" type="button">Apply Tourniquet</button>`
    );
  }
  if (canCast && limb.hasCast) {
    actions.push(`<button class="med-btn is-warning" data-action="remove-cast" data-part="${partId}" type="button">Remove Cast</button>`);
  } else if (canCast && limb.boneStatus === 'fractured') {
    actions.push(`<button class="med-btn is-accent" data-action="apply-cast" data-part="${partId}" type="button">Apply Cast</button>`);
  }
  if (limb.jointStatus === 'dislocated') {
    actions.push(`<button class="med-btn is-accent" data-action="relocate-joint" data-part="${partId}" type="button">Relocate Joint</button>`);
  }

  const organRows = organs.map((org) => (
    `<span class="organ-chip ${org.integrity < 55 ? 'is-damaged' : org.integrity < 90 ? 'is-warn' : ''}">` +
      `${org.label}: ${Math.round(org.integrity)}%` +
    `</span>`
  )).join('');

  return (
    `<div class="limb-summary">` +
      `<div class="limb-row"><span>${boneLabel}</span><strong class="${limb.boneStatus === 'fractured' ? 'text-danger' : ''}">${boneText}</strong></div>` +
      (jointText ? `<div class="limb-row"><span>Joint</span><strong class="${limb.jointStatus === 'dislocated' ? 'text-warn' : ''}">${jointText}</strong></div>` : '') +
      (severedArtery ? `<div class="limb-row"><span>Artery</span><strong class="text-danger">${severedArtery} (Severed)</strong></div>` : '') +
      (limb.tourniquet ? `<div class="limb-row"><span>Tourniquet</span><strong class="text-accent">Active (${Math.round(limb.tourniquetTimer)}s)</strong></div>` : '') +
      (organRows ? `<div class="organ-list">${organRows}</div>` : '') +
      (actions.length > 0 ? `<div class="med-actions">${actions.join('')}</div>` : '') +
    `</div>`
  );
}

/**
 * Renders individual gunshot wound cards with inline treatment actions.
 * @param {object} report Part inspection report.
 * @param {number | null} selectedWoundId Currently highlighted wound ID.
 * @returns {string} HTML string.
 */
export function renderWoundListHtml(report, selectedWoundId) {
  if (report.wounds.length === 0) {
    return '<li class="wound-empty">No ballistic injuries detected on this limb.</li>';
  }

  return report.wounds.map((w) => {
    const isFocused = w.id === selectedWoundId;
    const badges = [];
    if (w.isArterial) badges.push('<span class="w-badge is-crit">Arterial</span>');
    if (w.hasBullet) badges.push('<span class="w-badge is-warn">Bullet Lodged</span>');
    if (w.disinfected) badges.push('<span class="w-badge is-ok">Sterile</span>');
    if (w.bandaged) badges.push('<span class="w-badge is-info">Bandaged</span>');
    if (w.internalBleedRate > 0) badges.push('<span class="w-badge is-crit">Int. Bleed</span>');

    const organLine = w.organHits && w.organHits.length > 0
      ? `<span class="wound-organs">Organs hit: ${w.organHits.join(', ')}</span>`
      : '';

    const actions = [];
    if (w.bandaged) {
      actions.push(`<button class="med-btn is-sm is-warning" data-action="remove-bandage" data-part="${w.partId}" data-wound="${w.id}" type="button">Remove Bandage</button>`);
    } else {
      if (w.hasBullet) {
        actions.push(`<button class="med-btn is-sm is-accent" data-action="extract-bullet" data-part="${w.partId}" data-wound="${w.id}" type="button">Remove Bullet</button>`);
      }
      if (!w.disinfected) {
        actions.push(`<button class="med-btn is-sm" data-action="disinfect" data-part="${w.partId}" data-wound="${w.id}" type="button">Disinfect</button>`);
      }
      actions.push(`<button class="med-btn is-sm is-ok" data-action="apply-bandage" data-part="${w.partId}" data-wound="${w.id}" type="button">Bandage</button>`);
    }

    return (
      `<li class="wound-item ${isFocused ? 'is-focused' : ''}" data-select-wound="${w.id}">` +
        `<div class="wound-head">` +
          `<strong>Wound #${w.id} &mdash; ${w.severity}</strong>` +
          `<span class="wound-weapon">${w.weaponName || 'Pistol'}</span>` +
        `</div>` +
        `<div class="wound-badges">${badges.join('')}</div>` +
        `<span>Bleed: ${w.bleedRate.toFixed(1)} mL/s${w.internalBleedRate > 0 ? ` | Int: ${w.internalBleedRate.toFixed(1)} mL/s` : ''}</span>` +
        organLine +
        `<div class="med-actions">${actions.join('')}</div>` +
      `</li>`
    );
  }).join('');
}
