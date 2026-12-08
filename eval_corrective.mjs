/**
 * eval_corrective.mjs
 * Evaluates the corrective feedback classifier per pose category.
 * Reports detection rate and false positive rate broken down by category.
 *
 * Usage: node eval_corrective.mjs
 */

import tf from '@tensorflow/tfjs-node';
import fs from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { computeJointAngles, JOINT_ANGLE_NAMES } from './pose_features.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BAD_FORM_DIR  = '/Users/sruthi/Desktop/YOGA POSE PROJECT/bad_form_handoff';
const MODEL_DIR     = join(__dirname, 'tfjs_corrective_model');
const CONFIG_FILE   = join(__dirname, 'corrective_model_config.json');

const LANDMARK_SIZE  = 99;
const ANGLE_SIZE     = 12;
const IMU_SIZE       = 6;
const POSE_FEAT_SIZE = LANDMARK_SIZE + ANGLE_SIZE + IMU_SIZE; // 117

const stepReferenceStats = JSON.parse(fs.readFileSync(join(__dirname, 'step_reference_stats.json'), 'utf8'));
const ALL_STEP_LABELS    = Object.keys(stepReferenceStats).sort();
const STEP_LABEL_SIZE    = ALL_STEP_LABELS.length;

const cfg             = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
const JOINT_CLASSES   = cfg.classes;

// Pose → category mapping
const CATEGORY_MAP = {
  'Tadasana (Mountain Pose)':                       'Standing',
  'Vrkasana (Tree Pose)':                           'Standing',
  'Pada-hastasana (Hand-to-Foot Pose)':             'Standing',
  'Ardha Cakrasana (Half-Wheel Pose)':              'Standing',
  'Ardha Katichakrasana (Half Waist-Wheel Pose)':   'Standing',
  'Trikonasana (Triangle Pose)':                    'Standing',
  'Parivritta Trikonasana (Revolved Triangle Pose)':'Standing',
  'Vakrasana (Twisted Pose)':                       'Seated / Twisted',
  'Bhujangasana (Cobra Pose)':                      'Reclining / Prone',
  'Makarasana (Crocodile Pose)':                    'Reclining / Prone',
  'Savasana (Corpse Pose)':                         'Reclining / Prone',
  'Ardha Halasana (Half Plough Pose)':              'Reclining / Prone',
  'Ardha Ustrasana (Half Camel Pose)':              'Backbend',
};

function descriptorStdFloor(name) {
  return name.includes('Angle') ? 0.08 : 0.03;
}

function buildFeatureVector(row) {
  const features99 = row.features.slice(0, LANDMARK_SIZE);
  const angles     = computeJointAngles(features99);
  const imu        = Array.isArray(row.imuFeatures) && row.imuFeatures.length === IMU_SIZE
    ? row.imuFeatures : new Array(IMU_SIZE).fill(0);
  const poseFeats  = [...features99, ...angles, ...imu];

  const ref = stepReferenceStats[row.label];
  const zScores = JOINT_ANGLE_NAMES.map((name, i) => {
    const descriptor = ref?.descriptors?.[name];
    if (!descriptor) return 0;
    const spread = Math.max(descriptor.mad, descriptorStdFloor(name));
    return (angles[i] - descriptor.median) / spread;
  });

  const stepOneHot = new Array(STEP_LABEL_SIZE).fill(0);
  const stepIdx    = ALL_STEP_LABELS.indexOf(row.label);
  if (stepIdx >= 0) stepOneHot[stepIdx] = 1;

  return [...poseFeats, ...zScores, ...stepOneHot];
}

function poseName(label) {
  return label.split('_Step')[0];
}

console.log('Loading corrective model...');
const model = await tf.loadLayersModel(`file://${MODEL_DIR}/model.json`);

console.log('Loading bad-form data...');
const allRows = [];
for (let i = 1; i <= 6; i++) {
  allRows.push(...JSON.parse(fs.readFileSync(join(BAD_FORM_DIR, `bad_form_part${i}of6.json`), 'utf8')));
}
// Eval on original 29,600 samples only (matches git model training data)
// const additionalFile = join(__dirname, 'bad_form_additional_5800.json');
// if (fs.existsSync(additionalFile)) { allRows.push(...JSON.parse(fs.readFileSync(additionalFile, 'utf8'))); }
console.log(`Loaded ${allRows.length} rows\n`);

// Separate bad-form (form === 'incorrect') and good-form (form === 'correct') samples
const badRows  = allRows.filter(r => r.form === 'incorrect');
const goodRows = allRows.filter(r => r.form === 'correct');

