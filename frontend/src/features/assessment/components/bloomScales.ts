export type BloomScaleType = 'BLOOM_6' | 'SCALE_1_5' | 'CUSTOM';

export interface ScaleLevelItem {
  code: string;
  levelLabel: string;
  labelVi: string;
  labelEn: string;
  description?: string;
  colorClass: string;
  badgeClass?: string;
}

export interface CustomGradeScaleItem {
  rank: string;
  minPct: number;
  maxPct: number;
  gpa10Min: number;
  gpa10Max: number;
  status: string;
  color: string;
}

export interface BloomScaleConfigPayload {
  scaleType?: BloomScaleType;
  customLevels?: ScaleLevelItem[];
  gradingMethod?: 'BY_COMPONENT' | 'BY_CLO';
  rankScheme?: 'MOET' | 'ECTS' | 'CUSTOM';
  cloWeights?: Record<string, number>;
  cloMeta?: Record<string, { weight?: number; assessmentMethod?: string }>;
  customGradeScale?: CustomGradeScaleItem[];
}

export const BLOOM_6_LEVELS: ScaleLevelItem[] = [
  {
    code: 'REMEMBER',
    levelLabel: 'C1',
    labelVi: 'Nhớ',
    labelEn: 'Remember',
    colorClass: 'text-sky-500 dark:text-sky-400',
    badgeClass: 'bg-sky-500/10 border-sky-500/30 text-sky-500 dark:text-sky-400',
  },
  {
    code: 'UNDERSTAND',
    levelLabel: 'C2',
    labelVi: 'Hiểu',
    labelEn: 'Understand',
    colorClass: 'text-teal-600 dark:text-teal-400',
    badgeClass: 'bg-teal-500/10 border-teal-500/30 text-teal-600 dark:text-teal-400',
  },
  {
    code: 'APPLY',
    levelLabel: 'C3',
    labelVi: 'Vận dụng',
    labelEn: 'Apply',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    badgeClass: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400',
  },
  {
    code: 'ANALYZE',
    levelLabel: 'C4',
    labelVi: 'Phân tích',
    labelEn: 'Analyze',
    colorClass: 'text-amber-600 dark:text-amber-400',
    badgeClass: 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400',
  },
  {
    code: 'EVALUATE',
    levelLabel: 'C5',
    labelVi: 'Đánh giá',
    labelEn: 'Evaluate',
    colorClass: 'text-violet-600 dark:text-violet-400',
    badgeClass: 'bg-violet-500/10 border-violet-500/30 text-violet-600 dark:text-violet-400',
  },
  {
    code: 'CREATE',
    levelLabel: 'C6',
    labelVi: 'Sáng tạo',
    labelEn: 'Create',
    colorClass: 'text-purple-600 dark:text-purple-400',
    badgeClass: 'bg-purple-500/10 border-purple-500/30 text-purple-600 dark:text-purple-400',
  },
];

export const SCALE_1_5_LEVELS: ScaleLevelItem[] = [
  {
    code: 'LEVEL_1',
    levelLabel: 'Mức 1',
    labelVi: 'Beginner',
    labelEn: 'Nhận biết cơ bản',
    description: 'Làm quen khái niệm và ghi nhớ kiến thức nền.',
    colorClass: 'text-sky-500 dark:text-sky-400',
    badgeClass: 'bg-sky-500/10 border-sky-500/30 text-sky-500 dark:text-sky-400',
  },
  {
    code: 'LEVEL_2',
    levelLabel: 'Mức 2',
    labelVi: 'Foundation',
    labelEn: 'Nền tảng vững chắc',
    description: 'Hiểu bản chất và giải thích được quy trình.',
    colorClass: 'text-teal-600 dark:text-teal-400',
    badgeClass: 'bg-teal-500/10 border-teal-500/30 text-teal-600 dark:text-teal-400',
  },
  {
    code: 'LEVEL_3',
    levelLabel: 'Mức 3',
    labelVi: 'Competent',
    labelEn: 'Thành thạo',
    description: 'Vận dụng giải quyết bài tập và tình huống thực tế.',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    badgeClass: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400',
  },
  {
    code: 'LEVEL_4',
    levelLabel: 'Mức 4',
    labelVi: 'Advanced',
    labelEn: 'Nâng cao',
    description: 'Phân tích, đánh giá và tối ưu hóa giải pháp.',
    colorClass: 'text-amber-600 dark:text-amber-400',
    badgeClass: 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400',
  },
  {
    code: 'LEVEL_5',
    levelLabel: 'Mức 5',
    labelVi: 'Mastery',
    labelEn: 'Tinh thông & Sáng tạo',
    description: 'Làm chủ hệ thống và kiến tạo giải pháp mới.',
    colorClass: 'text-purple-600 dark:text-purple-400',
    badgeClass: 'bg-purple-500/10 border-purple-500/30 text-purple-600 dark:text-purple-400',
  },
];

