/**
 * train_corrective_model.mjs
 * Trains a 9-way classifier:
 *   input  → 117 pose features (99 landmarks + 12 angles + 6 IMU)
 *            + 12 z-scores (joint deviation from step reference)
 *            + 74-dim step one-hot  =  203 total features
 *   output → which joint is wrong ("leftElbowAngle", …) or "none"
 *
 * Usage: node train_corrective_model.mjs
 */

import tf from '@tensorflow/tfjs-node';
import fs from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { computeJointAngles, JOINT_ANGLE_NAMES } from './pose_features.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BAD_FORM_DIR = '/Users/sruthi/Desktop/YOGA POSE PROJECT/bad_form_handoff';
const MODEL_DIR    = join(__dirname, 'tfjs_corrective_model');
const CONFIG_FILE  = join(__dirname, 'corrective_model_config.json');

// ── Constants ─────────────────────────────────────────────────────────────────
const JOINT_CLASSES   = [...JOINT_ANGLE_NAMES, 'none'];
const NUM_CLASSES     = JOINT_CLASSES.length; // 9
const LANDMARK_SIZE   = 99;
const ANGLE_SIZE      = 12;
const IMU_SIZE        = 6;
const POSE_FEAT_SIZE  = LANDMARK_SIZE + ANGLE_SIZE + IMU_SIZE; // 117

// ── Reference stats ───────────────────────────────────────────────────────────
const stepReferenceStats = JSON.parse(
    fs.readFileSync(join(__dirname, 'step_reference_stats.json'), 'utf8')
);
const ALL_STEP_LABELS = Object.keys(stepReferenceStats).sort();
const STEP_LABEL_SIZE = ALL_STEP_LABELS.length; // 74

const INPUT_SIZE = POSE_FEAT_SIZE + ANGLE_SIZE + STEP_LABEL_SIZE; // 203

function descriptorStdFloor(name) {
    return name.includes('Angle') ? 0.08 : 0.03;
}

function buildFeatureVector(row) {
    const features99 = row.features.slice(0, LANDMARK_SIZE);

    // 1. Full pose feature vector: landmarks + angles + IMU
    const angles = computeJointAngles(features99);
    const imu    = Array.isArray(row.imuFeatures) && row.imuFeatures.length === IMU_SIZE
        ? row.imuFeatures : new Array(IMU_SIZE).fill(0);
    const poseFeats = [...features99, ...angles, ...imu]; // 117

    // 2. Z-scores vs step reference (12) — explicit deviation signal
    const ref = stepReferenceStats[row.label];
    const zScores = JOINT_ANGLE_NAMES.map((name, i) => {
        const descriptor = ref?.descriptors?.[name];
        if (!descriptor) return 0;
        const spread = Math.max(descriptor.mad, descriptorStdFloor(name));
        return (angles[i] - descriptor.median) / spread;
    }); // 12

    // 3. Step one-hot (74) — tells model which step's norms to apply
    const stepOneHot = new Array(STEP_LABEL_SIZE).fill(0);
    const stepIdx = ALL_STEP_LABELS.indexOf(row.label);
    if (stepIdx >= 0) stepOneHot[stepIdx] = 1;

    return [...poseFeats, ...zScores, ...stepOneHot]; // 203
}

// ── Load all bad-form data ────────────────────────────────────────────────────
console.log('Loading bad-form data...');
const allRows = [];
for (let i = 1; i <= 6; i++) {
    allRows.push(...JSON.parse(
        fs.readFileSync(join(BAD_FORM_DIR, `bad_form_part${i}of6.json`), 'utf8')
    ));
}
// Additional standing-pose samples to boost correction accuracy
const additionalFile = join(__dirname, 'bad_form_additional_5800.json');
if (fs.existsSync(additionalFile)) {
    const extra = JSON.parse(fs.readFileSync(additionalFile, 'utf8'));
    allRows.push(...extra);
    console.log(`+ ${extra.length} additional standing-pose samples`);
}
console.log(`Loaded ${allRows.length} rows total`);

// ── Horizontal flip augmentation (mirror left↔right landmarks + swap joint names)
// Doubles the dataset, helps with left/right shoulder asymmetry
const LR_MIRROR_PAIRS = [
    [1,4],[2,5],[3,6],[7,8],[9,10],[11,12],[13,14],[15,16],
    [17,18],[19,20],[21,22],[23,24],[25,26],[27,28],[29,30],[31,32]
];
const JOINT_LR_MAP = {
    leftElbowAngle: 'rightElbowAngle', rightElbowAngle: 'leftElbowAngle',
    leftKneeAngle:  'rightKneeAngle',  rightKneeAngle:  'leftKneeAngle',
    leftHipAngle:   'rightHipAngle',   rightHipAngle:   'leftHipAngle',
    leftShoulderAngle: 'rightShoulderAngle', rightShoulderAngle: 'leftShoulderAngle',
    spineTiltAngle: 'spineTiltAngle', shoulderLineTiltAngle: 'shoulderLineTiltAngle',
};

