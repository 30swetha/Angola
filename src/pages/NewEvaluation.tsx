import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SegmentCode, BlockCode, Evaluation, LoanApplication, TelecomRechargeRecord, Equipment } from '../types';
import { DEFAULT_EQUIPMENT } from '../data/seedData';
import { getStoredEquipment, addCustomEquipment, deleteCustomEquipment, isSegmentEnabled } from '../lib/config';
import { calculateCreditScore, DEFAULT_POINT_RULES } from '../lib/scoring';
import { formatKz } from '../lib/money';
import { saveEvaluation } from '../lib/evaluations';
import { saveApplication, getActiveDraft, saveActiveDraft, clearActiveDraft, ApplicationDraft, getNextApplicationNo, getStoredApplications } from '../lib/loans';
import { useAuth } from '../context/AuthContext';
import { ScoreGauge } from '../components/ScoreGauge';
import { Modal } from '../components/Modal';
import {
  OnboardingSpot,
  StageIconCohorts,
  StageIconUsage,
  StageIconFeatures,
  StageIconAnomaly,
  StageIconPolicy,
} from '../components/Illustrations';
import { FetchProgressSequence, FetchStepItem } from '../components/FetchProgressSequence';
import { predictCustomerSegment } from '../lib/segmentationService';
import {
  lookupSubscribersInPostgres,
} from '../lib/dataSources';
import {
  CheckCircle2,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Check,
  AlertOctagon,
  Info,
  Smartphone,
  Landmark,
  Briefcase,
  Store,
  Home,
  Car,
  Bike,
  ShieldCheck,
  Send,
  Database,
  PackageCheck,
  X,
  Plus,
  Trash2,
  SlidersHorizontal,
  Lock,
  FileText,
} from 'lucide-react';

interface DataSourceTick {
  source: string;
  found: boolean;
  tag: string;
  count: number;
}

