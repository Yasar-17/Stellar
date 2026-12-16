export interface ConfidenceInterval {
  mean: number;
  marginOfError: number;
  lower: number;
  upper: number;
  n: number;
}

export interface PairedTTestResult {
  pValue: number;
  isSignificant: boolean;
  n: number;
  tStat: number;
  deltaMean: number;
}

// Two-tailed 95% Student's t critical values for df = 1..30 (alpha = 0.05).
const T_CRITICAL_95_BY_DF: readonly number[] = [
  0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16,
  2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052,
  2.048, 2.045, 2.042,
];

export const getTCritical95 = (df: number): number => {
  if (df <= 0) return 1.96;
  if (df < T_CRITICAL_95_BY_DF.length) {
    return T_CRITICAL_95_BY_DF[df];
  }
  return 1.96;
};

export const calculateMean = (values: number[]): number | null => {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, val) => acc + val, 0);
  return sum / values.length;
};

export const calculateStdDev = (values: number[], sample = true): number | null => {
  const n = values.length;
  if (n === 0 || (sample && n < 2)) return null;
  const mean = values.reduce((acc, val) => acc + val, 0) / n;
  const sqDiffs = values.reduce((acc, val) => acc + (val - mean) ** 2, 0);
  const denom = sample ? n - 1 : n;
  return Math.sqrt(sqDiffs / denom);
};

export const calculateConfidenceInterval95 = (values: number[]): ConfidenceInterval | null => {
  const n = values.length;
  if (n === 0) return null;
  const mean = values.reduce((acc, val) => acc + val, 0) / n;
  if (n === 1) {
    return {
      mean,
      marginOfError: 0,
      lower: mean,
      upper: mean,
      n: 1,
    };
  }
  const sd = calculateStdDev(values, true) ?? 0;
  const standardError = sd / Math.sqrt(n);
  const marginOfError = getTCritical95(n - 1) * standardError;
  return {
    mean,
    marginOfError,
    lower: mean - marginOfError,
    upper: mean + marginOfError,
    n,
  };
};

// Lanczos approximation for ln(Gamma(z)) used by Student's t CDF.
const logGamma = (z: number): number => {
  const coefficients = [
    76.18009172947146, -86.5053203294168, 24.01409824083091, -1.231739572450155,
    0.001208650973866179, -0.000005395239384953,
  ];
  let y = z;
  let tmp = z + 5.5;
  tmp -= (z + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < coefficients.length; j++) {
    y += 1;
    ser += coefficients[j] / y;
  }
  return -tmp + Math.log((Math.sqrt(2 * Math.PI) * ser) / z);
};

// Continued fraction evaluation for regularized incomplete beta I_x(a, b).
const betaContinuedFraction = (a: number, b: number, x: number): number => {
  const maxIterations = 200;
  const epsilon = 3e-7;
  const fpMin = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpMin) d = fpMin;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= maxIterations; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    h *= d * c;

    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < epsilon) {
      break;
    }
  }
  return h;
};

const incompleteBeta = (a: number, b: number, x: number): number => {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betaContinuedFraction(a, b, x)) / a;
  }
  return 1 - (bt * betaContinuedFraction(b, a, 1 - x)) / b;
};

export const studentTTwoSidedPValue = (absT: number, df: number): number => {
  if (!Number.isFinite(absT) || df <= 0) return 1;
  if (absT === 0) return 1;
  const x = df / (df + absT * absT);
  const p = incompleteBeta(df / 2, 0.5, x);
  return Math.max(0, Math.min(1, p));
};

export const pairedTTestPValue = (
  baseline: number[],
  candidate: number[],
  alpha = 0.05,
): PairedTTestResult | null => {
  const n = Math.min(baseline.length, candidate.length);
  if (n < 2) return null;

  const diffs: number[] = [];
  for (let i = 0; i < n; i++) {
    diffs.push(candidate[i] - baseline[i]);
  }

  const deltaMean = diffs.reduce((acc, d) => acc + d, 0) / n;
  const sd = calculateStdDev(diffs, true) ?? 0;

  if (sd === 0) {
    const pValue = deltaMean === 0 ? 1 : 0;
    return {
      pValue,
      isSignificant: pValue < alpha,
      n,
      tStat: deltaMean === 0 ? 0 : Math.sign(deltaMean) * Infinity,
      deltaMean,
    };
  }

  const tStat = deltaMean / (sd / Math.sqrt(n));
  const pValue = studentTTwoSidedPValue(Math.abs(tStat), n - 1);

  return {
    pValue,
    isSignificant: pValue < alpha,
    n,
    tStat,
    deltaMean,
  };
};

export const formatPValue = (pValue: number): string => {
  if (pValue < 0.001) return "p < 0.001";
  if (pValue < 0.01) return `p = ${pValue.toFixed(3)}`;
  return `p = ${pValue.toFixed(2)}`;
};