function mirrorRow(row) {
    const lm = [...row.features.slice(0, 99)];
    for (const [a, b] of LR_MIRROR_PAIRS) {
        for (let k = 0; k < 3; k++) [lm[a*3+k], lm[b*3+k]] = [lm[b*3+k], lm[a*3+k]];
    }
    for (let i = 0; i < 33; i++) lm[i*3] = -lm[i*3];
    const mirroredJoint = row.error ? JOINT_LR_MAP[row.error.joint] ?? row.error.joint : null;
    return {
        ...row,
        features: lm,
        error: row.error ? { ...row.error, joint: mirroredJoint } : null,
        correction: row.correction ? { ...row.correction, joint: mirroredJoint } : null,
    };
}

const originalCount = allRows.length;
for (let i = 0; i < originalCount; i++) {
    const mirrored = mirrorRow(allRows[i]);
    if (stepReferenceStats[mirrored.label]) allRows.push(mirrored);
}
console.log(`After flip augmentation: ${allRows.length} rows (was ${originalCount})`);

// ── Build feature matrix ──────────────────────────────────────────────────────
console.log('Building feature vectors...');
const xs = [], ys = [], rowsMeta = [];
let skipped = 0;

for (const row of allRows) {
    if (!stepReferenceStats[row.label]) { skipped++; continue; }

    let classIdx;
    if (row.form === 'correct') {
        classIdx = NUM_CLASSES - 1; // "none"
    } else {
        classIdx = JOINT_CLASSES.indexOf(row.error.joint);
        if (classIdx === -1) { skipped++; continue; }
    }

    xs.push(buildFeatureVector(row));
    const oneHot = new Array(NUM_CLASSES).fill(0);
    oneHot[classIdx] = 1;
    ys.push(oneHot);
    rowsMeta.push({ form: row.form, joint: row.error?.joint, delta: row.error?.deltaDeg });
}

console.log(`Samples: ${xs.length}  (skipped ${skipped})`);
console.log(`Input size: ${INPUT_SIZE}\n`);

// ── Shuffle + stratified 85/15 split ─────────────────────────────────────────
const indices = Array.from({ length: xs.length }, (_, i) => i);
for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
}
const splitIdx = Math.floor(indices.length * 0.85);
const trainIdx = indices.slice(0, splitIdx);
const valIdx   = indices.slice(splitIdx);

const trainX = tf.tensor2d(trainIdx.map(i => xs[i]));
const trainY = tf.tensor2d(trainIdx.map(i => ys[i]));
const valX   = tf.tensor2d(valIdx.map(i => xs[i]));
const valY   = tf.tensor2d(valIdx.map(i => ys[i]));
const valMeta = valIdx.map(i => rowsMeta[i]);

console.log(`Train: ${trainIdx.length}  Val: ${valIdx.length}\n`);

// ── Model ─────────────────────────────────────────────────────────────────────
const model = tf.sequential();
model.add(tf.layers.dense({ units: 512, activation: 'relu', inputShape: [INPUT_SIZE] }));
model.add(tf.layers.dropout({ rate: 0.1 }));
model.add(tf.layers.dense({ units: 256, activation: 'relu' }));
model.add(tf.layers.dropout({ rate: 0.1 }));
model.add(tf.layers.dense({ units: 128, activation: 'relu' }));
model.add(tf.layers.dropout({ rate: 0.05 }));
model.add(tf.layers.dense({ units: 64, activation: 'relu' }));
model.add(tf.layers.dense({ units: NUM_CLASSES, activation: 'softmax' }));

model.compile({
    optimizer: tf.train.adam(0.0003),
    loss: 'categoricalCrossentropy',
    metrics: ['accuracy'],
});
model.summary();

// ── Train ─────────────────────────────────────────────────────────────────────
const EPOCHS = 200, PATIENCE = 20;
let bestValAcc = 0, bestWeights = null, patience = 0;

