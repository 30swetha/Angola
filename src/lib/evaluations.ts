import { Evaluation, SegmentCode } from '../types';
import { syncApi } from './syncClient';

const STORAGE_KEY_EVALUATIONS = 'unitel_credit_evaluations_ml_v1';
const STORAGE_KEY_DRAFT = 'unitel_credit_eval_draft_ml_v1';

export function getStoredEvaluations(): Evaluation[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [];
    }
    const raw = localStorage.getItem(STORAGE_KEY_EVALUATIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('Failed to load evaluations from storage', err);
    return [];
  }
}

export function saveEvaluation(evaluation: Evaluation): void {
  try {
    const current = getStoredEvaluations();
    const existingIndex = current.findIndex((e) => e.id === evaluation.id);
    if (existingIndex >= 0) {
      current[existingIndex] = evaluation;
    } else {
      current.unshift(evaluation);
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(STORAGE_KEY_EVALUATIONS, JSON.stringify(current));
    }
    syncApi.saveEvaluation(evaluation);
  } catch (err) {
    console.warn('Failed to save evaluation', err);
  }
}

export interface EvaluationDraft {
  step: number;
  customer: {
    fullName: string;
    email?: string;
    msisdn: string;
    nationalId: string;
    dateOfBirth: string;
    simActivationDate: string;
  };
  eligibility: {
    isAgeValid: boolean;
    isIdMatch: boolean;
    age: number;
    simTenureMonths: number;
  };
  segment: {
    resolvedCode: SegmentCode;
    isOverridden: boolean;
    overrideCode?: SegmentCode;
    overrideReason?: string;
    questionAnswers: Record<number, boolean>;
  };
  walletAvailable: boolean;
  parameterInputs: Record<string, any>;
  assets: {
    house?: 'yes' | 'no' | 'skip';
    land_title?: 'yes' | 'no' | 'skip';
    two_wheeler?: 'yes' | 'no' | 'skip';
    car?: 'yes' | 'no' | 'skip';
  };
  incomeBandCode?: number;
  statedIncomeKz?: number;
  updatedAt: string;
}

export function getSavedDraft(): EvaluationDraft | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DRAFT);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveDraft(draft: EvaluationDraft): void {
  try {
    draft.updatedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY_DRAFT, JSON.stringify(draft));
  } catch (err) {
    console.warn('Failed to save draft', err);
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_DRAFT);
  } catch {}
}