export const DEFAULT_CUSTOM_LEVELS: ScaleLevelItem[] = [
  {
    code: 'M1',
    levelLabel: 'M1',
    labelVi: 'Nhận biết',
    labelEn: 'Awareness',
    description: 'Ghi nhận và nhắc lại kiến thức cơ bản.',
    colorClass: 'text-sky-500 dark:text-sky-400',
    badgeClass: 'bg-sky-500/10 border-sky-500/30 text-sky-500 dark:text-sky-400',
  },
  {
    code: 'M2',
    levelLabel: 'M2',
    labelVi: 'Thực hành',
    labelEn: 'Practice',
    description: 'Áp dụng kỹ năng dưới sự hướng dẫn.',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    badgeClass: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400',
  },
  {
    code: 'M3',
    levelLabel: 'M3',
    labelVi: 'Độc lập',
    labelEn: 'Independent',
    description: 'Tự chủ phân tích và giải quyết vấn đề.',
    colorClass: 'text-amber-600 dark:text-amber-400',
    badgeClass: 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400',
  },
  {
    code: 'M4',
    levelLabel: 'M4',
    labelVi: 'Chuyên gia',
    labelEn: 'Expert',
    description: 'Thiết kế, đánh giá và dẫn dắt giải pháp.',
    colorClass: 'text-purple-600 dark:text-purple-400',
    badgeClass: 'bg-purple-500/10 border-purple-500/30 text-purple-600 dark:text-purple-400',
  },
];

export const CUSTOM_COLOR_PALETTE = [
  {
    label: 'Xanh dương',
    colorClass: 'text-sky-500 dark:text-sky-400',
    badgeClass: 'bg-sky-500/10 border-sky-500/30 text-sky-500 dark:text-sky-400',
  },
  {
    label: 'Xanh ngọc',
    colorClass: 'text-teal-600 dark:text-teal-400',
    badgeClass: 'bg-teal-500/10 border-teal-500/30 text-teal-600 dark:text-teal-400',
  },
  {
    label: 'Xanh lá',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    badgeClass: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400',
  },
  {
    label: 'Cam hổ phách',
    colorClass: 'text-amber-600 dark:text-amber-400',
    badgeClass: 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400',
  },
  {
    label: 'Tím',
    colorClass: 'text-purple-600 dark:text-purple-400',
    badgeClass: 'bg-purple-500/10 border-purple-500/30 text-purple-600 dark:text-purple-400',
  },
];

export function parseBloomScaleConfig(bloomScale: unknown): BloomScaleConfigPayload {
  if (!bloomScale || typeof bloomScale !== 'object' || Array.isArray(bloomScale)) {
    return {};
  }
  return bloomScale as BloomScaleConfigPayload;
}

export function mergeBloomScaleConfig(
  existing: unknown,
  patch: Partial<BloomScaleConfigPayload>
): BloomScaleConfigPayload {
  const base = parseBloomScaleConfig(existing);
  return {
    ...base,
    ...patch,
  };
}

export function getScaleLevelsForType(
  scaleType: BloomScaleType,
  customLevels?: ScaleLevelItem[]
): ScaleLevelItem[] {
  if (scaleType === 'SCALE_1_5') return SCALE_1_5_LEVELS;
  if (scaleType === 'CUSTOM') {
    return customLevels && customLevels.length > 0 ? customLevels : DEFAULT_CUSTOM_LEVELS;
  }
  return BLOOM_6_LEVELS;
}
