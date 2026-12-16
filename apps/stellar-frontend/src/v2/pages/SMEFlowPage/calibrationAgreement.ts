import { FEEDBACK_SCORE_TYPE, Thread, Trace, TraceFeedbackScore } from "@/types/traces";

export interface PairedRating {
  itemId: string;
  metricName: string;
  humanValue: number;
  judgeValue: number;
  humanBucket: string;
  judgeBucket: string;
}

export interface MetricCalibrationStats {
  metricName: string;
  pairedCount: number;
  kappa: number;
  percentAgreement: number;
  pearsonR: number | null;
  meanHuman: number;
  meanJudge: number;
  meanAbsDiff: number;
  interpretation: string;
}

export interface QueueCalibrationSummary {
  totalPairedItems: number;
  overallKappa: number | null;
  overallAgreementPct: number | null;
  overallPearsonR: number | null;
  interpretation: string;
  metrics: MetricCalibrationStats[];
}

const isHumanSource = (source?: FEEDBACK_SCORE_TYPE | string): boolean =>
  source === FEEDBACK_SCORE_TYPE.ui;

const isJudgeSource = (source?: FEEDBACK_SCORE_TYPE | string): boolean =>
  source === FEEDBACK_SCORE_TYPE.online_scoring || source === FEEDBACK_SCORE_TYPE.sdk;

function bucketizeScore(value: number, allValuesInMetric: number[]): string {
  const maxVal = Math.max(...allValuesInMetric, 1);
  if (maxVal <= 1.0001 && Math.min(...allValuesInMetric, 0) >= 0) {
    // 0..1 continuous/binary scale -> 0.5 threshold or 3-tier if mid values present
    return value >= 0.5 ? "PASS" : "FAIL";
  }
  return String(Math.round(value));
}

export function interpretKappa(kappa: number | null): string {
  if (kappa === null || Number.isNaN(kappa)) return "Insufficient pairs";
  if (kappa >= 0.81) return "Almost Perfect";
  if (kappa >= 0.61) return "Substantial";
  if (kappa >= 0.41) return "Moderate";
  if (kappa >= 0.21) return "Fair";
  if (kappa >= 0) return "Slight";
  return "Poor";
}

export function computeCohensKappa(pairs: Array<{ humanBucket: string; judgeBucket: string }>): {
  kappa: number;
  percentAgreement: number;
} {
  const n = pairs.length;
  if (n === 0) {
    return { kappa: 0, percentAgreement: 0 };
  }

  let agreed = 0;
  const humanCounts: Record<string, number> = {};
  const judgeCounts: Record<string, number> = {};
  const labels = new Set<string>();

  for (const pair of pairs) {
    if (pair.humanBucket === pair.judgeBucket) {
      agreed += 1;
    }
    humanCounts[pair.humanBucket] = (humanCounts[pair.humanBucket] ?? 0) + 1;
    judgeCounts[pair.judgeBucket] = (judgeCounts[pair.judgeBucket] ?? 0) + 1;
    labels.add(pair.humanBucket);
    labels.add(pair.judgeBucket);
  }

  const po = agreed / n;
  let pe = 0;
  for (const label of labels) {
    const ph = (humanCounts[label] ?? 0) / n;
    const pj = (judgeCounts[label] ?? 0) / n;
    pe += ph * pj;
  }

  const kappa = pe >= 1 ? (po >= 1 ? 1 : 0) : (po - pe) / (1 - pe);
  return {
    kappa: Number(kappa.toFixed(4)),
    percentAgreement: Number((po * 100).toFixed(1)),
  };
}

function computePearsonR(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 2) return null;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  if (den === 0) return null;
  return Number((num / den).toFixed(4));
}