// Run inference in batches
async function runBatch(rows) {
  const BATCH = 512;
  const results = [];
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    const vecs  = batch.map(buildFeatureVector);
    const t     = tf.tensor2d(vecs);
    const preds = model.predict(t);
    const data  = await preds.data();
    t.dispose(); preds.dispose();
    for (let j = 0; j < batch.length; j++) {
      const offset = j * JOINT_CLASSES.length;
      let best = 0;
      for (let k = 1; k < JOINT_CLASSES.length; k++) {
        if (data[offset + k] > data[offset + best]) best = k;
      }
      results.push(JOINT_CLASSES[best]);
    }
  }
  return results;
}

console.log('Running inference on bad-form samples...');
const badPreds  = await runBatch(badRows);
console.log('Running inference on good-form samples...');
const goodPreds = await runBatch(goodRows);

const categories = ['Standing', 'Seated / Twisted', 'Reclining / Prone', 'Backbend'];

// ── Per-category correction accuracy (predicted joint == actual joint) ────────
const corrStats = {};
for (const cat of categories) {
  corrStats[cat] = { total: 0, correct: 0 };
}

for (let i = 0; i < badRows.length; i++) {
  const pose       = poseName(badRows[i].label);
  const cat        = CATEGORY_MAP[pose] ?? 'Other';
  if (!corrStats[cat]) continue;
  const actualJoint = badRows[i].error?.joint;
  if (!actualJoint) continue;
  corrStats[cat].total++;
  if (badPreds[i] === actualJoint) corrStats[cat].correct++;
}

console.log('\nPer-category error correction accuracy (correct joint identified):');
console.log('─'.repeat(70));
console.log('Category'.padEnd(22), 'Bad samples'.padStart(12), 'Correction accuracy'.padStart(22));
console.log('─'.repeat(70));

let corrTotal = 0, corrCorrect = 0;
for (const cat of categories) {
  const s  = corrStats[cat];
  const acc = s.total > 0 ? (s.correct / s.total * 100).toFixed(1) + '%' : 'N/A';
  console.log(cat.padEnd(22), String(s.total).padStart(12), acc.padStart(22));
  corrTotal   += s.total;
  corrCorrect += s.correct;
}
console.log('─'.repeat(70));
console.log('OVERALL'.padEnd(22), String(corrTotal).padStart(12), (corrCorrect / corrTotal * 100).toFixed(1).padStart(21) + '%');
console.log('─'.repeat(70));

// ── Per-category stats ────────────────────────────────────────────────────────

const stats = {};
for (const cat of categories) {
  stats[cat] = { badTotal: 0, badDetected: 0, goodTotal: 0, goodFP: 0 };
}

for (let i = 0; i < badRows.length; i++) {
  const pose = poseName(badRows[i].label);
  const cat  = CATEGORY_MAP[pose] ?? 'Other';
  if (!stats[cat]) continue;
  stats[cat].badTotal++;
  if (badPreds[i] !== 'none') stats[cat].badDetected++;
}

for (let i = 0; i < goodRows.length; i++) {
  const pose = poseName(goodRows[i].label);
  const cat  = CATEGORY_MAP[pose] ?? 'Other';
  if (!stats[cat]) continue;
  stats[cat].goodTotal++;
  if (goodPreds[i] !== 'none') stats[cat].goodFP++;
}

// ── Print table ───────────────────────────────────────────────────────────────
console.log('\nPer-category corrective feedback evaluation:');
console.log('─'.repeat(80));
console.log(
  'Category'.padEnd(22),
  'Bad samples'.padStart(12),
  'Detection rate'.padStart(16),
  'FP samples'.padStart(12),
  'False positive'.padStart(16),
);
console.log('─'.repeat(80));

let totalBad = 0, totalDetected = 0, totalGood = 0, totalFP = 0;

for (const cat of categories) {
  const s  = stats[cat];
  const dr = s.badTotal  > 0 ? (s.badDetected / s.badTotal  * 100).toFixed(1) + '%' : 'N/A';
  const fp = s.goodTotal > 0 ? (s.goodFP      / s.goodTotal * 100).toFixed(1) + '%' : 'N/A';
  console.log(
    cat.padEnd(22),
    String(s.badTotal).padStart(12),
    dr.padStart(16),
    String(s.goodTotal).padStart(12),
    fp.padStart(16),
  );
  totalBad      += s.badTotal;
  totalDetected += s.badDetected;
  totalGood     += s.goodTotal;
  totalFP       += s.goodFP;
}

console.log('─'.repeat(80));
const overallDR = (totalDetected / totalBad  * 100).toFixed(1) + '%';
const overallFP = (totalFP       / totalGood * 100).toFixed(1) + '%';
console.log(
  'OVERALL'.padEnd(22),
  String(totalBad).padStart(12),
  overallDR.padStart(16),
  String(totalGood).padStart(12),
  overallFP.padStart(16),
);
console.log('─'.repeat(80));
