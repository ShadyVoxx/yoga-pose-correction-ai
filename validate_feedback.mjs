/**
 * validate_feedback.mjs
 * Runs the bad-form samples through the existing z-score corrective feedback
 * system and measures how often the perturbed joint is flagged.
 *
 * Usage: node validate_feedback.mjs
 */

import fs from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { computeJointAngles, JOINT_ANGLE_NAMES } from './pose_features.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ── Load reference stats ──────────────────────────────────────────────────────
const stepReferenceStats = JSON.parse(
    fs.readFileSync(join(__dirname, 'step_reference_stats.json'), 'utf8')
);

const FEEDBACK_Z_THRESHOLD = 1.4; // same as server.js
const MAX_CORRECTIONS = 2;        // same as server.js

function descriptorStdFloor(name) {
    // Same floors as server.js to avoid hair-trigger feedback on flat descriptors
    if (name.includes('Angle')) return 0.08; // ~4.6 degrees
    return 0.03;
}

function getFlaggedJoints(features99, stepLabel) {
    const ref = stepReferenceStats[stepLabel];
    if (!ref) return null; // step not in reference

    const angles = computeJointAngles(features99);
    const flagged = [];

    JOINT_ANGLE_NAMES.forEach((name, i) => {
        const descriptor = ref.descriptors?.[name];
        if (!descriptor) return;
        const spread = Math.max(descriptor.mad, descriptorStdFloor(name));
        const z = (angles[i] - descriptor.median) / spread;
        if (Math.abs(z) >= FEEDBACK_Z_THRESHOLD) {
            flagged.push({ name, z: parseFloat(z.toFixed(2)) });
        }
    });

    // Sort by |z| descending, take top MAX_CORRECTIONS
    flagged.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
    return flagged.slice(0, MAX_CORRECTIONS);
}

// ── Load bad-form data ────────────────────────────────────────────────────────
const BAD_FORM_DIR = '/Users/sruthi/Desktop/YOGA POSE PROJECT/bad_form_handoff';
const allRows = [];
for (let i = 1; i <= 6; i++) {
    const path = join(BAD_FORM_DIR, `bad_form_part${i}of6.json`);
    allRows.push(...JSON.parse(fs.readFileSync(path, 'utf8')));
}

const incorrect = allRows.filter(r => r.form === 'incorrect');
const correct   = allRows.filter(r => r.form === 'correct');
console.log(`Loaded ${incorrect.length} incorrect + ${correct.length} correct rows\n`);

// ── Evaluate incorrect samples ────────────────────────────────────────────────
// A "hit" = the perturbed joint appears in the flagged list
let hits = 0, misses = 0, noRef = 0;
const missedByJoint  = {};
const hitsByJoint    = {};
const missedByDelta  = { '<15': 0, '15-25': 0, '>25': 0 };
const hitsByDelta    = { '<15': 0, '15-25': 0, '>25': 0 };

for (const row of incorrect) {
    const stepLabel = row.label;
    const perturbedJoint = row.error.joint;
    const delta = Math.abs(row.error.deltaDeg);
    const bucket = delta < 15 ? '<15' : delta <= 25 ? '15-25' : '>25';

    const flagged = getFlaggedJoints(row.features, stepLabel);
    if (flagged === null) { noRef++; continue; }

    const caught = flagged.some(f => f.name === perturbedJoint);
    if (caught) {
        hits++;
        hitsByJoint[perturbedJoint] = (hitsByJoint[perturbedJoint] || 0) + 1;
        hitsByDelta[bucket]++;
    } else {
        misses++;
        missedByJoint[perturbedJoint] = (missedByJoint[perturbedJoint] || 0) + 1;
        missedByDelta[bucket]++;
    }
}

const total = hits + misses;
console.log('═'.repeat(60));
console.log('INCORRECT SAMPLE DETECTION (does system flag the bad joint?)');
console.log('═'.repeat(60));
console.log(`  Detected:   ${hits}/${total}  (${(hits/total*100).toFixed(1)}%)`);
console.log(`  Missed:     ${misses}/${total}  (${(misses/total*100).toFixed(1)}%)`);
if (noRef) console.log(`  No ref:     ${noRef} (step not in step_reference_stats.json)`);

console.log('\nBy delta (perturbation size):');
for (const [bucket, h] of Object.entries(hitsByDelta)) {
    const m = missedByDelta[bucket];
    const t = h + m;
    if (t === 0) continue;
    console.log(`  ${bucket.padEnd(8)}° — ${h}/${t} caught (${(h/t*100).toFixed(1)}%)`);
}

console.log('\nBy joint (missed count):');
const jointNames = [...new Set([...Object.keys(missedByJoint), ...Object.keys(hitsByJoint)])].sort();
for (const j of jointNames) {
    const h = hitsByJoint[j] || 0;
    const m = missedByJoint[j] || 0;
    const t = h + m;
    console.log(`  ${j.padEnd(22)} ${h}/${t} caught (${(h/t*100).toFixed(1)}%)`);
}

// ── False positive rate on correct samples ─────────────────────────────────
let fp = 0, tn = 0, noRefCorrect = 0;
for (const row of correct) {
    const flagged = getFlaggedJoints(row.features, row.label);
    if (flagged === null) { noRefCorrect++; continue; }
    if (flagged.length > 0) fp++;
    else tn++;
}
const totalCorrect = fp + tn;
console.log('\n' + '═'.repeat(60));
console.log('FALSE POSITIVE RATE (correct samples wrongly flagged)');
console.log('═'.repeat(60));
console.log(`  False positives: ${fp}/${totalCorrect}  (${(fp/totalCorrect*100).toFixed(1)}%)`);
console.log(`  True negatives:  ${tn}/${totalCorrect}  (${(tn/totalCorrect*100).toFixed(1)}%)`);

console.log('\n' + '═'.repeat(60));
console.log('SUMMARY');
console.log('═'.repeat(60));
console.log(`  Detection rate:    ${(hits/total*100).toFixed(1)}%`);
console.log(`  False positive:    ${(fp/totalCorrect*100).toFixed(1)}%`);
console.log(`  Recommendation:    ${
    hits/total >= 0.80 ? '✅ Existing system is sufficient' :
    hits/total >= 0.65 ? '⚠️  Consider tuning Z threshold or training classifier' :
                         '❌ Train a corrective classifier (Option B)'
}`);