function extractScoresByMetric(
  feedbackScores: TraceFeedbackScore[] | undefined,
): Map<string, { human: number[]; judge: number[] }> {
  const byMetric = new Map<string, { human: number[]; judge: number[] }>();
  if (!feedbackScores) return byMetric;

  for (const score of feedbackScores) {
    const entry = byMetric.get(score.name) ?? { human: [], judge: [] };

    if (score.value_by_author && Object.keys(score.value_by_author).length > 0) {
      for (const authorScore of Object.values(score.value_by_author)) {
        if (isHumanSource(authorScore.source)) {
          entry.human.push(authorScore.value);
        } else if (isJudgeSource(authorScore.source)) {
          entry.judge.push(authorScore.value);
        }
      }
    } else if (isHumanSource(score.source)) {
      entry.human.push(score.value);
    } else if (isJudgeSource(score.source)) {
      entry.judge.push(score.value);
    }

    byMetric.set(score.name, entry);
  }
  return byMetric;
}

export function computeQueueCalibrationSummary(
  items: Array<Trace | Thread>,
): QueueCalibrationSummary {
  const rawPairsByMetric = new Map<
    string,
    Array<{ itemId: string; humanValue: number; judgeValue: number }>
  >();

  for (const item of items) {
    const byMetric = extractScoresByMetric(item.feedback_scores);
    for (const [metricName, vals] of byMetric.entries()) {
      if (vals.human.length === 0 || vals.judge.length === 0) continue;
      const meanHuman = vals.human.reduce((a, b) => a + b, 0) / vals.human.length;
      const meanJudge = vals.judge.reduce((a, b) => a + b, 0) / vals.judge.length;
      const arr = rawPairsByMetric.get(metricName) ?? [];
      arr.push({
        itemId: item.id,
        humanValue: meanHuman,
        judgeValue: meanJudge,
      });
      rawPairsByMetric.set(metricName, arr);
    }
  }

  const allPaired: PairedRating[] = [];
  const metrics: MetricCalibrationStats[] = [];

  for (const [metricName, pairs] of rawPairsByMetric.entries()) {
    const allVals = pairs.flatMap((p) => [p.humanValue, p.judgeValue]);
    const bucketed: PairedRating[] = pairs.map((p) => ({
      itemId: p.itemId,
      metricName,
      humanValue: p.humanValue,
      judgeValue: p.judgeValue,
      humanBucket: bucketizeScore(p.humanValue, allVals),
      judgeBucket: bucketizeScore(p.judgeValue, allVals),
    }));

    allPaired.push(...bucketed);
    const { kappa, percentAgreement } = computeCohensKappa(bucketed);
    const humanVals = bucketed.map((p) => p.humanValue);
    const judgeVals = bucketed.map((p) => p.judgeValue);
    const meanHuman = humanVals.reduce((a, b) => a + b, 0) / Math.max(1, humanVals.length);
    const meanJudge = judgeVals.reduce((a, b) => a + b, 0) / Math.max(1, judgeVals.length);
    const meanAbsDiff =
      bucketed.reduce((acc, p) => acc + Math.abs(p.humanValue - p.judgeValue), 0) /
      Math.max(1, bucketed.length);

    metrics.push({
      metricName,
      pairedCount: bucketed.length,
      kappa,
      percentAgreement,
      pearsonR: computePearsonR(humanVals, judgeVals),
      meanHuman: Number(meanHuman.toFixed(3)),
      meanJudge: Number(meanJudge.toFixed(3)),
      meanAbsDiff: Number(meanAbsDiff.toFixed(3)),
      interpretation: interpretKappa(kappa),
    });
  }

  if (allPaired.length === 0) {
    return {
      totalPairedItems: 0,
      overallKappa: null,
      overallAgreementPct: null,
      overallPearsonR: null,
      interpretation: "No paired Human vs Judge scores yet",
      metrics: [],
    };
  }

  const overall = computeCohensKappa(allPaired);
  const overallPearsonR = computePearsonR(
    allPaired.map((p) => p.humanValue),
    allPaired.map((p) => p.judgeValue),
  );

  return {
    totalPairedItems: allPaired.length,
    overallKappa: overall.kappa,
    overallAgreementPct: overall.percentAgreement,
    overallPearsonR,
    interpretation: interpretKappa(overall.kappa),
    metrics: metrics.sort((a, b) => b.pairedCount - a.pairedCount),
  };
}
