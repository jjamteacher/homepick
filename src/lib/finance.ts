import type { BudgetConfig, LoanConfig } from "../types";

export interface PurchaseSimulation {
  mode: "live" | "gap";
  priceMan: number;
  jeonseMan: number;
  acquisitionTaxMan: number; // 취득세 + 지방교육세 (85㎡ 이하 1주택 참고 기준)
  brokerageFeeMan: number; // 중개보수 상한 기준 (부가세 별도 참고)
  extraCostsMan: number; // 취득세 + 중개보수 + 인테리어 + 이사/등기
  maxLoanByLtvMan: number;
  appliedLoanMan: number; // 실제 필요한 대출금 (또는 0)
  totalCashNeededMan: number; // 집값 + 부대비용 - 대출(또는 전세보증금)
  cashSurplusMan: number; // 보유현금 - 필요현금 (양수=여유, 음수=부족)
  monthlyPaymentMan: number; // 원리금균등 월 상환액 (만 원)
}

/**
 * 1주택자 유상거래 취득세율 (85㎡ 이하 기준: 지방교육세 포함 1.1% ~ 3.3% 근사치)
 */
export function estimateAcquisitionTaxMan(priceMan: number): number {
  if (priceMan <= 0) return 0;
  let baseRate = 0.01; // 6억 이하 1%
  if (priceMan > 90000) {
    baseRate = 0.03; // 9억 초과 3%
  } else if (priceMan > 60000) {
    // 6억 초과 ~ 9억 이하: (취득가액(억) * 2/3 - 3) %
    const eok = priceMan / 10000;
    baseRate = ((eok * 2) / 3 - 3) / 100;
  }
  // 지방교육세는 취득세의 10% (총 1.1배)
  return Math.round(priceMan * baseRate * 1.1);
}

/**
 * 주택 매매 중개보수 상한요율 기준 (부가세 10% 포함 참고치)
 */
export function estimateBrokerageFeeMan(priceMan: number): number {
  if (priceMan <= 0) return 0;
  let rate = 0.004;
  if (priceMan < 20000) rate = 0.005;
  else if (priceMan < 90000) rate = 0.004;
  else if (priceMan < 120000) rate = 0.005;
  else if (priceMan < 150000) rate = 0.006;
  else rate = 0.007;
  return Math.round(priceMan * rate * 1.1);
}

/**
 * 원리금균등상환 월 납입액 (만 원)
 */
export function calcMonthlyMortgageMan(
  principalMan: number,
  annualRatePercent: number,
  termYears: number
): number {
  if (principalMan <= 0 || termYears <= 0) return 0;
  const n = termYears * 12;
  if (annualRatePercent <= 0) return Math.round(principalMan / n);
  const r = annualRatePercent / 100 / 12;
  const factor = Math.pow(1 + r, n);
  return Math.round((principalMan * (r * factor)) / (factor - 1));
}

export function simulatePurchase(
  priceMan: number,
  jeonseMan: number,
  budget: BudgetConfig,
  loan: LoanConfig,
  mode: "live" | "gap",
  includeInterior: boolean
): PurchaseSimulation {
  const acquisitionTaxMan = estimateAcquisitionTaxMan(priceMan);
  const brokerageFeeMan = estimateBrokerageFeeMan(priceMan);
  const interior = includeInterior && mode === "live" ? budget.interiorCostMan : 0;
  const extraCostsMan =
    acquisitionTaxMan + brokerageFeeMan + interior + budget.movingEtcCostMan;

  if (mode === "gap") {
    const gapPrincipal = Math.max(0, priceMan - jeonseMan);
    const totalCashNeededMan = gapPrincipal + extraCostsMan;
    return {
      mode,
      priceMan,
      jeonseMan,
      acquisitionTaxMan,
      brokerageFeeMan,
      extraCostsMan,
      maxLoanByLtvMan: 0,
      appliedLoanMan: 0,
      totalCashNeededMan,
      cashSurplusMan: budget.cashAvailableMan - totalCashNeededMan,
      monthlyPaymentMan: 0,
    };
  }

  const maxLoanByLtvMan = Math.min(
    Math.round(priceMan * (loan.ltvPercent / 100)),
    loan.maxLoanMan
  );
  // 보유 현금으로 최대한 커버하고 부족분만큼 대출(한도 내)
  const totalNeededBeforeLoan = priceMan + extraCostsMan;
  const neededLoan = Math.max(0, totalNeededBeforeLoan - budget.cashAvailableMan);
  const appliedLoanMan = Math.min(neededLoan, maxLoanByLtvMan);
  const totalCashNeededMan = totalNeededBeforeLoan - appliedLoanMan;
  const monthlyPaymentMan = calcMonthlyMortgageMan(
    appliedLoanMan,
    loan.interestRate,
    loan.termYears
  );

  return {
    mode,
    priceMan,
    jeonseMan,
    acquisitionTaxMan,
    brokerageFeeMan,
    extraCostsMan,
    maxLoanByLtvMan,
    appliedLoanMan,
    totalCashNeededMan,
    cashSurplusMan: budget.cashAvailableMan - totalCashNeededMan,
    monthlyPaymentMan,
  };
}
