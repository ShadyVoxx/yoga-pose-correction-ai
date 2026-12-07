import * as tf from '@tensorflow/tfjs-node';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { computeJointAngles } from './pose_features.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function main() {
  const modelPath = `file://${join(__dirname, 'tfjs_model', 'model.json')}`;
  const dataPath  = join(__dirname, 'training_data.json');
  const labelsPath = join(__dirname, 'labels.json');

  console.log('Loading model from', modelPath);
  const model = await tf.loadLayersModel(modelPath);

  const cfg    = JSON.parse(readFileSync(join(__dirname, 'model_config.json')));
  const TOTAL  = cfg.totalFeatureSize;   // e.g. 105 (99 landmark + 6 IMU zeros)
  const raw    = JSON.parse(readFileSync(dataPath));
  const labels = JSON.parse(readFileSync(labelsPath));

  console.log(`Total samples: ${raw.length}  |  Classes: ${labels.length}`);

  // Build label→index map
  const labelIndex = {};
  labels.forEach((l, i) => labelIndex[l] = i);

  // Stratified 20% hold-out — same logic as train_model.js
  const byClass = {};
  raw.forEach(s => {
    if (!byClass[s.label]) byClass[s.label] = [];
    byClass[s.label].push(s);
  });

  const valSamples = [];
  Object.values(byClass).forEach(arr => {
    const n = Math.floor(arr.length * 0.2);
    valSamples.push(...arr.slice(-n));
  });

  console.log(`Val samples: ${valSamples.length}\n`);

  // Predict in batches
  const BATCH = 1000;
  const perPose = {};

  for (let i = 0; i < valSamples.length; i += BATCH) {
    const batch = valSamples.slice(i, i + BATCH);
    // Build the same 117-dim vector as train_model.js: landmarks + angles + IMU zeros
    const buildVec = (s) => {
        const lm = s.features.slice(0, 99);
        const angles = computeJointAngles(lm);
        const imu = s.imuFeatures?.length === 6 ? s.imuFeatures : new Array(6).fill(0);
        const vec = [...lm, ...angles, ...imu];
        // Fall back to zero-padding if model expects more (shouldn't happen)
        while (vec.length < TOTAL) vec.push(0);
        return vec.slice(0, TOTAL);
    };
    const xs = tf.tensor2d(batch.map(buildVec), [batch.length, TOTAL]);
    const preds = model.predict(xs);
    const predIdx = Array.from(await preds.argMax(1).data());
    xs.dispose(); preds.dispose();

    batch.forEach((s, j) => {
      const trueIdx = labelIndex[s.label];
      const poseName = s.label.replace(/_Step\d+$/, '');
      if (!perPose[poseName]) perPose[poseName] = { correct: 0, total: 0 };
      perPose[poseName].total++;
      if (predIdx[j] === trueIdx) perPose[poseName].correct++;
    });
  }

  // Print results
  console.log('Per-pose accuracy on validation set (20% stratified hold-out):');
  console.log('─'.repeat(70));
  console.log('Pose'.padEnd(45) + 'Correct'.padEnd(10) + 'Total'.padEnd(10) + 'Accuracy');
  console.log('─'.repeat(70));
  let totalCorrect = 0, totalAll = 0;
  Object.entries(perPose).sort((a,b) => a[0].localeCompare(b[0])).forEach(([pose, {correct, total}]) => {
    const acc = (correct / total * 100).toFixed(2);
    console.log(pose.padEnd(45) + String(correct).padEnd(10) + String(total).padEnd(10) + acc + '%');
    totalCorrect += correct; totalAll += total;
  });
  console.log('─'.repeat(70));
  console.log('OVERALL'.padEnd(45) + String(totalCorrect).padEnd(10) + String(totalAll).padEnd(10) + (totalCorrect/totalAll*100).toFixed(2) + '%');
}

main().catch(console.error);