export const NewEvaluation: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { currentUser } = useAuth();

  // Wizard Step (1 to 6)
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [maxCompletedStep, setMaxCompletedStep] = useState<number>(1);
  const [showHowItWorks, setShowHowItWorks] = useState<boolean>(true);
  const [activeDraft, setActiveDraft] = useState<ApplicationDraft | null>(() => getActiveDraft());

  // Step 1: Customer Details & Data Sources Check
  const [customer, setCustomer] = useState({
    fullName: '',
    email: '',
    msisdn: '',
    nationalId: '',
    dateOfBirth: '1995-01-01',
    simActivationDate: '2022-03-10',
    idSimMatch: true,
    maritalStatus: 'single',
    occupation: 'independent',
    city: 'Luanda',
    dominantRegion6m: 'Luanda',
  });

  // Live PostgreSQL Subscribers State
  const [pgSubscribers, setPgSubscribers] = useState<any[]>([]);
  const [matchedPgSubscriber, setMatchedPgSubscriber] = useState<any | null>(null);

  const [isCheckingSources, setIsCheckingSources] = useState<boolean>(false);
  const [checkStepIdx, setCheckStepIdx] = useState<number>(6);
  const [sourceTicks, setSourceTicks] = useState<DataSourceTick[]>([
    { source: 'Unitel Telecom CDR', found: true, tag: 'From Unitel', count: 30 },
    { source: 'Unitel Money Wallet', found: true, tag: 'From Unitel Money', count: 14 },
    { source: 'Interbank Gateway (BFA/BAI)', found: false, tag: 'No record', count: 0 },
    { source: 'National Motor Registry', found: true, tag: 'From Registry (demo)', count: 1 },
    { source: 'ENDE Electricity Grid', found: true, tag: 'From Utility (demo)', count: 12 },
    { source: 'Civil ID & SIM Match', found: true, tag: 'Verified Match', count: 1 },
  ]);

  // Step 2: Segment 4 Big Tiles & Wallet Switch
  const [segmentQuestions, setSegmentQuestions] = useState({
    isSalaried: false,
    isTrader: false,
    hasBankAccount: false,
    hasWalletApp: true,
  });
  const [walletAvailable, setWalletAvailable] = useState<boolean>(true);
  const [resolvedSegment, setResolvedSegment] = useState<SegmentCode>('S3');

  // Step 3: Parameter Inputs & Active Tab
  const [activeBlock, setActiveBlock] = useState<BlockCode>('P');
  const rechargeView: 'month' | 'quarter' = 'month';
  const rechargeHistory: TelecomRechargeRecord[] = [];
  const [parameterInputs, setParameterInputs] = useState<Record<string, any>>({
    id_sim_match: 'yes',
    employment_status: 'other',
    time_in_activity_months: 18,
    sim_tenure_months: 30,
    topup_months_of_12: 11,
    recharges_per_month: 3,
    recharge_value_per_month_kz: 4500,
    recharge_value_per_quarter_kz: 13500,
    recharge_view: 'month',
    spend_stability: 'stable',
    active_days_per_month: 16,
    airtime_loan_repayment: '80-99%_repaid',
    wallet_months_active: 14,
    wallet_inflow_months_of_12: 10,
    avg_monthly_inflow_kz: 120000,
    bill_payments_via_wallet: 'sometimes',
    wallet_balance_stability: 'medium',
    wallet_loan_repayment: '80-99%_repaid',
  });

  // Step 4: Assets (Bonus Only) and Income Band
  const [assets, setAssets] = useState<{
    house: 'yes' | 'no' | 'skip';
    land_title: 'yes' | 'no' | 'skip';
    two_wheeler: 'yes' | 'no' | 'skip';
    car: 'yes' | 'no' | 'skip';
  }>({
    house: 'no',
    land_title: 'no',
    two_wheeler: 'yes',
    car: 'no',
  });
  const [incomeBandCode, setIncomeBandCode] = useState<number>(3);
  const [customIncomeKz, setCustomIncomeKz] = useState<string>('');

  // Step 6: Loan Equipment Selection & EMI
  const [equipmentList, setEquipmentList] = useState<Equipment[]>(() => getStoredEquipment());
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<string>(() => {
    const list = getStoredEquipment();
    return list[0]?.id || 'e-1';
  });
  const [selectedTermMonths, setSelectedTermMonths] = useState<number>(6);
  const [isSubmittingLoan, setIsSubmittingLoan] = useState<boolean>(false);
  const [submittedApp, setSubmittedApp] = useState<LoanApplication | null>(null);
  const [showEmailPreviewModal, setShowEmailPreviewModal] = useState<boolean>(false);

  // Customize Equipment Modal & Input State
  const [isCustomEquipmentModalOpen, setIsCustomEquipmentModalOpen] = useState<boolean>(false);
  const [customEqName, setCustomEqName] = useState<string>('');
  const [customEqCategory, setCustomEqCategory] = useState<string>('Smartphone');
  const [customEqPriceKz, setCustomEqPriceKz] = useState<string>('');
  const [customEqError, setCustomEqError] = useState<string>('');

  // Compute live age and SIM tenure (Single source of truth is activation date)
  const calculateAge = (dob: string) => {
    if (!dob) return 25;
    const birth = new Date(dob);
    if (isNaN(birth.getTime())) return 25;
    const diff = Date.now() - birth.getTime();
    return Math.floor(diff / (1000 * 60 * 60 * 24 * 365.25));
  };

  const calculateSimTenureMonths = (activationDate?: string): number => {
    if (!activationDate) return 0;
    const act = new Date(activationDate);
    if (isNaN(act.getTime())) return 0;
    const now = new Date();
    if (act > now) return 0; // future date invalid
    let months = (now.getFullYear() - act.getFullYear()) * 12 + (now.getMonth() - act.getMonth());
    if (now.getDate() < act.getDate()) months--;
    return Math.max(0, months);
  };

  const applicantAge = calculateAge(customer.dateOfBirth);
  const simTenureMonths = calculateSimTenureMonths(customer.simActivationDate);
  const isUnderAge = applicantAge < 18;
  const isIdMismatch = customer.idSimMatch === false;

  // Resume draft from URL parameter ?resume=true
  useEffect(() => {
    const draft = getActiveDraft();
    if (draft) {
      setActiveDraft(draft);
      if (searchParams.get('resume') === 'true') {
        applyDraft(draft);
      }
    }
  }, [searchParams]);

  const applyDraft = (draft: ApplicationDraft) => {
    if (draft.customer) {
      setCustomer({
        fullName: draft.customer.fullName || '',
        email: draft.customer.email || 'bhargownarravula777@gmail.com',
        msisdn: draft.customer.phone || '',
        nationalId: draft.customer.nationalId || '',
        dateOfBirth: draft.customer.dob || '1995-01-01',
        simActivationDate: draft.customer.simActivationDate || '2022-01-01',
        idSimMatch: true,
        maritalStatus: 'single',
        occupation: 'independent',
        city: 'Luanda',
        dominantRegion6m: 'Luanda',
      });
    }
    if (draft.selectedSegment) {
      setResolvedSegment(draft.selectedSegment as SegmentCode);
    }
    if (draft.walletAvailable !== undefined) {
      setWalletAvailable(draft.walletAvailable);
    }
    if (draft.parameterInputs) {
      setParameterInputs(draft.parameterInputs);
    }
    if (draft.assets) {
      setAssets(draft.assets);
    }
    if (draft.incomeBandCode) {
      setIncomeBandCode(draft.incomeBandCode);
    }
    if (draft.statedIncomeKz) {
      setCustomIncomeKz(String(draft.statedIncomeKz));
    }
    if (draft.selectedEquipmentId) {
      setSelectedEquipmentId(draft.selectedEquipmentId);
    }
    if (draft.termMonths) {
      setSelectedTermMonths(draft.termMonths);
    }
    if (draft.activeBlock) {
      setActiveBlock(draft.activeBlock as BlockCode);
    }
    if (draft.step) {
      setCurrentStep(draft.step);
      setMaxCompletedStep((prev) => Math.max(prev, draft.step));
    }
    setActiveDraft(null);
  };

  const handleDiscardDraft = () => {
    clearActiveDraft();
    setActiveDraft(null);
  };

  // Auto-save draft snapshot to storage and application store
  const saveDraftSnapshot = (overrides?: Partial<any>) => {
    const cust = overrides?.customer || customer;
    if (!cust.fullName || !cust.fullName.trim()) return;

    saveActiveDraft({
      id: `app-draft-${cust.msisdn ? cust.msisdn.replace(/\D/g, '') : Date.now()}`,
      step: overrides?.currentStep ?? currentStep,
      activeBlock: overrides?.activeBlock ?? activeBlock,
      customer: {
        fullName: cust.fullName,
        phone: cust.msisdn,
        nationalId: cust.nationalId,
        dob: cust.dateOfBirth,
        simActivationDate: cust.simActivationDate,
        email: cust.email,
      },
      selectedSegment: overrides?.resolvedSegment ?? resolvedSegment,
      walletAvailable: overrides?.walletAvailable ?? walletAvailable,
      parameterInputs: {
        ...(overrides?.parameterInputs ?? parameterInputs),
        sim_tenure_months: simTenureMonths,
      },
      assets: overrides?.assets ?? assets,
      incomeBandCode: overrides?.incomeBandCode ?? incomeBandCode,
      statedIncomeKz: overrides?.customIncomeKz ? Number(overrides.customIncomeKz) : (customIncomeKz ? Number(customIncomeKz) : undefined),
      selectedEquipmentId: overrides?.selectedEquipmentId ?? selectedEquipmentId,
      termMonths: overrides?.selectedTermMonths ?? selectedTermMonths,
      rechargeView,
      updatedAt: new Date().toISOString(),
    });
  };

  // Derive resolved segment from ML segmentation (with silent rule-based fallback)
  useEffect(() => {
    let fallback: SegmentCode = 'S1';
    let walletLevel = 0;
    if (segmentQuestions.isSalaried) {
      fallback = 'S7';
      walletLevel = 2;
    } else if (segmentQuestions.isTrader) {
      fallback = 'S8';
      walletLevel = 3;
    } else if (segmentQuestions.hasBankAccount) {
      fallback = 'S5';
      walletLevel = 1;
    } else if (segmentQuestions.hasWalletApp && walletAvailable) {
      fallback = 'S3';
      walletLevel = 2;
    } else {
      fallback = 'S1';
      walletLevel = 0;
    }

    const simMonths = customer.simActivationDate
      ? Math.max(1, Math.round((Date.now() - new Date(customer.simActivationDate).getTime()) / (1000 * 60 * 60 * 24 * 30.4)))
      : 24;

    const mlFeatures = {
      sim_age_months: simMonths,
      topup_regularity: 0.85,
      avg_monthly_topup_kz: 25000,
      spend_stability: 0.8,
      airtime_loans_repaid_ratio: 0.95,
      wallet_level: walletLevel,
    };

    predictCustomerSegment(mlFeatures, fallback)
      .then((res) => {
        setResolvedSegment(res.segmentCode);
      })
      .catch(() => {
        setResolvedSegment(fallback);
      });
  }, [segmentQuestions, walletAvailable, customer.simActivationDate]);

  // Compute scoring dynamically
  const liveScoringResult = useMemo(() => {
    const statedIncome = customIncomeKz ? parseInt(customIncomeKz.replace(/[^0-9]/g, ''), 10) : undefined;
    const selectedEq = equipmentList.find((eq) => eq.id === selectedEquipmentId) || equipmentList[0] || DEFAULT_EQUIPMENT[0];

    return calculateCreditScore({
      segmentCode: resolvedSegment,
      walletAvailable,
      parameterInputs: {
        ...parameterInputs,
        id_sim_match: customer.idSimMatch ? 'yes' : 'no',
        sim_tenure_months: simTenureMonths,
      },
      assets,
      dominantRegion6m: customer.dominantRegion6m || 'Luanda',
      city: customer.city || 'Luanda',
      incomeBandCode,
      statedIncomeKz: statedIncome,
      equipmentPriceKz: selectedEq.price_kz,
      termMonths: selectedTermMonths,
      customerMeta: {
        dateOfBirth: customer.dateOfBirth,
        simActivationDate: customer.simActivationDate,
        simTenureMonths,
        idSimMatch: customer.idSimMatch,
      },
    });
  }, [
    resolvedSegment,
    walletAvailable,
    parameterInputs,
    assets,
    incomeBandCode,
    customIncomeKz,
    equipmentList,
    selectedEquipmentId,
    selectedTermMonths,
    customer,
    simTenureMonths,
  ]);

  useEffect(() => {
    lookupSubscribersInPostgres('')
      .then((rows) => setPgSubscribers(rows))
      .catch(() => setPgSubscribers([]));
  }, []);

  // Quick PostgreSQL subscriber loader
  const handleLoadPgSubscriber = async (sub: any) => {
    if (!sub) return;
    setMatchedPgSubscriber(sub);
    setCustomer((prev) => ({
      ...prev,
      fullName: prev.fullName || `Subscriber ${(sub.msisdn_hash || sub.imsi_hash).slice(0, 8)}`,
      msisdn: sub.msisdn_hash || sub.imsi_hash,
      city: sub.home_city || 'Luanda',
      dominantRegion6m: sub.home_city || 'Luanda',
    }));
    await runDataSourceCheck(sub.msisdn_hash || sub.imsi_hash, sub);
  };

  // Run real PostgreSQL data source check
  const runDataSourceCheck = async (rawQuery: string, existingSub?: any) => {
    setIsCheckingSources(true);
    setCheckStepIdx(1);
    let step = 1;
    const stepTimer = setInterval(() => {
      step = Math.min(5, step + 1);
      setCheckStepIdx(step);
    }, 100);
    try {
      let sub = existingSub;
      if (!sub) {
        const items = await lookupSubscribersInPostgres(rawQuery);
        sub = items[0] || null;
      }
      setMatchedPgSubscriber(sub);

      if (sub) {
        const seg = (sub.layer1_segment as SegmentCode) || 'S3';
        setResolvedSegment(seg);
        setSegmentQuestions({
          isSalaried: seg === 'S7',
          isTrader: seg === 'S8',
          hasBankAccount: seg === 'S5' || seg === 'S7',
          hasWalletApp: seg === 'S3' || seg === 'S7' || seg === 'S8' || Number(sub.wallet_level ?? 0) > 0,
        });
        setParameterInputs((prev) => ({
          ...prev,
          sim_tenure_months: Math.round(Number(sub.sim_age_months ?? sub.tenure_months ?? 12)),
          topup_months_of_12: Math.round(Number(sub.topup_regularity ?? 0.5) * 12),
          monthly_spend_kz: Number(sub.avg_monthly_topup_kz ?? sub.arpu_inr ?? 10000),
          airtime_repayment_rate: Number(sub.airtime_loans_repaid_ratio ?? 1.0),
        }));

        setSourceTicks([
          {
            source: 'ref_subscriber',
            found: true,
            tag: `${sub.home_city || 'Angola'} • ${sub.tenure_months ?? 0}m`,
            count: Number(sub.tenure_months ?? 1),
          },
          {
            source: 'subscriber_features',
            found: sub.network_sessions_count !== null && sub.network_sessions_count !== undefined,
            tag: sub.network_sessions_count ? `${sub.network_sessions_count} sessions` : 'Pending features',
            count: Number(sub.network_sessions_count ?? 0),
          },
          {
            source: 'Dual Segmentation',
            found: Boolean(sub.layer1_segment),
            tag: `${sub.layer1_segment || '—'} / ${sub.layer2_segment || '—'}`,
            count: 2,
          },
          {
            source: 'Anomaly Detector',
            found: sub.anomaly_score !== null && sub.anomaly_score !== undefined,
            tag: sub.anomaly_score !== undefined && sub.anomaly_score !== null ? `Score ${Number(sub.anomaly_score).toFixed(3)}` : 'Not scored',
            count: sub.fraud_flag ? 1 : 0,
          },
          {
            source: 'Forecast Model',
            found: sub.early_warning_score !== null && sub.early_warning_score !== undefined,
            tag: sub.early_warning_score !== undefined && sub.early_warning_score !== null ? `EW ${Number(sub.early_warning_score).toFixed(3)}` : 'Not scored',
            count: 1,
          },
          {
            source: 'PPO RL Policy',
            found: Boolean(sub.rl_action_label),
            tag: sub.rl_action_label || 'Pending RL',
            count: sub.rl_credit_limit_kz ? 1 : 0,
          },
        ]);
      } else {
        setSourceTicks([
          { source: 'ref_subscriber', found: false, tag: 'No Postgres match', count: 0 },
          { source: 'subscriber_features', found: false, tag: 'Manual entry', count: 0 },
          { source: 'Dual Segmentation', found: true, tag: resolvedSegment, count: 1 },
          { source: 'Anomaly Detector', found: false, tag: 'Not scored', count: 0 },
          { source: 'Forecast Model', found: false, tag: 'Not scored', count: 0 },
          { source: 'PPO RL Policy', found: false, tag: 'Form fallback', count: 0 },
        ]);
      }
    } finally {
      clearInterval(stepTimer);
      setCheckStepIdx(6);
      setIsCheckingSources(false);
      setMaxCompletedStep((prev) => Math.max(prev, 1));
    }
  };

  // Determine active blocks for current segment (Filtered by Admin Segment Switches)
  const segmentActiveBlocks: BlockCode[] = useMemo(() => {
    let raw: BlockCode[] = ['P', 'T'];
    switch (resolvedSegment) {
      case 'S1':
        raw = ['P', 'T'];
        break;
      case 'S3':
        raw = walletAvailable ? ['P', 'T', 'W'] : ['P', 'T'];
        break;
      case 'S5':
        raw = ['P', 'T', 'B', 'X'];
        break;
      case 'S7':
      case 'S8':
        raw = walletAvailable ? ['P', 'T', 'W', 'B', 'X'] : ['P', 'T', 'B', 'X'];
        break;
      default:
        raw = ['P', 'T'];
        break;
    }
    return raw.filter((code) => isSegmentEnabled(code));
  }, [resolvedSegment, walletAvailable]);

  // Keep active tab on an enabled block
  useEffect(() => {
    if (!segmentActiveBlocks.includes(activeBlock)) {
      setActiveBlock(segmentActiveBlocks[0] || 'P');
    }
  }, [segmentActiveBlocks, activeBlock]);

  // Helper to step navigation
  const goToStep = (stepNumber: number) => {
    if (stepNumber <= maxCompletedStep + 1) {
      setCurrentStep(stepNumber);
      setMaxCompletedStep((prev) => Math.max(prev, stepNumber));
      saveDraftSnapshot({ currentStep: stepNumber });
    }
  };

  // Block completion & locking checks (Change Request v3)
  const isBlockComplete = (blk: BlockCode): boolean => {
    switch (blk) {
      case 'P':
        return (
          parameterInputs.id_sim_match !== undefined && parameterInputs.id_sim_match !== '' &&
          parameterInputs.employment_status !== undefined && parameterInputs.employment_status !== '' &&
          parameterInputs.time_in_activity_months !== undefined && parameterInputs.time_in_activity_months !== ''
        );
      case 'T':
        return (
          simTenureMonths !== undefined &&
          parameterInputs.topup_months_of_12 !== undefined && parameterInputs.topup_months_of_12 !== '' &&
          parameterInputs.recharges_per_month !== undefined && parameterInputs.recharges_per_month !== '' &&
          parameterInputs.recharge_value_per_month_kz !== undefined && parameterInputs.recharge_value_per_month_kz !== '' &&
          parameterInputs.spend_stability !== undefined && parameterInputs.spend_stability !== '' &&
          parameterInputs.airtime_loan_repayment !== undefined && parameterInputs.airtime_loan_repayment !== ''
        );
      case 'W':
        return (
          parameterInputs.wallet_months_active !== undefined && parameterInputs.wallet_months_active !== '' &&
          parameterInputs.wallet_inflow_months_of_12 !== undefined && parameterInputs.wallet_inflow_months_of_12 !== '' &&
          parameterInputs.avg_monthly_inflow_kz !== undefined && parameterInputs.avg_monthly_inflow_kz !== '' &&
          parameterInputs.bill_payments_via_wallet !== undefined && parameterInputs.bill_payments_via_wallet !== ''
        );
      case 'B':
        return (
          parameterInputs.account_age_months !== undefined && parameterInputs.account_age_months !== '' &&
          parameterInputs.credits_months_of_12 !== undefined && parameterInputs.credits_months_of_12 !== '' &&
          parameterInputs.returned_payments_12m !== undefined && parameterInputs.returned_payments_12m !== ''
        );
      case 'X':
        return (
          parameterInputs.utility_bills_on_time !== undefined && parameterInputs.utility_bills_on_time !== '' &&
          parameterInputs.nif_standing !== undefined && parameterInputs.nif_standing !== ''
        );
      default:
        return true;
    }
  };

  const isBlockUnlocked = (blk: BlockCode): boolean => {
    const idx = segmentActiveBlocks.indexOf(blk);
    if (idx <= 0) return true;
    for (let i = 0; i < idx; i++) {
      if (!isBlockComplete(segmentActiveBlocks[i])) return false;
    }
    return true;
  };

  const currentBlockIdx = segmentActiveBlocks.indexOf(activeBlock);
  const isLastBlock = currentBlockIdx >= segmentActiveBlocks.length - 1;
  const isFirstBlock = currentBlockIdx <= 0;

  const nextBlockCode = !isLastBlock ? segmentActiveBlocks[currentBlockIdx + 1] : null;
  const prevBlockCode = !isFirstBlock ? segmentActiveBlocks[currentBlockIdx - 1] : null;

  const getBlockName = (code: BlockCode | null) => {
    switch (code) {
      case 'P': return 'Personal details';
      case 'T': return 'Telecom details';
      case 'W': return 'Wallet details';
      case 'B': return 'Bank details';
      case 'X': return 'Alternative details';
      default: return 'Details';
    }
  };

  const nextButtonLabel = isLastBlock
    ? 'Continue to Assets and income'
    : `Continue to ${getBlockName(nextBlockCode)}`;

  const backButtonLabel = isFirstBlock
    ? 'Back to Segment selection'
    : `Back to ${getBlockName(prevBlockCode)}`;

  const handleNextBlock = () => {
    if (isLastBlock) {
      goToStep(4);
    } else if (nextBlockCode) {
      setActiveBlock(nextBlockCode);
      saveDraftSnapshot({ activeBlock: nextBlockCode });
    }
  };

  const handlePrevBlock = () => {
    if (isFirstBlock) {
      goToStep(2);
    } else if (prevBlockCode) {
      setActiveBlock(prevBlockCode);
      saveDraftSnapshot({ activeBlock: prevBlockCode });
    }
  };

  // Live Points Earned Helper for a Parameter
  const getParamPoints = (key: string, value: any): number => {
    const rules = DEFAULT_POINT_RULES[key];
    if (!rules || value === undefined || value === null || value === '') return 0;

    const valStr = String(value).toLowerCase();
    const valNum = typeof value === 'number' ? value : parseFloat(valStr);

    for (const rule of rules) {
      if (rule.option_key && rule.option_key.toLowerCase() === valStr) {
        return rule.points;
      }
      if (!isNaN(valNum) && rule.min_value !== undefined && rule.max_value !== undefined) {
        if (valNum >= rule.min_value && valNum < rule.max_value) {
          return rule.points;
        }
      }
    }
    return 0;
  };

  // Handle Equipment Loan Submission
  const handleSubmitLoan = async () => {
    if (!liveScoringResult) return;
    setIsSubmittingLoan(true);

    const selectedEq = equipmentList.find((eq) => eq.id === selectedEquipmentId) || equipmentList[0] || DEFAULT_EQUIPMENT[0];
    const newEvalId = `eval-${Date.now()}`;

    const newEval: Evaluation = {
      id: newEvalId,
      customer_id: `cust-${Date.now()}`,
      analyst_id: '00000000-0000-0000-0000-000000000001',
      segment_code: resolvedSegment,
      segment_overridden: false,
      config_version_id: 'v1.0-default',
      wallet_available: walletAvailable,
      income_band_code: incomeBandCode,
      income_source: customIncomeKz ? 'stated' : 'estimated',
      status: 'scored',
      created_at: new Date().toISOString(),
      customer: {
        id: `cust-${Date.now()}`,
        full_name: customer.fullName || 'Subscriber',
        email: customer.email,
        msisdn: customer.msisdn,
        national_id_masked: customer.nationalId
          ? `*******${customer.nationalId.slice(-4)}`
          : '*******XX00',
        date_of_birth: customer.dateOfBirth,
        sim_activation_date: customer.simActivationDate,
      },
      results: {
        evaluation_id: newEvalId,
        block_points: {
          P: {
            rawPoints: liveScoringResult.blockScores.P.basePoints,
            earnedPoints: liveScoringResult.blockScores.P.earnedPoints,
            availableParams: liveScoringResult.blockScores.P.availableParamsCount,
          },
          T: {
            rawPoints: liveScoringResult.blockScores.T.basePoints,
            earnedPoints: liveScoringResult.blockScores.T.earnedPoints,
            availableParams: liveScoringResult.blockScores.T.availableParamsCount,
          },
          W: {
            rawPoints: liveScoringResult.blockScores.W.basePoints,
            earnedPoints: liveScoringResult.blockScores.W.earnedPoints,
            availableParams: liveScoringResult.blockScores.W.availableParamsCount,
          },
          B: {
            rawPoints: liveScoringResult.blockScores.B.basePoints,
            earnedPoints: liveScoringResult.blockScores.B.earnedPoints,
            availableParams: liveScoringResult.blockScores.B.availableParamsCount,
          },
          X: {
            rawPoints: liveScoringResult.blockScores.X.basePoints,
            earnedPoints: liveScoringResult.blockScores.X.earnedPoints,
            availableParams: liveScoringResult.blockScores.X.availableParamsCount,
          },
          A: { rawPoints: 6, earnedPoints: liveScoringResult.assetBonus, availableParams: 4 },
        },
        asset_bonus: liveScoringResult.assetBonus,
        total_points: liveScoringResult.totalPoints,
        score: Number(matchedPgSubscriber?.anomaly_score ?? 0),
        band_label: matchedPgSubscriber?.rl_action_label || 'ML_EVALUATED',
        confidence: liveScoringResult.dataConfidence,
        overlay_flags: liveScoringResult.overlayFlags.map((f) => ({
          ruleKey: f.ruleKey,
          action: f.action,
          note: f.note,
        })),
        reasons: liveScoringResult.positiveReasons,
        limit_kz: Number(matchedPgSubscriber?.rl_credit_limit_kz ?? liveScoringResult.limitKz),
        limit_cap_applied: liveScoringResult.limitCapApplied,
        score_version: 'ml-pipeline-v2',
        computed_at: liveScoringResult.computedAt,
      },
    };

    saveEvaluation(newEval);

    const monthlyEmiVal = Math.round(selectedEq.price_kz / selectedTermMonths);
    const emiShareVal = Math.round((monthlyEmiVal / (incomeEstimateKz || 1)) * 1000) / 10;
    const newAppId = `app-${Date.now()}`;
    const nextApplicationNo = getNextApplicationNo(getStoredApplications(true));

    const newApp: LoanApplication = {
      id: newAppId,
      applicationNo: nextApplicationNo,
      evaluation_id: newEvalId,
      equipment_id: selectedEq.id,
      price_kz: selectedEq.price_kz,
      term_months: selectedTermMonths,
      rate_pct: 0,
      monthly_emi_kz: monthlyEmiVal,
      emi_share_pct: emiShareVal,
      status: 'submitted',
      submitted_by: currentUser?.user_id || currentUser?.id || '00000000-0000-0000-0000-000000000001',
      submitted_at: new Date().toISOString(),
      evaluation: newEval,
      equipment: selectedEq,
    };

    saveApplication(newApp, customer.email);
    setSubmittedApp(newApp);
    setIsSubmittingLoan(false);
    setShowEmailPreviewModal(true);
  };

  // Add Custom Equipment Handler
  const handleAddCustomEquipment = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmedName = customEqName.trim();
    if (!trimmedName) {
      setCustomEqError('Please enter an equipment or device name.');
      return;
    }
    const cleanPrice = parseInt(customEqPriceKz.replace(/[^0-9]/g, ''), 10);
    if (isNaN(cleanPrice) || cleanPrice <= 0) {
      setCustomEqError('Please enter a valid price in Kz (greater than 0).');
      return;
    }

    const newEq = addCustomEquipment(
      {
        name: trimmedName,
        category: customEqCategory,
        price_kz: cleanPrice,
      },
      customer.fullName ? `${customer.fullName} (Front Desk)` : 'Front Desk'
    );

    const freshCatalog = getStoredEquipment();
    setEquipmentList(freshCatalog);
    setSelectedEquipmentId(newEq.id);
    setIsCustomEquipmentModalOpen(false);
    setCustomEqName('');
    setCustomEqPriceKz('');
    setCustomEqCategory('Smartphone');
    setCustomEqError('');
  };

  // Delete Custom Equipment Handler
  const handleDeleteCustomEquipment = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const updatedCatalog = deleteCustomEquipment(id, customer.fullName || 'Front Desk');
    setEquipmentList(updatedCatalog);
    if (selectedEquipmentId === id) {
      const fallback = updatedCatalog[0]?.id || DEFAULT_EQUIPMENT[0].id;
      setSelectedEquipmentId(fallback);
    }
  };

  const stepsList = [
    { num: 1, label: 'Customer' },
    { num: 2, label: 'Segment' },
    { num: 3, label: 'Details' },
    { num: 4, label: 'Assets & Income' },
    { num: 5, label: 'Evaluation' },
    { num: 6, label: 'Loan' },
  ];

  const selectedEquipment = equipmentList.find((eq) => eq.id === selectedEquipmentId) || equipmentList[0] || DEFAULT_EQUIPMENT[0];
  const monthlyEmi = Math.round(selectedEquipment.price_kz / selectedTermMonths);
  const incomeEstimateKz = customIncomeKz
    ? parseInt(customIncomeKz.replace(/[^0-9]/g, ''), 10)
    : incomeBandCode === 1
      ? 35000
      : incomeBandCode === 2
        ? 75000
        : incomeBandCode === 3
          ? 150000
          : incomeBandCode === 4
            ? 350000
            : incomeBandCode === 5
              ? 750000
              : 1200000;
  const emiSharePct = Math.round((monthlyEmi / (incomeEstimateKz || 1)) * 1000) / 10;
  const isEmiOverCap = emiSharePct > 30;

  const parsedCustomPrice = parseInt(customEqPriceKz.replace(/[^0-9]/g, ''), 10) || 0;
  const isCustomPriceWithinLimit = liveScoringResult ? parsedCustomPrice <= liveScoringResult.limitKz : false;
  const customMonthlyEmi6 = parsedCustomPrice > 0 ? Math.round(parsedCustomPrice / 6) : 0;
  const customSharePct = Math.round((customMonthlyEmi6 / (incomeEstimateKz || 1)) * 1000) / 10;

  return (
    <div className="space-y-4 w-full min-w-0 max-w-full pb-10">
      {/* 1. COHESIVE PILL STEPPER (MATCHING SCREENSHOT) */}
      <div className="sticky top-0 z-30 pt-1 pb-2.5">
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#FFF8F3]/95 backdrop-blur-md rounded-[20px] border border-[#FFD7B5] shadow-warm">
          <div className="flex items-center gap-1.5 md:gap-2 overflow-x-auto no-scrollbar py-0.5">
            {stepsList.map((st, idx) => {
              const isCurrent = currentStep === st.num;
              const isDone = currentStep > st.num;
              const isClickable = st.num <= maxCompletedStep + 1;

              return (
                <div key={st.num} className="flex items-center shrink-0">
                  <button
                    onClick={() => isClickable && goToStep(st.num)}
                    disabled={!isClickable}
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full transition-all text-xs font-bold ${
                      isCurrent
                        ? 'bg-orange-btn text-white shadow-md border border-[#9E2F04]'
                        : isDone
                        ? 'bg-[#DCFCE7] text-[#15803D] border border-[#86EFAC] hover:opacity-95'
                        : 'bg-[#FFF1E4] hover:bg-[#FFE7D1] border border-[#FFD7B5] text-[#111827]'
                    } ${!isClickable ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[11px] ${
                        isCurrent
                          ? 'bg-white/25 text-white'
                          : isDone
                          ? 'bg-[#15803D] text-white'
                          : 'bg-[#FFD9B8] text-[#B93A06]'
                      }`}
                    >
                      {isDone ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : st.num}
                    </span>
                    <span
                      className={`hidden sm:inline font-heading ${
                        isCurrent ? 'text-white' : isDone ? 'text-[#15803D]' : 'text-[#111827]'
                      }`}
                    >
                      {st.label}
                    </span>
                  </button>
                  {idx < stepsList.length - 1 && (
                    <div
                      className={`w-4 md:w-7 h-[2px] mx-1 md:mx-1.5 rounded-full transition-all ${
                        currentStep > st.num ? 'bg-[#EA580C]' : 'bg-[#FDBA74]'
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pl-3 shrink-0">
            {!showHowItWorks && (
              <button
                type="button"
                onClick={() => setShowHowItWorks(true)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold bg-[#FFF1E4] hover:bg-[#FFE7D1] text-[#B93A06] border border-[#FFD7B5] transition-colors cursor-pointer"
                title="Show How it works guide"
              >
                <Sparkles className="w-3 h-3" />
                <span>How it works</span>
              </button>
            )}
            <span className="badge-warm font-mono text-xs px-3 py-1">
              {currentStep} of 6
            </span>
          </div>
        </div>

        {/* Dismissible 'How it Works' Card with Process Arrows */}
        {showHowItWorks && (
          <div className="mt-3 px-5 py-3 bg-[#FFF8F3]/95 rounded-[20px] border border-[#FFD7B5] shadow-warm flex items-center justify-between text-xs animate-page-enter">
            <div className="flex items-center gap-3 flex-wrap text-[#111827]">
              <OnboardingSpot className="w-24 h-16 hidden md:block" />
              <div className="flex items-center gap-1.5 font-bold text-[#B93A06] shrink-0">
                <Sparkles className="w-4 h-4 text-[#EA580C]" />
                <span>How it works:</span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-[#111827] bg-white px-3.5 py-1.5 rounded-full border border-[#FFD7B5] shadow-2xs">
                  Enter subscriber
                </span>

                <ArrowRight className="w-3.5 h-3.5 text-orange shrink-0 stroke-[2.5]" />

                <span className="font-bold text-[#111827] bg-[#FFFFFF] px-3 py-1.5 rounded-xl border border-[#FFD7B5]">
                  Query PostgreSQL &amp; ML
                </span>

                <ArrowRight className="w-3.5 h-3.5 text-orange shrink-0 stroke-[2.5]" />

                <span className="font-bold text-[#111827] bg-[#FFFFFF] px-3 py-1.5 rounded-xl border border-[#FFD7B5]">
                  Review tier &amp; loan
                </span>
              </div>
            </div>

            <button
              onClick={() => setShowHowItWorks(false)}
              className="text-[#4B5563] hover:text-slate-700 p-1 rounded-md hover:bg-white/60 transition-colors ml-2 shrink-0 cursor-pointer"
              title="Dismiss banner"
              aria-label="Dismiss banner"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* STEP 1: CUSTOMER DETAILS (Grouped Field Sections & Dividers) */}
      {currentStep === 1 && (
        <div className="card-warm bg-[#FFFFFF] p-5 sm:p-6 space-y-5 animate-page-enter">
          {/* Active Draft Continuation Banner */}
          {activeDraft && (
            <div className="p-3 bg-orange-soft border border-orange-border rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-[#111827] font-semibold">
                <FileText className="w-4 h-4 text-orange-btn shrink-0" />
                <span>
                  Continue <strong>{activeDraft.customer?.fullName || 'saved'}</strong>&apos;s draft?{' '}
                  <span className="text-[#374151]">Resumes at Step {activeDraft.step}.</span>
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => applyDraft(activeDraft)}
                  className="btn-orange text-xs px-3.5 py-1.5"
                >
                  Continue
                </button>
                <button
                  type="button"
                  onClick={handleDiscardDraft}
                  className="btn-outline text-xs px-3 py-1.5"
                >
                  Start new
                </button>
              </div>
            </div>
          )}

          {/* Header with Custom Emblem & Quick Picks */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#FFE7D1]">
            <div className="flex items-center gap-3">
              <StageIconCohorts />
              <div>
                <h2 className="text-lg sm:text-xl font-bold font-heading text-[#111827]">
                  Subscriber Intake &amp; Identity
                </h2>
                <p className="text-xs text-[#374151]">
                  Enter applicant identity or load an existing subscriber directly from PostgreSQL.
                </p>
              </div>
            </div>

            {pgSubscribers.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#374151] uppercase tracking-wider mr-1">
                  Quick Fill:
                </span>
                {pgSubscribers.slice(0, 4).map((sub) => (
                  <button
                    key={sub.imsi_hash}
                    type="button"
                    onClick={() => handleLoadPgSubscriber(sub)}
                    className="px-2.5 py-1 rounded-xl text-xs font-mono font-semibold bg-[#FFF8F3] hover:bg-orange-soft text-[#111827] border border-[#FFD7B5] hover:border-orange transition-all cursor-pointer"
                  >
                    {(sub.msisdn_hash || sub.imsi_hash).slice(0, 10)} ({sub.layer1_segment || '—'})
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Grouped Form Sections with Subtle Dividers */}
          <div className="divide-y divide-[#FFE7D1] space-y-5">
            {/* Group A: Primary Identity */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 section-strip">
                <span>1. Subscriber Identity &amp; SIM</span>
                <span className="text-[11px] font-semibold normal-case tracking-normal text-[#4B5563]">
                  Fields marked <span className="text-[#EA580C] font-bold">*</span> are required
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">
                    Full Name <span className="text-orange-btn">*</span>
                  </label>
                  <input
                    type="text"
                    value={customer.fullName}
                    onChange={(e) => setCustomer({ ...customer, fullName: e.target.value })}
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-10 text-sm"
                    placeholder="Enter applicant full name"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">
                    MSISDN or IMSI Hash <span className="text-orange-btn">*</span>
                  </label>
                  <input
                    type="text"
                    value={customer.msisdn}
                    onChange={(e) => setCustomer({ ...customer, msisdn: e.target.value })}
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-10 text-sm font-mono font-semibold"
                    placeholder="Enter MSISDN or subscriber hash"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">
                    National ID (BI) <span className="text-orange-btn">*</span>
                  </label>
                  <input
                    type="text"
                    value={customer.nationalId}
                    onChange={(e) => setCustomer({ ...customer, nationalId: e.target.value })}
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-10 text-sm font-mono"
                    placeholder="004819284MS31"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">
                    Date of Birth <span className="text-orange-btn">*</span>
                  </label>
                  <input
                    type="date"
                    value={customer.dateOfBirth}
                    onChange={(e) => setCustomer({ ...customer, dateOfBirth: e.target.value })}
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-10 text-sm"
                  />
                  <span className={`text-[11px] font-bold mt-1 inline-block ${isUnderAge ? 'text-red' : 'text-green'}`}>
                    {applicantAge} years old ({isUnderAge ? 'Under 18 Gate Stop' : 'Age 18+ Verified'})
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">
                    SIM Activation Date <span className="text-orange-btn">*</span>
                  </label>
                  <input
                    type="date"
                    max={new Date().toISOString().split('T')[0]}
                    value={customer.simActivationDate}
                    onChange={(e) => setCustomer({ ...customer, simActivationDate: e.target.value })}
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-10 text-sm"
                  />
                  <span className="text-[11px] font-mono font-bold text-orange-btn mt-1 inline-block">
                    SIM age: {simTenureMonths} months
                  </span>
                </div>
              </div>
            </div>

            {/* Group B: Contact & Employment Profile */}
            <div className="pt-4 space-y-3">
              <span className="section-strip block">
                2. Contact &amp; Household Profile
              </span>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">
                    Notification Email <span className="text-orange-btn">*</span>
                  </label>
                  <input
                    type="email"
                    value={customer.email}
                    onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-10 text-sm font-mono"
                    placeholder="subscriber@unitel.ao"
                  />
                  <span className="text-[10px] text-[#374151] mt-1 block">Live decision notice via Brevo</span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">Marital Status</label>
                  <select
                    value={customer.maritalStatus}
                    onChange={(e) => setCustomer({ ...customer, maritalStatus: e.target.value })}
                    className="input-base h-10 text-sm"
                  >
                    <option value="single">Single</option>
                    <option value="married">Married</option>
                    <option value="divorced">Divorced</option>
                    <option value="widowed">Widowed</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">Occupation / Activity</label>
                  <input
                    type="text"
                    value={customer.occupation}
                    onChange={(e) => setCustomer({ ...customer, occupation: e.target.value })}
                    className="input-base h-10 text-sm"
                    placeholder="e.g. runs a small shop"
                  />
                </div>
              </div>
            </div>

            {/* Group C: Residence & Network Presence */}
            <div className="pt-4 space-y-3">
              <span className="section-strip block">
                3. Registered Residence &amp; Cell Telemetry
              </span>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">
                    City (National ID Residence) <span className="text-orange-btn">*</span>
                  </label>
                  <input
                    type="text"
                    value={customer.city}
                    onChange={(e) => setCustomer({ ...customer, city: e.target.value })}
                    className="input-base h-10 text-sm"
                    placeholder="e.g. Luanda"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">Dominant SIM Region (Last 6 Months)</label>
                  <input
                    type="text"
                    value={customer.dominantRegion6m}
                    onChange={(e) => setCustomer({ ...customer, dominantRegion6m: e.target.value })}
                    className="input-base h-10 text-sm"
                    placeholder="e.g. Luanda or Huambo"
                  />
                  <span className="text-[10px] text-[#374151] mt-1 block">Detected via Unitel tower handover telemetry</span>
                </div>
              </div>
            </div>
          </div>

          {/* Address Disparity Detection & Warning Card */}
          {customer.city.toLowerCase() !== customer.dominantRegion6m.toLowerCase() && (
            <div className="p-3.5 bg-amber-50 border-2 border-amber-300 rounded-xl space-y-1 text-xs text-amber-900 animate-in fade-in">
              <div className="flex items-center justify-between">
                <span className="font-bold flex items-center gap-1.5 text-amber-950 uppercase tracking-wider text-[11px]">
                  <AlertOctagon className="w-4 h-4 text-amber-600" />
                  <span>Geographic Address Disparity Detected</span>
                </span>
                <span className="text-[10px] font-bold bg-orange text-white px-2 py-0.5 rounded">
                  AI-generated - approver decides
                </span>
              </div>
              <p className="leading-relaxed">
                National ID (BI) address is registered in <strong>{customer.city}</strong>, but primary SIM cell-tower activity over the past 6 months is predominantly in <strong>{customer.dominantRegion6m}</strong>.
                AI suggests approver request a secondary address proof (utility receipt or employer certificate).
              </p>
            </div>
          )}

          {/* Hard Stop Eligibility Alerts */}
          {(isUnderAge || isIdMismatch) && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-red-700 text-xs">
              <AlertOctagon className="w-4 h-4 shrink-0 text-red-600" />
              <span className="font-bold">Hard stop:</span>{' '}
              {isUnderAge
                ? 'Applicant must be at least 18 years old.'
                : 'National ID does not match SIM subscriber registration.'}
            </div>
          )}

          {/* Check Data Sources Section (Vertical Progress Sequence) */}
          <div className="space-y-4 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5]">
              <div>
                <span className="text-xs font-bold text-[#111827] uppercase tracking-wider">6 Data Sources &amp; ML Lookup</span>
                <p className="text-xs text-[#374151]">Real-time check against PostgreSQL subscriber and model tables.</p>
              </div>

              <button
                type="button"
                onClick={() => runDataSourceCheck(customer.msisdn)}
                disabled={isCheckingSources}
                className="btn-orange text-xs px-4 py-2 shrink-0 disabled:opacity-60"
              >
                <Database className={`w-3.5 h-3.5 ${isCheckingSources ? 'animate-spin' : ''}`} />
                {isCheckingSources ? 'Fetching Data...' : 'Check data sources'}
              </button>
            </div>

            <FetchProgressSequence
              title={isCheckingSources ? 'Fetching subscriber details...' : 'Subscriber Data Sources Ready'}
              subtitle={`Retrieving registry, telecom features, dual segments & ML outputs for ${customer.fullName || customer.msisdn || 'subscriber'}`}
              progressPct={isCheckingSources ? Math.min(92, Math.round(((checkStepIdx + 1) / sourceTicks.length) * 100)) : 100}
              isRunning={isCheckingSources}
              steps={sourceTicks.map((st, i): FetchStepItem => {
                if (isCheckingSources) {
                  if (i < checkStepIdx) return { label: st.source, status: 'done', detail: st.tag };
                  if (i === checkStepIdx) return { label: st.source, status: 'loading' };
                  return { label: st.source, status: 'pending' };
                }
                return {
                  label: st.source,
                  status: st.found ? 'done' : 'missing',
                  detail: st.found ? st.tag : 'No record',
                };
              })}
            />
          </div>

          {/* Bottom Actions */}
          <div className="flex justify-end pt-1">
            <button
              onClick={() => goToStep(2)}
              disabled={isUnderAge || isIdMismatch}
              className="btn-orange px-6 py-2.5 text-sm disabled:opacity-50"
            >
              <span>Continue to Segment</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: SEGMENT (4 Activity Tiles + Resolved Segment Card) */}
      {currentStep === 2 && (
        <div className="card-warm bg-[#FFFFFF] p-5 sm:p-6 space-y-4 animate-page-enter">
          <div className="flex items-center gap-3 border-b border-[#FFE7D1] pb-3">
            <StageIconUsage />
            <div>
              <h2 className="text-lg sm:text-xl font-bold font-heading text-[#111827]">Customer Segment</h2>
              <p className="text-xs text-[#374151]">Confirm financial activity gates to assign the subscriber cohort.</p>
            </div>
          </div>

          {/* 4 Big Yes/No Tiles (One Screen Layout) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Tile 1: S7 Salaried Worker */}
            <div
              className={`p-4 rounded-xl border transition-all ${segmentQuestions.isSalaried
                ? 'bg-blue-50/70 border-blue-400 shadow-sm'
                : 'bg-slate-50 border-slate-200'
                }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-blue-600 shrink-0" />
                  <span className="text-xs font-bold text-ink">1. Salary Paid In</span>
                </div>
                <span className="text-[11px] font-extrabold text-blue-800 bg-blue-100 border border-blue-300 px-2.5 py-1 rounded-lg shadow-2xs shrink-0">
                  S7 Salaried
                </span>
              </div>
              <p className="text-xs text-slate-600 mb-3">Is a regular salary paid in via bank or wallet?</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSegmentQuestions({ ...segmentQuestions, isSalaried: true })}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-all ${segmentQuestions.isSalaried ? 'bg-blue-600 text-white' : 'bg-white border text-slate-600'
                    }`}
                >
                  YES
                </button>
                <button
                  type="button"
                  onClick={() => setSegmentQuestions({ ...segmentQuestions, isSalaried: false })}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-all ${!segmentQuestions.isSalaried ? 'bg-slate-700 text-white' : 'bg-white border text-slate-600'
                    }`}
                >
                  NO
                </button>
              </div>
            </div>

            {/* Tile 2: S8 Trader / Self-Employed */}
            <div
              className={`p-4 rounded-xl border transition-all ${!segmentQuestions.isSalaried && segmentQuestions.isTrader
                ? 'bg-purple-50/70 border-purple-400 shadow-sm'
                : 'bg-slate-50 border-slate-200'
                }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <Store className="w-5 h-5 text-purple-600 shrink-0" />
                  <span className="text-xs font-bold text-ink">2. Trader Payments</span>
                </div>
                <span className="text-[11px] font-extrabold text-purple-800 bg-purple-100 border border-purple-300 px-2.5 py-1 rounded-lg shadow-2xs shrink-0">
                  S8 Trader
                </span>
              </div>
              <p className="text-xs text-slate-600 mb-3">Do you take customer payments (shop, moto-taxi, trade)?</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSegmentQuestions({ ...segmentQuestions, isTrader: true })}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-all ${segmentQuestions.isTrader ? 'bg-purple-600 text-white' : 'bg-white border text-slate-600'
                    }`}
                >
                  YES
                </button>
                <button
                  type="button"
                  onClick={() => setSegmentQuestions({ ...segmentQuestions, isTrader: false })}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-all ${!segmentQuestions.isTrader ? 'bg-slate-700 text-white' : 'bg-white border text-slate-600'
                    }`}
                >
                  NO
                </button>
              </div>
            </div>

            {/* Tile 3: S5 Banked ATM/Card */}
            <div
              className={`p-4 rounded-xl border transition-all ${!segmentQuestions.isSalaried && !segmentQuestions.isTrader && segmentQuestions.hasBankAccount
                ? 'bg-teal-50/70 border-teal-400 shadow-sm'
                : 'bg-slate-50 border-slate-200'
                }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-teal-600 shrink-0" />
                  <span className="text-xs font-bold text-ink">3. Bank Account</span>
                </div>
                <span className="text-[11px] font-extrabold text-teal-800 bg-teal-100 border border-teal-300 px-2.5 py-1 rounded-lg shadow-2xs shrink-0">
                  S5 Banked
                </span>
              </div>
              <p className="text-xs text-slate-600 mb-3">Do you have an active bank account with card & ATM?</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSegmentQuestions({ ...segmentQuestions, hasBankAccount: true })}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-all ${segmentQuestions.hasBankAccount ? 'bg-teal-600 text-white' : 'bg-white border text-slate-600'
                    }`}
                >
                  YES
                </button>
                <button
                  type="button"
                  onClick={() => setSegmentQuestions({ ...segmentQuestions, hasBankAccount: false })}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-all ${!segmentQuestions.hasBankAccount ? 'bg-slate-700 text-white' : 'bg-white border text-slate-600'
                    }`}
                >
                  NO
                </button>
              </div>
            </div>

            {/* Tile 4: S3 Smartphone Wallet */}
            <div
              className={`p-4 rounded-xl border transition-all ${!segmentQuestions.isSalaried &&
                !segmentQuestions.isTrader &&
                !segmentQuestions.hasBankAccount &&
                segmentQuestions.hasWalletApp
                ? 'bg-amber-50/70 border-amber-400 shadow-sm'
                : 'bg-slate-50 border-slate-200'
                }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-amber-600 shrink-0" />
                  <span className="text-xs font-bold text-ink">4. Smartphone Wallet</span>
                </div>
                <span className="text-[11px] font-extrabold text-amber-800 bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-lg shadow-2xs shrink-0">
                  S3 Wallet
                </span>
              </div>
              <p className="text-xs text-slate-600 mb-3">Do you use a mobile wallet app on a smartphone?</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSegmentQuestions({ ...segmentQuestions, hasWalletApp: true })}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-all ${segmentQuestions.hasWalletApp ? 'bg-amber-600 text-white' : 'bg-white border text-slate-600'
                    }`}
                >
                  YES
                </button>
                <button
                  type="button"
                  onClick={() => setSegmentQuestions({ ...segmentQuestions, hasWalletApp: false })}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-all ${!segmentQuestions.hasWalletApp ? 'bg-slate-700 text-white' : 'bg-white border text-slate-600'
                    }`}
                >
                  NO
                </button>
              </div>
            </div>
          </div>

          {/* Resolved Segment Highlight Card */}
          <div className="p-4 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-orange text-white flex items-center justify-center font-bold text-lg shadow-xs">
                {resolvedSegment}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black font-heading text-ink">
                    {resolvedSegment === 'S1' && 'Button phone, cash-only'}
                    {resolvedSegment === 'S3' && 'Smartphone wallet user'}
                    {resolvedSegment === 'S5' && 'Banked (ATM and card)'}
                    {resolvedSegment === 'S7' && 'Salaried worker'}
                    {resolvedSegment === 'S8' && 'Trader or self-employed'}
                  </span>
                  <span className="text-[10px] font-mono bg-orange-100 text-orange-800 px-2 py-0.5 rounded font-bold">
                    Primary Match
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  {resolvedSegment === 'S1' && 'Scored mostly on telecom recharge habits.'}
                  {resolvedSegment === 'S3' && 'Scored on telecom habits and mobile wallet turnover.'}
                  {resolvedSegment === 'S5' && 'Scored on banking transactions, ATM card use and telecom.'}
                  {resolvedSegment === 'S7' && 'Scored on verified salary inflows and telecom stability.'}
                  {resolvedSegment === 'S8' && 'Scored on business turnover, QR receipts and telecom.'}
                </p>
                <div className="flex items-center gap-1.5 mt-2">
                  <span className="text-[10px] font-bold text-[#4B5563] uppercase">Active blocks:</span>
                  {segmentActiveBlocks.map((b) => (
                    <span key={b} className="text-[10px] font-mono font-bold bg-white px-2 py-0.5 rounded border border-slate-200">
                      Block {b}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Optional Wallet Toggle */}
            <div className="bg-white p-3 rounded-xl border border-orange-200 shrink-0 text-center">
              <span className="text-xs font-bold text-ink block mb-1.5">Use wallet data?</span>
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                <button
                  type="button"
                  onClick={() => setWalletAvailable(true)}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${walletAvailable ? 'bg-orange-600 text-white shadow-xs' : 'text-[#374151]'
                    }`}
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setWalletAvailable(false)}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${!walletAvailable ? 'bg-slate-700 text-white shadow-xs' : 'text-[#374151]'
                    }`}
                >
                  No
                </button>
              </div>
              <span className="text-[10px] text-[#4B5563] block mt-1">
                {walletAvailable ? 'Wallet block active' : 'Points move to Telecom'}
              </span>
            </div>
          </div>

          {/* Navigation */}
          <div className="flex justify-between items-center pt-2">
            <button
              onClick={() => goToStep(1)}
              className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Customer</span>
            </button>
            <button
              onClick={() => goToStep(3)}
              className="px-6 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm rounded-xl shadow-md transition-all flex items-center gap-2"
            >
              <span>Continue to Details</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: DETAILS (Parameters by Active Block) */}
      {currentStep === 3 && (
        <div className="card-warm bg-[#FFFFFF] p-5 sm:p-6 space-y-4 animate-page-enter">
          <div className="border-b border-[#FFE7D1] pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <StageIconFeatures />
              <div>
                <h2 className="text-lg sm:text-xl font-bold font-heading text-[#111827]">Behavior Parameters</h2>
                <p className="text-xs text-[#374151]">Complete each active telemetry block. Unrecorded sources carry zero penalty.</p>
              </div>
            </div>
            <span className="text-xs font-mono font-semibold text-[#374151]">
              {isBlockComplete(activeBlock) ? (
                <span className="text-green-600 font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 inline" /> Block complete
                </span>
              ) : (
                <span className="text-amber-600 font-medium">Please answer all fields</span>
              )}
            </span>
          </div>

          {/* Block Tabs with Status Icons */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
            {segmentActiveBlocks.map((blk) => {
              const label =
                blk === 'P'
                  ? 'Personal (P)'
                  : blk === 'T'
                    ? 'Telecom (T)'
                    : blk === 'W'
                      ? 'Wallet (W)'
                      : blk === 'B'
                        ? 'Bank (B)'
                        : 'Alternative (X)';
              const isActive = activeBlock === blk;
              const isComplete = isBlockComplete(blk);
              const isUnlocked = isBlockUnlocked(blk);

              return (
                <button
                  key={blk}
                  disabled={!isUnlocked}
                  onClick={() => {
                    setActiveBlock(blk);
                    saveDraftSnapshot({ activeBlock: blk });
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-orange-600 text-white shadow-xs'
                      : isUnlocked
                      ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      : 'bg-slate-50 text-[#4B5563] cursor-not-allowed opacity-60'
                  }`}
                  title={!isUnlocked ? 'Complete previous blocks first' : label}
                >
                  {isComplete ? (
                    <CheckCircle2 className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-green-600'}`} />
                  ) : !isUnlocked ? (
                    <Lock className="w-3 h-3 text-[#4B5563]" />
                  ) : null}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Block Content Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* P: Personal Block */}
            {activeBlock === 'P' && (
              <>
                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">ID and SIM Registry Match</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('id_sim_match', parameterInputs.id_sim_match)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.id_sim_match ?? 'yes'}
                    onChange={(e) => setParameterInputs({ ...parameterInputs, id_sim_match: e.target.value })}
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value="yes">Yes (Matched & Verified) (+10 pts)</option>
                    <option value="no">No (Mismatch - Hard Stop) (0 pts)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-orange-100 text-orange-800 font-semibold">
                      From Unitel
                    </span>
                    <span className="text-[10px] text-[#4B5563]">Civil ID database</span>
                  </div>
                </div>

                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">Employment Status</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('employment_status', parameterInputs.employment_status)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.employment_status ?? 'other'}
                    onChange={(e) => setParameterInputs({ ...parameterInputs, employment_status: e.target.value })}
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value="formal_job">Formal job (Corporate/Gov) (+10 pts)</option>
                    <option value="self_employed">Self-employed / Shop owner (+7 pts)</option>
                    <option value="informal_business">Informal trade (+4 pts)</option>
                    <option value="other">Other / Not specified (+2 pts)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold">
                      You entered
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">Time in Current Activity (Months)</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('time_in_activity_months', parameterInputs.time_in_activity_months)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.time_in_activity_months ?? 18}
                    onChange={(e) =>
                      setParameterInputs({ ...parameterInputs, time_in_activity_months: e.target.value === 'not_available' ? 'not_available' : parseInt(e.target.value, 10) })
                    }
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value={36}>Over 24 months (+5 pts)</option>
                    <option value={18}>6 to 24 months (+3 pts)</option>
                    <option value={4}>Under 6 months (+1 pt)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold">
                      You entered
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* T: Telecom Block - Exactly 6 Equal Cards in 2-Column Grid */}
            {activeBlock === 'T' && (
              <>
                {/* Card a: SIM tenure (READ-ONLY, auto-calculated from activation date) */}
                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">SIM tenure</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('sim_tenure_months', simTenureMonths)} pts
                    </span>
                  </div>
                  <div className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold text-ink">
                    {simTenureMonths} months
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-orange-100 text-orange-800 font-semibold">
                      From SIM activation date
                    </span>
                  </div>
                </div>

                {/* Card b: Top-up months of last 12 */}
                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">Top-up months of last 12</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('topup_months_of_12', parameterInputs.topup_months_of_12)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.topup_months_of_12 ?? 11}
                    onChange={(e) =>
                      setParameterInputs({ ...parameterInputs, topup_months_of_12: e.target.value === 'not_available' ? 'not_available' : parseInt(e.target.value, 10) })
                    }
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value={11}>10–12 months (+10 pts)</option>
                    <option value={8}>7–9 months (+6 pts)</option>
                    <option value={5}>4–6 months (+3 pts)</option>
                    <option value={2}>0–3 months (0 pts)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-orange-100 text-orange-800 font-semibold">
                      {sourceTicks[0]?.found ? 'From Unitel' : 'You entered'}
                    </span>
                  </div>
                </div>

                {/* Card c: How often do you recharge? */}
                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">How often do you recharge?</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('recharges_per_month', parameterInputs.recharges_per_month)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.recharges_per_month ?? 6}
                    onChange={(e) =>
                      setParameterInputs({ ...parameterInputs, recharges_per_month: e.target.value === 'not_available' ? 'not_available' : parseFloat(e.target.value) })
                    }
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value={9}>Over 8 (+10 pts)</option>
                    <option value={6}>5–8 (+8 pts)</option>
                    <option value={3}>2–4 (+5 pts)</option>
                    <option value={1}>Under 2 (+2 pts)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-orange-100 text-orange-800 font-semibold">
                      {rechargeHistory && rechargeHistory.length > 0 ? 'From Unitel' : 'You entered'}
                    </span>
                  </div>
                </div>

                {/* Card d: Typical recharge amount (Kz) */}
                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">Typical recharge amount (Kz)</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('recharge_value_per_month_kz', parameterInputs.recharge_value_per_month_kz)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.recharge_value_per_month_kz ?? 4500}
                    onChange={(e) =>
                      setParameterInputs({ ...parameterInputs, recharge_value_per_month_kz: e.target.value === 'not_available' ? 'not_available' : parseInt(e.target.value, 10) })
                    }
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value={9000}>Over 6,000 (+10 pts)</option>
                    <option value={4500}>3,000–6,000 (+8 pts)</option>
                    <option value={2000}>1,500–3,000 (+5 pts)</option>
                    <option value={1000}>Under 1,500 (+2 pts)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-orange-100 text-orange-800 font-semibold">
                      {rechargeHistory && rechargeHistory.length > 0 ? 'From Unitel' : 'You entered'}
                    </span>
                  </div>
                </div>

                {/* Card e: Recharge stability */}
                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">Recharge stability</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('spend_stability', parameterInputs.spend_stability)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.spend_stability ?? 'stable'}
                    onChange={(e) => setParameterInputs({ ...parameterInputs, spend_stability: e.target.value })}
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value="stable">Stable (+10 pts)</option>
                    <option value="some_swings">Some swings (+5 pts)</option>
                    <option value="erratic">Erratic (+1 pt)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-orange-100 text-orange-800 font-semibold">
                      {sourceTicks[0]?.found ? 'From Unitel' : 'You entered'}
                    </span>
                  </div>
                </div>

                {/* Card f: Airtime loan repayment */}
                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">Airtime loan repayment</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('airtime_loan_repayment', parameterInputs.airtime_loan_repayment)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.airtime_loan_repayment ?? '100%_repaid'}
                    onChange={(e) => setParameterInputs({ ...parameterInputs, airtime_loan_repayment: e.target.value })}
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value="none_borrowed">None borrowed</option>
                    <option value="100%_repaid">100% (+10 pts)</option>
                    <option value="80-99%_repaid">80–99% (+7 pts)</option>
                    <option value="50_79%_repaid">50–79% (+3 pts)</option>
                    <option value="under_50%_repaid">Under 50% (0 pts)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-orange-100 text-orange-800 font-semibold">
                      {sourceTicks[0]?.found ? 'From Unitel' : 'You entered'}
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* W: Wallet Block */}
            {activeBlock === 'W' && (
              <>
                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">Wallet Months Active</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('wallet_months_active', parameterInputs.wallet_months_active)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.wallet_months_active ?? 14}
                    onChange={(e) =>
                      setParameterInputs({ ...parameterInputs, wallet_months_active: e.target.value === 'not_available' ? 'not_available' : parseInt(e.target.value, 10) })
                    }
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value={14}>Over 12 months (+10 pts)</option>
                    <option value={8}>6–12 months (+6 pts)</option>
                    <option value={4}>3–6 months (+3 pts)</option>
                    <option value={2}>Under 3 months (0 pts)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-100 text-purple-800 font-semibold">
                      From Unitel Money
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">Inflow Months of 12</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('wallet_inflow_months_of_12', parameterInputs.wallet_inflow_months_of_12)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.wallet_inflow_months_of_12 ?? 10}
                    onChange={(e) =>
                      setParameterInputs({ ...parameterInputs, wallet_inflow_months_of_12: e.target.value === 'not_available' ? 'not_available' : parseInt(e.target.value, 10) })
                    }
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value={10}>10–12 months (+10 pts)</option>
                    <option value={8}>7–9 months (+6 pts)</option>
                    <option value={5}>4–6 months (+3 pts)</option>
                    <option value={2}>0–3 months (0 pts)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-100 text-purple-800 font-semibold">
                      From Unitel Money
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">Average Monthly Inflow</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('avg_monthly_inflow_kz', parameterInputs.avg_monthly_inflow_kz)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.avg_monthly_inflow_kz ?? 120000}
                    onChange={(e) =>
                      setParameterInputs({ ...parameterInputs, avg_monthly_inflow_kz: e.target.value === 'not_available' ? 'not_available' : parseInt(e.target.value, 10) })
                    }
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value={250000}>Over 200,000 Kz (+10 pts)</option>
                    <option value={120000}>80,000–200,000 Kz (+8 pts)</option>
                    <option value={50000}>20,000–80,000 Kz (+5 pts)</option>
                    <option value={15000}>Under 20,000 Kz (+2 pts)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-100 text-purple-800 font-semibold">
                      From Unitel Money
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">Utility & Bill Payments</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('bill_payments_via_wallet', parameterInputs.bill_payments_via_wallet)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.bill_payments_via_wallet ?? 'sometimes'}
                    onChange={(e) =>
                      setParameterInputs({ ...parameterInputs, bill_payments_via_wallet: e.target.value })
                    }
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value="regular">Regular (+10 pts)</option>
                    <option value="sometimes">Sometimes (+5 pts)</option>
                    <option value="none">None (0 pts)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-100 text-purple-800 font-semibold">
                      From Unitel Money
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* B: Bank Block */}
            {activeBlock === 'B' && (
              <>
                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">Bank Account Age</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('account_age_months', parameterInputs.account_age_months)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.account_age_months ?? 48}
                    onChange={(e) =>
                      setParameterInputs({ ...parameterInputs, account_age_months: e.target.value === 'not_available' ? 'not_available' : parseInt(e.target.value, 10) })
                    }
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value={48}>Over 24 months (+10 pts)</option>
                    <option value={18}>6–24 months (+5 pts)</option>
                    <option value={4}>Under 6 months (+2 pts)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-semibold">
                      From Bank (demo)
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">Credits Months of Last 12</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('credits_months_of_12', parameterInputs.credits_months_of_12)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.credits_months_of_12 ?? 10}
                    onChange={(e) =>
                      setParameterInputs({ ...parameterInputs, credits_months_of_12: e.target.value === 'not_available' ? 'not_available' : parseInt(e.target.value, 10) })
                    }
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value={10}>9–12 months (+10 pts)</option>
                    <option value={6}>4–8 months (+5 pts)</option>
                    <option value={2}>0–3 months (0 pts)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-semibold">
                      From Bank (demo)
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">Returned Payments (12m)</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('returned_payments_12m', parameterInputs.returned_payments_12m)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.returned_payments_12m ?? 0}
                    onChange={(e) =>
                      setParameterInputs({ ...parameterInputs, returned_payments_12m: e.target.value === 'not_available' ? 'not_available' : parseInt(e.target.value, 10) })
                    }
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value={0}>0 returned (+10 pts)</option>
                    <option value={1}>1–2 returned (+6 pts)</option>
                    <option value={4}>3–5 returned (+2 pts)</option>
                    <option value={6}>6 or more (0 pts)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-semibold">
                      From Bank (demo)
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* X: Alternative Data Block */}
            {activeBlock === 'X' && (
              <>
                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">Utility Bills on Time</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('utility_bills_on_time', parameterInputs.utility_bills_on_time)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.utility_bills_on_time ?? 'mostly'}
                    onChange={(e) => setParameterInputs({ ...parameterInputs, utility_bills_on_time: e.target.value })}
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value="always">Always on time (+10 pts)</option>
                    <option value="mostly">Mostly on time (+7 pts)</option>
                    <option value="sometimes">Sometimes (+4 pts)</option>
                    <option value="none">None / Skipped (0 pts)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-teal-100 text-teal-800 font-semibold">
                      From Utility (demo)
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-ink">Tax Standing (NIF)</label>
                    <span className="text-xs font-mono font-bold text-orange-600">
                      +{getParamPoints('nif_standing', parameterInputs.nif_standing)} pts
                    </span>
                  </div>
                  <select
                    value={parameterInputs.nif_standing ?? 'regular'}
                    onChange={(e) => setParameterInputs({ ...parameterInputs, nif_standing: e.target.value })}
                    onBlur={() => saveDraftSnapshot()}
                    className="input-base h-9 text-xs"
                  >
                    <option value="regular">Regular / In order (+10 pts)</option>
                    <option value="irregular">Irregular (+3 pts)</option>
                    <option value="none">No record (0 pts)</option>
                    <option value="not_available">Not available (0 pts)</option>
                  </select>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-teal-100 text-teal-800 font-semibold">
                      From Registry (demo)
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Sequential Block Navigation */}
          <div className="flex justify-between items-center pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handlePrevBlock}
              className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{backButtonLabel}</span>
            </button>
            <button
              type="button"
              onClick={handleNextBlock}
              disabled={!isBlockComplete(activeBlock)}
              className="px-6 py-2.5 bg-orange-600 hover:bg-orange-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <span>{nextButtonLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: ASSETS & INCOME */}
      {currentStep === 4 && (
        <div className="card-warm bg-[#FFFFFF] p-5 sm:p-6 space-y-4 animate-page-enter">
          <div className="flex items-center gap-3 border-b border-[#FFE7D1] pb-3">
            <StageIconPolicy />
            <div>
              <h2 className="text-lg sm:text-xl font-bold font-heading text-[#111827]">Assets and Income</h2>
              <p className="text-xs text-[#374151]">Declared physical assets and monthly income capacity.</p>
            </div>
          </div>

          {/* Two Cards Layout */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Left Card: Assets (Bonus Only) */}
            <div className="p-4 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black font-heading text-ink">Physical Assets (Bonus Only)</h3>
                  <p className="text-[11px] text-[#374151]">Physical property adds up to +6 bonus points.</p>
                </div>
                <span className="text-xs font-mono font-bold bg-green-100 text-green-800 px-2 py-0.5 rounded">
                  Max +6 pts
                </span>
              </div>

              {/* 4 Asset Tiles */}
              <div className="space-y-2">
                {/* House Tile */}
                <div className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-slate-200">
                  <div className="flex items-center gap-2">
                    <Home className="w-4 h-4 text-orange-600" />
                    <div>
                      <span className="text-xs font-bold text-ink">House</span>
                      <span className="text-[10px] text-orange-600 font-bold ml-1.5">+2 pts</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(['yes', 'no', 'skip'] as const).map((opt) => (
                      <button
                        key={opt}
                        onClick={() => setAssets({ ...assets, house: opt })}
                        className={`px-2 py-1 rounded text-[11px] font-bold uppercase transition-all ${assets.house === opt
                          ? opt === 'yes'
                            ? 'bg-green-600 text-white'
                            : 'bg-slate-700 text-white'
                          : 'bg-slate-100 text-[#374151] hover:bg-slate-200'
                          }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Land Title Tile */}
                <div className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-slate-200">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-teal-600" />
                    <div>
                      <span className="text-xs font-bold text-ink">Land Title</span>
                      <span className="text-[10px] text-orange-600 font-bold ml-1.5">+1 pt</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(['yes', 'no', 'skip'] as const).map((opt) => (
                      <button
                        key={opt}
                        onClick={() => setAssets({ ...assets, land_title: opt })}
                        className={`px-2 py-1 rounded text-[11px] font-bold uppercase transition-all ${assets.land_title === opt
                          ? opt === 'yes'
                            ? 'bg-green-600 text-white'
                            : 'bg-slate-700 text-white'
                          : 'bg-slate-100 text-[#374151] hover:bg-slate-200'
                          }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Two-Wheeler Tile */}
                <div className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-slate-200">
                  <div className="flex items-center gap-2">
                    <Bike className="w-4 h-4 text-blue-600" />
                    <div>
                      <span className="text-xs font-bold text-ink">Two-Wheeler</span>
                      <span className="text-[10px] text-orange-600 font-bold ml-1.5">+1 pt</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(['yes', 'no', 'skip'] as const).map((opt) => (
                      <button
                        key={opt}
                        onClick={() => setAssets({ ...assets, two_wheeler: opt })}
                        className={`px-2 py-1 rounded text-[11px] font-bold uppercase transition-all ${assets.two_wheeler === opt
                          ? opt === 'yes'
                            ? 'bg-green-600 text-white'
                            : 'bg-slate-700 text-white'
                          : 'bg-slate-100 text-[#374151] hover:bg-slate-200'
                          }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Car Tile */}
                <div className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-slate-200">
                  <div className="flex items-center gap-2">
                    <Car className="w-4 h-4 text-purple-600" />
                    <div>
                      <span className="text-xs font-bold text-ink">Car</span>
                      <span className="text-[10px] text-orange-600 font-bold ml-1.5">+2 pts</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(['yes', 'no', 'skip'] as const).map((opt) => (
                      <button
                        key={opt}
                        onClick={() => setAssets({ ...assets, car: opt })}
                        className={`px-2 py-1 rounded text-[11px] font-bold uppercase transition-all ${assets.car === opt
                          ? opt === 'yes'
                            ? 'bg-green-600 text-white'
                            : 'bg-slate-700 text-white'
                          : 'bg-slate-100 text-[#374151] hover:bg-slate-200'
                          }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <span className="text-[11px] text-[#374151] italic block">
                Assets only add points. Missing or skipped items never reduce your score.
              </span>
            </div>

            {/* Right Card: Income Band */}
            <div className="p-4 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black font-heading text-ink">Income Band</h3>
                  <p className="text-[11px] text-[#374151]">Declared monthly income capacity.</p>
                </div>
                <span className="text-xs font-mono font-bold text-[#374151]">USD note (~920 Kz)</span>
              </div>

              {/* 6 Income Chips */}
              <div className="grid grid-cols-2 gap-2">
                {[
                  { code: 1, label: '< 50,000 Kz', usd: 'USD 54', tier: 'Very Low' },
                  { code: 2, label: '50k–100k Kz', usd: 'USD 108', tier: 'Low' },
                  { code: 3, label: '100k–250k Kz', usd: 'USD 271', tier: 'Medium' },
                  { code: 4, label: '250k–500k Kz', usd: 'USD 543', tier: 'Medium-High' },
                  { code: 5, label: '500k–1M Kz', usd: 'USD 1,086', tier: 'High' },
                  { code: 6, label: '> 1,000,000 Kz', usd: 'USD 1,086+', tier: 'Very High' },
                ].map((band) => {
                  const isSelected = incomeBandCode === band.code && !customIncomeKz;
                  return (
                    <button
                      key={band.code}
                      type="button"
                      onClick={() => {
                        setIncomeBandCode(band.code);
                        setCustomIncomeKz('');
                      }}
                      className={`p-2 rounded-xl text-left border transition-all ${isSelected
                        ? 'bg-orange-600 text-white border-orange-600 shadow-sm'
                        : 'bg-white border-slate-200 hover:bg-slate-100 text-ink'
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold font-mono">{band.label}</span>
                        <span className={`text-[10px] ${isSelected ? 'text-white/80' : 'text-[#4B5563]'}`}>
                          {band.usd}
                        </span>
                      </div>
                      <span className={`text-[10px] block ${isSelected ? 'text-white/90' : 'text-[#374151]'}`}>
                        {band.tier}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Other Custom Amount Input */}
              <div className="pt-1">
                <label className="block text-xs font-bold text-ink mb-1">Other Amount (Custom Kz)</label>
                <input
                  type="text"
                  value={customIncomeKz}
                  onChange={(e) => setCustomIncomeKz(e.target.value)}
                  placeholder="e.g. 185,000 Kz"
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:ring-2 focus:ring-orange-500"
                />
                <span className="text-[10px] text-[#4B5563] mt-1 block">
                  Default is estimated from telecom spend and wallet transactions.
                </span>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <div className="flex justify-between items-center pt-2">
            <button
              onClick={() => goToStep(3)}
              className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Details</span>
            </button>
            <button
              onClick={() => goToStep(5)}
              className="btn-orange px-6 py-2.5 text-sm font-bold flex items-center gap-2"
            >
              <span>Calculate Evaluation</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 5: EVALUATION (Score Gauge, ML Telemetry, Reasons & Cap) */}
      {currentStep === 5 && liveScoringResult && (
        <div className="card-warm bg-[#FFFFFF] p-5 sm:p-6 space-y-4 animate-page-enter">
          <div className="border-b border-[#FFE7D1] pb-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <StageIconAnomaly />
              <div>
                <h2 className="text-lg sm:text-xl font-bold font-heading text-[#111827]">Credit Evaluation</h2>
                <p className="text-xs text-[#374151]">ML anomaly detection, dual segments, and RL credit limit.</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#374151]">Data Coverage:</span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${liveScoringResult.dataCoverageLabel === 'High'
                  ? 'bg-green-100 text-green-800'
                  : liveScoringResult.dataCoverageLabel === 'Medium'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-200 text-slate-700'
                  }`}
              >
                {liveScoringResult.dataCoverageLabel} ({liveScoringResult.dataCoverageScore}%)
              </span>
            </div>
          </div>

          {/* 3-Column Evaluation Layout */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
            {/* Left: ML Anomaly Gauge & RL Decision */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col items-center justify-center text-center">
              <ScoreGauge
                score={Number(matchedPgSubscriber?.anomaly_score ?? 0)}
                fraudFlag={Boolean(matchedPgSubscriber?.fraud_flag)}
                bandLabel={matchedPgSubscriber?.rl_action_label || 'ML Pipeline Evaluated'}
                size={210}
              />
              <div className="mt-3 pt-3 border-t border-slate-200 w-full flex justify-between text-xs">
                <span className="text-[#374151] font-medium">RL Credit Limit:</span>
                <span className="font-bold font-mono text-ink">
                  {formatKz(Number(matchedPgSubscriber?.rl_credit_limit_kz ?? liveScoringResult.limitKz))}
                </span>
              </div>
            </div>

            {/* Middle: ML Pipeline Features & Telemetry Breakdown */}
            <div className="p-4 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-3">
              <span className="text-xs font-black text-ink uppercase tracking-wider block">
                ML Segments & Telemetry
              </span>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between p-2 bg-white rounded-xl border border-slate-200">
                  <span className="text-slate-600 font-medium">Layer 1 Segment</span>
                  <span className="font-mono font-bold text-orange-700">{matchedPgSubscriber?.layer1_segment || resolvedSegment}</span>
                </div>
                <div className="flex justify-between p-2 bg-white rounded-xl border border-slate-200">
                  <span className="text-slate-600 font-medium">Layer 2 Usage Pattern</span>
                  <span className="font-mono font-bold text-ink">{matchedPgSubscriber?.layer2_segment || 'unassigned'}</span>
                </div>
                <div className="flex justify-between p-2 bg-white rounded-xl border border-slate-200">
                  <span className="text-slate-600 font-medium">RL Agent Policy</span>
                  <span className="font-mono font-bold text-teal-700">{matchedPgSubscriber?.rl_action_label || 'PENDING'}</span>
                </div>
                <div className="flex justify-between p-2 bg-white rounded-xl border border-slate-200">
                  <span className="text-slate-600 font-medium">Early-Warning Delta</span>
                  <span className="font-mono font-bold text-ink">{Number(matchedPgSubscriber?.early_warning_score ?? 0).toFixed(3)}</span>
                </div>
                <div className="flex justify-between p-2 bg-white rounded-xl border border-slate-200">
                  <span className="text-slate-600 font-medium">Network Throughput / MOS</span>
                  <span className="font-mono font-bold text-ink">
                    {Number(matchedPgSubscriber?.avg_throughput_dl_kbps ?? 0).toFixed(0)} kbps • {Number(matchedPgSubscriber?.avg_volte_mos ?? 0).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Plain Words Reasons */}
            <div className="p-4 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-3">
              <span className="text-xs font-black text-ink uppercase tracking-wider block">
                Top 3 Reasons
              </span>

              <div className="space-y-2">
                {liveScoringResult.positiveReasons.slice(0, 3).map((reason, idx) => {
                  const isGap =
                    reason.toLowerCase().includes('0 of') ||
                    reason.toLowerCase().includes('no ') ||
                    reason.toLowerCase().includes('switched off');
                  return (
                    <div
                      key={idx}
                      className={`flex items-start gap-2 p-2 rounded-lg border text-xs ${
                        isGap
                          ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      {isGap ? (
                        <AlertOctagon className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
                      )}
                      <span>{reason}</span>
                    </div>
                  );
                })}
              </div>

              {liveScoringResult.dataGaps && liveScoringResult.dataGaps.length > 0 && (
                <div className="p-2.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-medium flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0 text-[#374151]" />
                  <span>No data scores Nil. Missing records lower the evaluation score.</span>
                </div>
              )}
            </div>
          </div>

          {/* AI Features: Address Warning & Score Explanation */}
          <div className="space-y-3 pt-2">
            {/* Address Disparity Warning Card */}
            {(liveScoringResult.addressWarning || customer.city.toLowerCase() !== customer.dominantRegion6m.toLowerCase()) && (
              <div className="p-3.5 bg-amber-50 border-2 border-amber-300 rounded-xl space-y-1 text-xs text-amber-900 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-1.5 text-amber-950 uppercase tracking-wider text-[11px]">
                    <AlertOctagon className="w-4 h-4 text-amber-600" />
                    <span>Geographic Disparity Notice</span>
                  </span>
                  <span className="text-[10px] font-bold bg-orange text-white px-2 py-0.5 rounded">
                    AI-generated - approver decides
                  </span>
                </div>
                <p className="leading-relaxed">
                  Applicant's National ID (BI) residence is officially registered in <strong>{customer.city}</strong>, but dominant SIM cell-tower activity over the past 6 months is concentrated in <strong>{customer.dominantRegion6m}</strong>.
                  AI suggests approver request a secondary proof of address prior to loan disbursement.
                </p>
              </div>
            )}

            {/* Score Explanation Card */}
            <div className="p-4 rounded-xl bg-orange-soft/40 border border-[#FFD7B5] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-slate-900 text-xs uppercase tracking-wider">
                  <Sparkles className="w-4 h-4 text-orange" />
                  <span>Score Explanation & Improvement Insights</span>
                </div>
                <span className="text-[10px] font-bold bg-orange text-white px-2 py-0.5 rounded">
                  AI-generated - approver decides
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-white p-3 rounded-lg border border-orange-100 space-y-1">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase block">What Raised Score</span>
                  <p className="text-slate-700 leading-snug">
                    Consistent mobile recharge history ({simTenureMonths}m tenure) and verified National ID.
                  </p>
                </div>
                <div className="bg-white p-3 rounded-lg border border-orange-100 space-y-1">
                  <span className="text-[10px] font-bold text-amber-700 uppercase block">What Held It Back</span>
                  <p className="text-slate-700 leading-snug">
                    Absence of formal banking track record and unverified commercial licenses.
                  </p>
                </div>
                <div className="bg-white p-3 rounded-lg border border-orange-100 space-y-1">
                  <span className="text-[10px] font-bold text-blue-700 uppercase block">How to Improve</span>
                  <p className="text-slate-700 leading-snug">
                    Conducting active Unitel Money utility payments will elevate credit tier on next review.
                  </p>
                </div>
              </div>
              <div className="text-[10px] text-[#4B5563] italic">
                Notice: AI does not calculate the score and never makes loan decisions.
              </div>
            </div>
          </div>

          {/* Navigation Actions */}
          <div className="flex justify-between items-center pt-2">
            <button
              onClick={() => goToStep(4)}
              className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Assets</span>
            </button>

            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  saveEvaluation({
                    id: `eval-${Date.now()}`,
                    customer_id: `cust-${Date.now()}`,
                    analyst_id: '00000000-0000-0000-0000-000000000001',
                    segment_code: resolvedSegment,
                    segment_overridden: false,
                    config_version_id: 'v1.0-default',
                    wallet_available: walletAvailable,
                    income_band_code: incomeBandCode,
                    income_source: 'estimated',
                    status: 'scored',
                    created_at: new Date().toISOString(),
                    customer: {
                      id: `cust-${Date.now()}`,
                      full_name: customer.fullName,
                      email: customer.email,
                      msisdn: customer.msisdn,
                      national_id_masked: `*******${customer.nationalId.slice(-4)}`,
                      date_of_birth: customer.dateOfBirth,
                      sim_activation_date: customer.simActivationDate,
                      marital_status: customer.maritalStatus as any,
                      occupation: customer.occupation,
                      city: customer.city,
                      dominant_region_6m: customer.dominantRegion6m,
                    },
                    results: {
                      evaluation_id: `eval-${Date.now()}`,
                      block_points: {} as any,
                      asset_bonus: liveScoringResult.assetBonus,
                      address_warning: liveScoringResult.addressWarning,
                      total_points: liveScoringResult.totalPoints,
                      score: Number(matchedPgSubscriber?.anomaly_score ?? 0),
                      band_label: matchedPgSubscriber?.rl_action_label || 'ML_EVALUATED',
                      confidence: liveScoringResult.dataConfidence,
                      overlay_flags: [],
                      reasons: liveScoringResult.positiveReasons,
                      limit_kz: Number(matchedPgSubscriber?.rl_credit_limit_kz ?? liveScoringResult.limitKz),
                      limit_cap_applied: liveScoringResult.limitCapApplied,
                      score_version: 'ml-pipeline-v2',
                      computed_at: liveScoringResult.computedAt,
                    },
                  });
                  alert('Evaluation saved successfully!');
                }}
                className="px-4 py-2 border border-orange-300 text-orange-700 hover:bg-orange-50 font-bold text-xs rounded-xl transition-all cursor-pointer"
              >
                Save Evaluation
              </button>

              <button
                onClick={() => goToStep(6)}
                className="btn-orange px-6 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer"
              >
                <span>Apply for Equipment Loan</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 6: LOAN (Limit, Equipment Catalog, EMI & Submit) */}
      {currentStep === 6 && liveScoringResult && (
        <div className="card-warm bg-[#FFFFFF] p-5 sm:p-6 space-y-4 animate-page-enter">
          <div className="border-b border-[#FFE7D1] pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <StageIconPolicy />
              <div>
                <h2 className="text-lg sm:text-xl font-bold font-heading text-[#111827]">Equipment Loan</h2>
                <p className="text-xs text-[#374151]">Select equipment and an affordable monthly EMI plan.</p>
              </div>
            </div>

            {/* Approved Limit Banner */}
            <div className="px-4 py-2.5 bg-orange-soft border border-orange-border text-[#111827] rounded-2xl text-right">
              <span className="text-[10px] uppercase font-bold tracking-wider block text-orange-900">
                Approved Credit Limit
              </span>
              <span className="text-lg font-bold font-mono text-[#111827]">
                {formatKz(liveScoringResult.limitKz)}
              </span>
              <span className="text-[10px] block text-[#374151]">
                (about USD {Math.round(liveScoringResult.limitKz / 920)})
              </span>
            </div>
          </div>

          {/* Block 2: Equipment Catalog */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-ink uppercase tracking-wider">
                  Select Equipment
                </span>
                <span className="text-[11px] text-[#374151] font-medium">
                  ({equipmentList.length} available)
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-xs text-[#374151] font-medium hidden sm:inline">
                  Filtered by your credit limit
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCustomEqError('');
                    setIsCustomEquipmentModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-300 rounded-xl transition-all shadow-xs active:scale-95 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Customize Equipment</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {equipmentList.map((eq) => {
                const isSelected = selectedEquipmentId === eq.id;
                const isAffordable = eq.price_kz <= liveScoringResult.limitKz;

                return (
                  <button
                    key={eq.id}
                    disabled={!isAffordable}
                    onClick={() => isAffordable && setSelectedEquipmentId(eq.id)}
                    className={`p-3 rounded-2xl text-left border transition-all relative ${isSelected
                      ? 'border-orange-500 bg-peach/50 ring-2 ring-orange-300 shadow-sm'
                      : isAffordable
                        ? 'border-slate-200 bg-white hover:bg-slate-50'
                        : 'border-slate-100 bg-slate-50 opacity-40 cursor-not-allowed'
                      }`}
                  >
                    {isSelected && (
                      <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-orange-600 text-white flex items-center justify-center shadow-xs">
                        <Check className="w-3 h-3" />
                      </span>
                    )}

                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="text-[10px] font-bold text-[#4B5563] uppercase tracking-wider block truncate">
                        {eq.category.replace('_', ' ')}
                      </span>
                      {eq.is_custom && (
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-100 text-amber-800 tracking-wider uppercase">
                            Custom
                          </span>
                          <span
                            role="button"
                            tabIndex={0}
                            title="Delete custom equipment"
                            onClick={(e) => handleDeleteCustomEquipment(e, eq.id)}
                            className="p-0.5 rounded text-[#4B5563] hover:text-red-600 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                          </span>
                        </div>
                      )}
                    </div>

                    <span className="text-xs font-bold text-ink block truncate" title={eq.name}>{eq.name}</span>
                    <span className="text-sm font-black font-mono text-orange-600 block mt-1">
                      {formatKz(eq.price_kz)}
                    </span>
                    {!isAffordable && (
                      <span className="text-[10px] font-bold text-red-600 mt-1 block">
                        Exceeds limit
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Customize Equipment Card in Grid */}
              <button
                type="button"
                onClick={() => {
                  setCustomEqError('');
                  setIsCustomEquipmentModalOpen(true);
                }}
                className="p-3 rounded-2xl text-left border-2 border-dashed border-orange-300 bg-orange-50/40 hover:bg-orange-50 hover:border-orange-500 transition-all flex flex-col justify-between group min-h-[96px] cursor-pointer"
              >
                <div>
                  <div className="w-6 h-6 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center mb-1 group-hover:bg-orange-500 group-hover:text-white transition-all">
                    <Plus className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs font-extrabold text-ink block group-hover:text-orange-600">
                    + Customize Equipment
                  </span>
                  <span className="text-[10px] text-[#374151] block leading-tight mt-0.5">
                    Add custom device & amount
                  </span>
                </div>
                <span className="text-[10px] font-bold text-orange-600 mt-1 flex items-center gap-1">
                  Enter custom &rarr;
                </span>
              </button>
            </div>
          </div>

          {/* Block 3: EMI Plan & Affordability Check */}
          <div className="p-4 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5] space-y-3">
            <span className="text-xs font-black text-ink uppercase tracking-wider block">
              Repayment Term & Monthly EMI
            </span>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              <div>
                <span className="text-xs font-bold text-slate-600 block mb-1.5">Choose Term:</span>
                <div className="grid grid-cols-4 gap-2">
                  {[3, 6, 9, 12].map((term) => (
                    <button
                      key={term}
                      onClick={() => setSelectedTermMonths(term)}
                      className={`py-2 rounded-xl text-xs font-bold transition-all ${selectedTermMonths === term
                        ? 'bg-orange-600 text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                      {term} Months
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-[#4B5563] uppercase block">Monthly Installment</span>
                  <span className="text-lg font-black font-mono text-ink">
                    {formatKz(monthlyEmi)} / mo
                  </span>
                </div>

                <div className="text-right">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${isEmiOverCap ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-800'
                      }`}
                  >
                    {isEmiOverCap ? <AlertOctagon className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    <span>{emiSharePct}% of income</span>
                  </span>
                  <span className="text-[10px] text-[#4B5563] block mt-0.5">
                    {isEmiOverCap ? 'Exceeds 30% cap threshold' : 'Within 30% affordability cap'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Submit Loan Button */}
          <div className="flex justify-between items-center pt-2">
            <button
              onClick={() => goToStep(5)}
              className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Evaluation</span>
            </button>

            <button
              onClick={handleSubmitLoan}
              disabled={isSubmittingLoan}
              className="px-8 py-3 bg-orange-600 hover:bg-orange-700 disabled:bg-slate-300 text-white font-bold text-sm rounded-xl shadow-md transition-all flex items-center gap-2"
            >
              <Send className={`w-4 h-4 ${isSubmittingLoan ? 'animate-bounce' : ''}`} />
              <span>{isSubmittingLoan ? 'Submitting Application...' : 'Submit Application'}</span>
            </button>
          </div>
        </div>
      )}

      {/* CUSTOMIZE EQUIPMENT MODAL */}
      <Modal
        isOpen={isCustomEquipmentModalOpen}
        onClose={() => setIsCustomEquipmentModalOpen(false)}
        className="bg-white rounded-2xl max-w-lg md:max-w-xl w-full p-5 sm:p-6 shadow-2xl border border-[#FFD7B5] space-y-4 animate-in zoom-in-95 duration-150"
      >
        <div>
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
                <SlidersHorizontal className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black font-heading text-ink">Customize Equipment</h3>
                <p className="text-[11px] text-[#374151]">
                  Add a custom device, appliance, or kit with custom pricing.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsCustomEquipmentModalOpen(false)}
              className="text-[#4B5563] hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Customer Credit Limit Banner */}
          {liveScoringResult && (
            <div className="p-3 bg-peach/40 border border-orange-200 rounded-xl flex items-center justify-between text-xs mb-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-[#374151] block">
                  Customer Approved Credit Limit
                </span>
                <span className="font-mono font-black text-sm text-orange-600">
                  {formatKz(liveScoringResult.limitKz)}
                </span>
                <span className="text-[10px] text-[#374151] block">
                  Anomaly: {Number(matchedPgSubscriber?.anomaly_score ?? 0).toFixed(3)} ({matchedPgSubscriber?.rl_action_label || 'ML Policy'})
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-[#374151] block">
                  Monthly Income
                </span>
                <span className="font-mono font-bold text-xs text-ink">
                  {formatKz(incomeEstimateKz)} / mo
                </span>
                <span className="text-[10px] text-green-700 font-bold block">
                  30% Cap: {formatKz(Math.round(incomeEstimateKz * 0.3))} / mo
                </span>
              </div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleAddCustomEquipment} className="space-y-3.5">
            {customEqError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-xs font-bold text-red-700 flex items-center gap-2">
                <AlertOctagon className="w-4 h-4 shrink-0" />
                <span>{customEqError}</span>
              </div>
            )}

            <div>
              <label className="text-xs font-bold text-ink block mb-1">
                Equipment / Device Name & Model *
              </label>
              <input
                type="text"
                value={customEqName}
                onChange={(e) => {
                  setCustomEqName(e.target.value);
                  setCustomEqError('');
                }}
                placeholder="e.g., Tecno Spark 20 Pro (256GB), Solar Water Pump Kit..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-orange-500 focus:ring-1 focus:ring-orange-500 outline-none text-ink font-medium"
                autoFocus
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-ink block mb-1">
                  Device Category
                </label>
                <select
                  value={customEqCategory}
                  onChange={(e) => setCustomEqCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-orange-500 focus:ring-1 focus:ring-orange-500 outline-none bg-white text-ink font-medium"
                >
                  <option value="Smartphone">Smartphone</option>
                  <option value="Basic Phone">Basic Phone</option>
                  <option value="Solar Appliance">Solar Appliance</option>
                  <option value="Network Device">Network Device (MiFi/Router)</option>
                  <option value="Tablet / PC">Tablet / Laptop</option>
                  <option value="Home Appliance">Home Appliance</option>
                  <option value="Agricultural Kit">Agricultural / Productive Tool</option>
                  <option value="Other">Other Equipment</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-ink block mb-1">
                  Equipment Price (Kz) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-xs font-bold text-[#4B5563]">Kz</span>
                  <input
                    type="text"
                    value={customEqPriceKz}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^0-9]/g, '');
                      setCustomEqPriceKz(raw ? parseInt(raw, 10).toLocaleString('en-US') : '');
                      setCustomEqError('');
                    }}
                    placeholder="e.g. 45,000"
                    className="w-full pl-9 pr-3 py-2 text-xs font-mono font-bold border border-slate-200 rounded-xl focus:border-orange-500 focus:ring-1 focus:ring-orange-500 outline-none text-ink"
                  />
                </div>
              </div>
            </div>

            {/* Quick Price Suggestion Chips */}
            <div>
              <span className="text-[10px] font-bold text-[#4B5563] block mb-1">
                Quick Amounts:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  25000,
                  35000,
                  45000,
                  liveScoringResult ? liveScoringResult.limitKz : 50000,
                  75000,
                  100000,
                ]
                  .filter((v, idx, arr) => arr.indexOf(v) === idx)
                  .map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => {
                        setCustomEqPriceKz(amount.toLocaleString('en-US'));
                        setCustomEqError('');
                      }}
                      className="px-2 py-1 rounded-lg text-[10px] font-mono font-bold bg-slate-100 hover:bg-orange-100 hover:text-orange-700 text-slate-700 transition-colors"
                    >
                      {formatKz(amount)}
                    </button>
                  ))}
              </div>
            </div>

            {/* Live Affordability & Limit Check in Modal */}
            {parsedCustomPrice > 0 && liveScoringResult && (
              <div className="p-3 rounded-xl border space-y-2 bg-slate-50 border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-[#4B5563]">
                    Live Limit Check
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isCustomPriceWithinLimit
                        ? 'bg-green-100 text-green-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {isCustomPriceWithinLimit ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <AlertOctagon className="w-3 h-3" />
                    )}
                    <span>
                      {isCustomPriceWithinLimit
                        ? 'Within Credit Limit'
                        : `Exceeds Limit by ${formatKz(parsedCustomPrice - liveScoringResult.limitKz)}`}
                    </span>
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5 text-center pt-1 border-t border-slate-200">
                  {[3, 6, 9, 12].map((term) => {
                    const emi = Math.round(parsedCustomPrice / term);
                    return (
                      <div key={term} className="p-1.5 bg-white rounded-lg border border-slate-100">
                        <span className="text-[9px] font-bold text-[#4B5563] block">{term} Mo</span>
                        <span className="text-[10px] font-black font-mono text-ink block">
                          {formatKz(emi)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="text-[10px] text-[#374151] flex justify-between items-center pt-0.5">
                  <span>At 6-month term (recommended):</span>
                  <span className={`font-bold ${customSharePct > 30 ? 'text-amber-700' : 'text-green-700'}`}>
                    {customSharePct}% of income {customSharePct > 30 ? '(Over 30% cap)' : '(Affordable)'}
                  </span>
                </div>
              </div>
            )}

            {/* Modal Actions */}
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsCustomEquipmentModalOpen(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold text-xs rounded-xl transition-all"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!customEqName.trim() || parsedCustomPrice <= 0}
                className="px-5 py-2 bg-orange-600 hover:bg-orange-700 disabled:bg-slate-200 disabled:text-[#4B5563] text-white font-bold text-xs rounded-xl shadow-sm transition-all flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add & Select Equipment</span>
              </button>
            </div>
          </form>
        </div>
      </Modal>

      {/* CONFIRMATION & EMAIL PREVIEW MODAL */}
      <Modal
        isOpen={showEmailPreviewModal && !!submittedApp}
        onClose={() => setShowEmailPreviewModal(false)}
        className="bg-white rounded-2xl max-w-xl md:max-w-2xl w-full p-6 sm:p-7 shadow-2xl border border-[#FFD7B5] space-y-4 animate-in zoom-in-95 duration-150"
      >
        {submittedApp && (
          <div>
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-green-100 text-green-700 flex items-center justify-center">
                  <PackageCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black font-heading text-ink">Application Submitted</h3>
                  <span className="text-[11px] font-mono text-[#374151]">Application ID: {submittedApp.applicationNo || submittedApp.id}</span>
                </div>
              </div>
              <button
                onClick={() => setShowEmailPreviewModal(false)}
                className="text-[#4B5563] hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Auto-Written Summary (4 Lines) */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#374151]">Applicant:</span>
                <span className="font-bold text-ink">{customer.fullName} ({customer.msisdn})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#374151]">Segment & ML Policy:</span>
                <span className="font-bold text-ink">
                  {resolvedSegment} • Anomaly: {Number(matchedPgSubscriber?.anomaly_score ?? 0).toFixed(3)} ({matchedPgSubscriber?.rl_action_label || 'RL Policy'})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#374151]">Equipment:</span>
                <span className="font-bold text-ink">
                  {selectedEquipment.name} ({formatKz(selectedEquipment.price_kz)})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#374151]">Repayment Plan:</span>
                <span className="font-bold text-orange-600">
                  {formatKz(monthlyEmi)} / mo over {selectedTermMonths} months ({emiSharePct}% share)
                </span>
              </div>
            </div>

            {/* Email Preview Drawer */}
            <div className="border border-orange-200 rounded-xl overflow-hidden text-xs">
              <div className="bg-orange-600 px-3 py-1.5 text-white font-bold flex items-center justify-between">
                <span>Transactional Email Dispatched</span>
                <span className="text-[10px] font-mono bg-white/20 px-1.5 py-0.5 rounded">To: maria.mendes@unitel.ao</span>
              </div>
              <div className="p-3 bg-white space-y-2 text-slate-700">
                <p className="font-semibold text-ink">
                  Subject: New Loan Application Submitted (Application ID: {submittedApp.applicationNo || submittedApp.id}) - {customer.fullName}
                </p>
                <p className="text-[11px] text-[#374151]">
                  A new credit evaluation and equipment financing application has been submitted for {selectedEquipment.name} ({formatKz(selectedEquipment.price_kz)}).
                </p>
                <div className="p-2 bg-peach/40 rounded border border-orange-100 text-[11px] font-mono text-orange-950">
                  Anomaly: {Number(matchedPgSubscriber?.anomaly_score ?? 0).toFixed(3)} • EMI: {formatKz(monthlyEmi)}/mo • Affordability: {emiSharePct}%
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => {
                  setShowEmailPreviewModal(false);
                  navigate('/applicant/applications');
                }}
                className="flex-1 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all"
              >
                Track my application
              </button>
              <button
                onClick={() => {
                  setShowEmailPreviewModal(false);
                  setCurrentStep(1);
                }}
                className="px-4 py-2.5 border border-slate-200 hover:bg-slate-50 font-bold text-xs text-slate-600 rounded-xl transition-all"
              >
                Start New
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