console.log('\nTraining...');
await model.fit(trainX, trainY, {
    epochs: EPOCHS,
    batchSize: 64,
    shuffle: true,
    validationData: [valX, valY],
    callbacks: {
        onEpochEnd: async (epoch, logs) => {
            const marker = logs.val_acc > bestValAcc ? ' ✓' : '';
            console.log(
                `Epoch ${String(epoch+1).padStart(3)}/${EPOCHS}` +
                ` — loss: ${logs.loss.toFixed(4)}  acc: ${logs.acc.toFixed(4)}` +
                ` — val_loss: ${logs.val_loss.toFixed(4)}  val_acc: ${logs.val_acc.toFixed(4)}${marker}`
            );
            if (logs.val_acc > bestValAcc) {
                bestValAcc = logs.val_acc;
                bestWeights = model.getWeights().map(w => w.clone());
                patience = 0;
            } else if (++patience >= PATIENCE) {
                console.log(`\nEarly stopping (best: ${(bestValAcc*100).toFixed(2)}%)`);
                model.stopTraining = true;
            }
        }
    }
});
if (bestWeights) model.setWeights(bestWeights);

// ── Evaluate ─────────────────────────────────────────────────────────────────
console.log('\nEvaluating on full dataset...');
const allIncorrect = allRows.filter(r => r.form === 'incorrect');
const allCorrect   = allRows.filter(r => r.form === 'correct');

const buckets  = { '<15': {hit:0,total:0}, '15-25': {hit:0,total:0}, '>25': {hit:0,total:0} };
const perJoint = {};
let totalHit = 0;

for (const row of allIncorrect) {
    if (!stepReferenceStats[row.label]) continue;
    const vec = buildFeatureVector(row);
    const t   = tf.tensor2d([vec]);
    const p   = model.predict(t);
    const idx = (await p.argMax(1).data())[0];
    t.dispose(); p.dispose();

    const predicted = JOINT_CLASSES[idx];
    const correct   = predicted === row.error.joint;
    const delta     = Math.abs(row.error.deltaDeg);
    const bucket    = delta < 15 ? '<15' : delta <= 25 ? '15-25' : '>25';

    buckets[bucket].total++;
    if (correct) { buckets[bucket].hit++; totalHit++; }

    if (!perJoint[row.error.joint]) perJoint[row.error.joint] = { hit:0, total:0 };
    perJoint[row.error.joint].total++;
    if (correct) perJoint[row.error.joint].hit++;
}

let fp = 0;
for (const row of allCorrect) {
    if (!stepReferenceStats[row.label]) continue;
    const vec = buildFeatureVector(row);
    const t   = tf.tensor2d([vec]);
    const p   = model.predict(t);
    const idx = (await p.argMax(1).data())[0];
    t.dispose(); p.dispose();
    if (JOINT_CLASSES[idx] !== 'none') fp++;
}

// ── Save ─────────────────────────────────────────────────────────────────────
fs.mkdirSync(MODEL_DIR, { recursive: true });
await model.save(`file://${MODEL_DIR}`);

const detectionRate = totalHit / allIncorrect.length;
const fpRate        = fp / allCorrect.length;

fs.writeFileSync(CONFIG_FILE, JSON.stringify({
    classes: JOINT_CLASSES,
    numClasses: NUM_CLASSES,
    inputSize: INPUT_SIZE,
    stepLabels: ALL_STEP_LABELS,
    valAccuracy: bestValAcc,
    detectionRate,
    falsePositiveRate: fpRate,
    trainedAt: new Date().toISOString(),
}, null, 2));

// ── Print ─────────────────────────────────────────────────────────────────────
console.log('\n' + '═'.repeat(62));
console.log('CORRECTIVE CLASSIFIER RESULTS');
console.log('═'.repeat(62));
console.log(`  Val accuracy:      ${(bestValAcc*100).toFixed(2)}%`);
console.log(`  Detection rate:    ${(detectionRate*100).toFixed(1)}%  (vs 40.8% rule-based)`);
console.log(`  False positive:    ${(fpRate*100).toFixed(1)}%  (vs 79.5% rule-based)`);

console.log('\nBy perturbation size:');
for (const [b, { hit, total }] of Object.entries(buckets)) {
    if (!total) continue;
    console.log(`  ${b.padEnd(8)}° — ${hit}/${total} (${(hit/total*100).toFixed(1)}%)`);
}
console.log('\nBy joint:');
for (const [j, { hit, total }] of Object.entries(perJoint)) {
    console.log(`  ${j.padEnd(22)} ${hit}/${total} (${(hit/total*100).toFixed(1)}%)`);
}
console.log(`\n✅ Model saved → ${MODEL_DIR}`);
console.log(`📄 Config saved → ${CONFIG_FILE}`);
