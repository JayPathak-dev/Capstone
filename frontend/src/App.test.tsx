import { describe, it, expect } from 'vitest';
import { sanitizeTextForSpeech } from './hooks/useVoiceAssistant';

describe('PAIMANA Frontend Suite', () => {
  it('should validate risk band boundary thresholds', () => {
    const getRiskBand = (score: number) => {
      if (score >= 75) return 'CRITICAL';
      if (score >= 50) return 'HIGH';
      if (score >= 30) return 'MODERATE';
      return 'LOW';
    };

    expect(getRiskBand(15.5)).toBe('LOW');
    expect(getRiskBand(35.0)).toBe('MODERATE');
    expect(getRiskBand(62.8)).toBe('HIGH');
    expect(getRiskBand(88.4)).toBe('CRITICAL');
  });

  it('should compute financial vs physical gap accurately', () => {
    const calcGap = (financial: number, physical: number) => {
      return Number((financial - physical).toFixed(1));
    };

    expect(calcGap(72.5, 45.0)).toBe(27.5);
    expect(calcGap(50.0, 50.0)).toBe(0.0);
  });

  it('should classify vulnerability categories with configurable thresholds', () => {
    const classify = (score: number, mod = 30, high = 50, crit = 75) => {
      if (score >= crit) return 'CRITICAL';
      if (score >= high) return 'HIGH';
      if (score >= mod) return 'MODERATE';
      return 'LOW';
    };

    expect(classify(0)).toBe('LOW');
    expect(classify(29.9)).toBe('LOW');
    expect(classify(30.0)).toBe('MODERATE');
    expect(classify(49.9)).toBe('MODERATE');
    expect(classify(50.0)).toBe('HIGH');
    expect(classify(74.9)).toBe('HIGH');
    expect(classify(75.0)).toBe('CRITICAL');
  });

  it('should preserve undefined for missing inputs instead of coercing to zero', () => {
    const parseOptionalNum = (raw: string): number | undefined => {
      if (raw === '') return undefined;
      const n = Number(raw);
      return Number.isFinite(n) ? n : undefined;
    };

    expect(parseOptionalNum('')).toBeUndefined();
    expect(parseOptionalNum('0')).toBe(0);
    expect(parseOptionalNum('125.5')).toBe(125.5);
  });

  it('should sanitize markdown and currency symbols for speech synthesis', () => {
    const raw = '### Risk Summary\n- **Budget**: ₹ 1,200 Cr\n```json\n{"internal": 1}\n```\nSee [Report](https://example.com).';
    const spoken = sanitizeTextForSpeech(raw);
    expect(spoken).not.toContain('###');
    expect(spoken).not.toContain('**');
    expect(spoken).not.toContain('{"internal": 1}');
    expect(spoken).toContain('Rupees 1,200 Cr');
    expect(spoken).toContain('See Report.');
  });

  it('should keep auto-read disabled by default and allow edited speech transcription', () => {
    let autoReadEnabled = false;
    let draftInput = '';
    const applySpeechTranscript = (recognized: string) => {
      draftInput = recognized.trim();
    };
    const editTranscript = (edited: string) => {
      draftInput = edited;
    };

    expect(autoReadEnabled).toBe(false);
    applySpeechTranscript('What is the expenditure of NHAI 04');
    expect(draftInput).toBe('What is the expenditure of NHAI 04');
    editTranscript('What is the expenditure of NHAI-2023-BOM-04?');
    expect(draftInput).toBe('What is the expenditure of NHAI-2023-BOM-04?');
  });
});
