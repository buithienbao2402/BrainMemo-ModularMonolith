import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Home,
  ChevronRight,
  SlidersHorizontal,
  Award,
  CheckCircle2,
  AlertTriangle,
  Star,
  Trophy,
  Plus,
  Trash2,
  Save,
  ArrowRight,
  Info,
  Circle,
  FileCheck,
  RotateCcw,
  ExternalLink,
  Pencil,
  Check,
} from 'lucide-react';
import { Button, Skeleton, useToast } from '@/shared/ui';
import { useCourseQuery } from '@/features/course/api/courseApi';
import { CourseManageSubNav } from '@/features/course/components/CourseManageSubNav';
import {
  useAssessmentConfig,
  useUpdateAssessmentConfig,
  useClos,
  useAssessableBlocks,
  useUpsertComponentWeight,
  type CloDto,
  type ComponentDto,
} from '../api/assessmentApi';
import { OutcomesSubNav } from '../components/OutcomesSubNav';
import {
  mergeBloomScaleConfig,
  parseBloomScaleConfig,
  type CustomGradeScaleItem,
} from '../components/bloomScales';
import {
  DEFAULT_RULES_CLOS,
  DEFAULT_MOET_SCALE,
  DEFAULT_ECTS_SCALE,
  DEFAULT_ACHIEVEMENT_LEVELS,
  type MockCloItem,
} from '../components/outcomesMockData';

type GradingMethod = 'BY_COMPONENT' | 'BY_CLO';
type RankScheme = 'MOET' | 'ECTS' | 'CUSTOM';

const COMPONENT_BAR_COLORS = [
  'bg-[#ff7a1a]',
  'bg-amber-600',
  'bg-blue-600',
  'bg-indigo-600',
  'bg-purple-600',
  'bg-emerald-600',
];

const EMPTY_API_CLOS: CloDto[] = [];
const EMPTY_API_BLOCKS: ComponentDto[] = [];
const EMPTY_MOCK_CLOS: MockCloItem[] = [];

const COLOR_BADGE_MAP: Record<string, { badge: string; dot: string }> = {
  purple: {
    badge: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20',
    dot: 'bg-purple-500',
  },
  green: {
    badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    dot: 'bg-emerald-500',
  },
  blue: {
    badge: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20',
    dot: 'bg-sky-500',
  },
  yellow: {
    badge: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    dot: 'bg-amber-500',
  },
  red: {
    badge: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
    dot: 'bg-rose-500',
  },
};

export function AssessmentRulesPage() {
  const { courseId = '' } = useParams<{ courseId: string }>();
  const { pushToast } = useToast();

  const { data: course } = useCourseQuery(courseId);
  const { data: config, isLoading: isConfigLoading } = useAssessmentConfig(courseId);
  const { mutateAsync: updateConfig, isPending: isSavingConfig } = useUpdateAssessmentConfig(courseId);
  const { data: apiClos = EMPTY_API_CLOS, isLoading: isClosLoading } = useClos(courseId);
  const { data: assessableBlocks = EMPTY_API_BLOCKS } = useAssessableBlocks(courseId);
  const upsertComponentMutation = useUpsertComponentWeight(courseId);

  const courseTitle = course?.name || 'Khóa học';
  const isMock = import.meta.env.VITE_USE_MOCK === 'true';

  const activeClos: MockCloItem[] = useMemo(() => {
    if (apiClos.length > 0) {
      return apiClos.map((c: CloDto, index: number) => {
        const fb = isMock ? (DEFAULT_RULES_CLOS[index % DEFAULT_RULES_CLOS.length] ?? DEFAULT_RULES_CLOS[0]!) : undefined;
        return {
          id: c.id,
          code: c.code || fb?.code || `CLO${index + 1}`,
          description: c.description || fb?.description || '',
          bloomLevelCode: c.bloomLevelCode || fb?.bloomLevelCode || '',
          weight: fb?.weight ?? 0,
          assessmentMethod: fb?.assessmentMethod ?? '',
        };
      });
    }
    return isMock ? DEFAULT_RULES_CLOS : EMPTY_MOCK_CLOS;
  }, [apiClos, isMock]);

  // Section 1 States: Method, pass threshold, component weights & CLO weights
  const [gradingMethod, setGradingMethod] = useState<GradingMethod>('BY_COMPONENT');
  const [passThresholdPct, setPassThresholdPct] = useState<number>(50);
  const [cloWeightsState, setCloWeightsState] = useState<Record<string, number>>({});
  const [componentWeightsState, setComponentWeightsState] = useState<Record<string, number>>({});

  // Section 2 States: Rank scheme & custom grade scale
  const [rankScheme, setRankScheme] = useState<RankScheme>('MOET');
  const [customGradeScale, setCustomGradeScale] = useState<CustomGradeScaleItem[]>(DEFAULT_MOET_SCALE);

  // Section 3 States: Achievement levels
  const [achievementLevels, setAchievementLevels] = useState(DEFAULT_ACHIEVEMENT_LEVELS);
  const [editingAchievementId, setEditingAchievementId] = useState<string | null>(null);

  const [isSaving, setIsSaving] = useState(false);

  // Sync initial config from server
  useEffect(() => {
    if (!config) return;

    const rawThreshold = config.passThreshold ?? 50;
    setPassThresholdPct(rawThreshold <= 10 && rawThreshold > 0 ? rawThreshold * 10 : rawThreshold);

    const bs = parseBloomScaleConfig(config.bloomScale);
    if (bs.gradingMethod === 'BY_COMPONENT' || bs.gradingMethod === 'BY_CLO') {
      setGradingMethod(bs.gradingMethod);
    }
    if (bs.rankScheme === 'MOET' || bs.rankScheme === 'ECTS' || bs.rankScheme === 'CUSTOM') {
      setRankScheme(bs.rankScheme);
    }
    if (bs.cloWeights) {
      setCloWeightsState(bs.cloWeights);
    }
    if (Array.isArray(bs.customGradeScale) && bs.customGradeScale.length > 0) {
      setCustomGradeScale(bs.customGradeScale);
    } else if (Array.isArray(config.gradeScale) && config.gradeScale.length > 0) {
      setCustomGradeScale(
        config.gradeScale.map((item, idx) => {
          const colors = ['purple', 'green', 'blue', 'yellow', 'red'];
          return {
            rank: item.label,
            minPct: Math.round(item.min * 10),
            maxPct: Math.round(item.max * 10),
            gpa10Min: item.min,
            gpa10Max: item.max,
            status: item.label,
            color: colors[idx % colors.length] ?? 'blue',
          };
        })
      );
    }

    if (Array.isArray(config.achievementLevels) && config.achievementLevels.length > 0) {
      const dotColors = ['bg-rose-500', 'bg-amber-500', 'bg-sky-500', 'bg-emerald-500', 'bg-teal-500'];
      setAchievementLevels(
        config.achievementLevels.map((lvl, idx) => {
          const matchedDefault = DEFAULT_ACHIEVEMENT_LEVELS.find(
            (d) => d.code.toUpperCase() === lvl.code.toUpperCase()
          );
          return {
            id: matchedDefault?.id ?? `ach-srv-${idx}`,
            code: lvl.code,
            title: lvl.label,
            description: matchedDefault?.description ?? 'Tiêu chí đánh giá mức đạt chuẩn đầu ra.',
            minPct: lvl.minPct,
            maxPct: lvl.maxPct,
            isGeneralThreshold: false,
            dotColor: matchedDefault?.dotColor ?? dotColors[idx % dotColors.length]!,
          };
        })
      );
    }
  }, [config]);

  // Sync component weights from assessableBlocks
  useEffect(() => {
    const next: Record<string, number> = {};
    for (const block of assessableBlocks) {
      next[block.blockId] = block.courseWeight ?? 0;
    }
    setComponentWeightsState(next);
  }, [assessableBlocks]);

  // Sync initial CLO weights for any new CLOs
  useEffect(() => {
    if (activeClos.length > 0) {
      setCloWeightsState((prev) => {
        let changed = false;
        const next: Record<string, number> = { ...prev };
        activeClos.forEach((clo) => {
          if (next[clo.id] === undefined && next[clo.code] === undefined) {
            next[clo.code] = clo.weight;
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }
  }, [activeClos]);

  const totalCloWeight = useMemo(() => {
    return activeClos.reduce((sum, clo) => {
      const val = cloWeightsState[clo.id] ?? cloWeightsState[clo.code] ?? clo.weight;
      return sum + val;
    }, 0);
  }, [activeClos, cloWeightsState]);

  const totalComponentWeight = useMemo(() => {
    return assessableBlocks.reduce((sum, b) => {
      return sum + (componentWeightsState[b.blockId] ?? b.courseWeight ?? 0);
    }, 0);
  }, [assessableBlocks, componentWeightsState]);

  const activeTotalWeight = gradingMethod === 'BY_COMPONENT' ? totalComponentWeight : totalCloWeight;
  const isTotalWeightValid = activeTotalWeight === 100;

  // Selected Grade Scale Table
  const activeGradeScale = useMemo(() => {
    if (rankScheme === 'MOET') return DEFAULT_MOET_SCALE;
    if (rankScheme === 'ECTS') return DEFAULT_ECTS_SCALE;
    return customGradeScale;
  }, [rankScheme, customGradeScale]);

  const handleUpdateCustomGradeRow = (
    idx: number,
    patch: Partial<CustomGradeScaleItem>
  ) => {
    setCustomGradeScale((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const updated = { ...row, ...patch };
        if (patch.minPct !== undefined) {
          const clamped = Math.max(0, Math.min(100, Number(patch.minPct) || 0));
          updated.minPct = clamped;
          updated.gpa10Min = Number((clamped / 10).toFixed(2));
        }
        if (patch.maxPct !== undefined) {
          const clamped = Math.max(0, Math.min(100, Number(patch.maxPct) || 0));
          updated.maxPct = clamped;
          updated.gpa10Max = Number((clamped / 10).toFixed(2));
        }
        if (patch.rank !== undefined && row.status === row.rank) {
          updated.status = patch.rank;
        }
        return updated;
      })
    );
  };

  const handleAddCustomGradeRow = () => {
    const colors = ['purple', 'green', 'blue', 'yellow', 'red'];
    const idx = customGradeScale.length;
    setCustomGradeScale((prev) => [
      ...prev,
      {
        rank: `Xếp loại ${idx + 1}`,
        minPct: 0,
        maxPct: 50,
        gpa10Min: 0,
        gpa10Max: 5.0,
        status: `Mức ${idx + 1}`,
        color: colors[idx % colors.length] ?? 'blue',
      },
    ]);
  };

  const handleDeleteCustomGradeRow = (idx: number) => {
    if (customGradeScale.length <= 1) {
      pushToast({
        title: 'Không thể xóa',
        description: 'Bảng xếp loại học lực cần có ít nhất 1 mức.',
        tone: 'error',
      });
      return;
    }
    setCustomGradeScale((prev) => prev.filter((_, i) => i !== idx));
  };

  // Handle Reset changes
  const handleReset = () => {
    const initialCloWeights: Record<string, number> = {};
    activeClos.forEach((c) => {
      initialCloWeights[c.code] = c.weight;
    });
    setCloWeightsState(initialCloWeights);

    const initialCompWeights: Record<string, number> = {};
    assessableBlocks.forEach((b) => {
      initialCompWeights[b.blockId] = b.courseWeight ?? 0;
    });
    setComponentWeightsState(initialCompWeights);

    setGradingMethod('BY_COMPONENT');
    setRankScheme('MOET');
    setCustomGradeScale(DEFAULT_MOET_SCALE);
    setAchievementLevels(DEFAULT_ACHIEVEMENT_LEVELS);
    setPassThresholdPct(50);

    pushToast({
      title: 'Đã hoàn tác thay đổi',
      description: 'Các quy tắc đã được đưa về cấu hình mặc định.',
      tone: 'default',
    });
  };

  // Handle Save
  const handleSaveAll = async () => {
    setIsSaving(true);
    try {
      // Save component weights if any assessable blocks changed or in BY_COMPONENT mode
      for (const block of assessableBlocks) {
        const nextWeight = Math.max(
          0,
          Math.min(100, Number(componentWeightsState[block.blockId] ?? block.courseWeight ?? 0))
        );
        if (!block.isComponent && nextWeight === 0 && !(block.cloWeights?.length)) {
          continue;
        }
        if (block.courseWeight === nextWeight && block.isComponent) {
          continue;
        }
        await upsertComponentMutation.mutateAsync({
          blockId: block.blockId,
          payload: {
            courseWeight: nextWeight,
            cloWeights: block.cloWeights?.map((w) => ({ cloId: w.cloId, weight: w.weight })) ?? [],
          },
        });
      }

      // Normalize CLO weights map to include both id and code keys
      const mergedCloWeights: Record<string, number> = { ...cloWeightsState };
      for (const clo of activeClos) {
        const val = cloWeightsState[clo.id] ?? cloWeightsState[clo.code] ?? clo.weight;
        mergedCloWeights[clo.id] = val;
        mergedCloWeights[clo.code] = val;
      }

      await updateConfig({
        passThreshold: Math.max(0, Math.min(100, Number(passThresholdPct) || 0)),
        scoreSelectionRule: config?.scoreSelectionRule || 'HIGHEST',
        ploEnabled: config?.ploEnabled ?? false,
        gradeScale: activeGradeScale.map((item) => ({
          min: Number((item.minPct / 10).toFixed(2)),
          max: Number((item.maxPct / 10).toFixed(2)),
          label: item.rank,
        })),
        achievementLevels: achievementLevels.map((lvl) => ({
          code: lvl.code,
          label: lvl.title,
          minPct: lvl.minPct,
          maxPct: lvl.maxPct,
        })),
        bloomScale: mergeBloomScaleConfig(config?.bloomScale, {
          gradingMethod,
          rankScheme,
          cloWeights: mergedCloWeights,
          customGradeScale,
        }),
      });

      pushToast({
        title: 'Lưu quy tắc thành công',
        description: 'Đã lưu cấu hình quy tắc điểm tổng kết, xếp loại học lực và mức đạt CLO.',
        tone: 'success',
      });
    } catch (err: any) {
      pushToast({
        title: 'Lưu quy tắc thất bại',
        description: err?.detail || err?.message || 'Không thể lưu cấu hình quy tắc đánh giá.',
        tone: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Add Achievement Level
  const handleAddAchievementLevel = () => {
    const nextIdx = achievementLevels.length + 1;
    const newLvl = {
      id: `ach-custom-${Date.now()}`,
      code: `LEVEL_${nextIdx}`,
      title: `Mức bổ sung ${nextIdx}`,
      description: 'Tiêu chí đánh giá bổ sung cho học viên.',
      minPct: 60,
      maxPct: 80,
      isGeneralThreshold: false,
      dotColor: 'bg-teal-500',
    };
    setAchievementLevels([...achievementLevels, newLvl]);
    pushToast({
      title: 'Đã thêm mức chuẩn',
      description: `Đã thêm ${newLvl.title}. Nhấn "Lưu cấu hình quy tắc" để lưu.`,
      tone: 'default',
    });
  };

  // Handle Delete Achievement Level
  const handleDeleteAchievementLevel = (id: string) => {
    if (achievementLevels.length <= 1) return;
    setAchievementLevels(achievementLevels.filter((lvl) => lvl.id !== id));
  };

  if (isConfigLoading || isClosLoading) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
        <Skeleton className="h-6 w-72" />
        <Skeleton className="h-10 w-full rounded-full" />
        <Skeleton className="h-64 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 text-foreground">
      {/* 1. TOP BREADCRUMB */}
      <nav aria-label="Đường dẫn điều hướng" className="flex items-center gap-2 text-xs text-muted-foreground">
        <Link to="/manage/courses" className="hover:text-foreground transition-colors flex items-center gap-1.5">
          <Home className="h-3.5 w-3.5" />
          <span>Trang chủ</span>
        </Link>
        <ChevronRight className="h-3 w-3 text-muted-foreground/60" />
        <Link
          to={`/courses/${courseId}/manage/overview`}
          className="hover:text-foreground transition-colors truncate max-w-[200px] sm:max-w-xs"
        >
          Khóa học {courseTitle}
        </Link>
        <ChevronRight className="h-3 w-3 text-muted-foreground/60" />
        <span className="font-semibold text-foreground">Quy tắc điểm</span>
      </nav>

      {/* 2. PRIMARY HORIZONTAL TABS */}
      <CourseManageSubNav courseId={courseId} activeTab="outcomes" />

      {/* 3. INNER CHUẨN ĐẦU RA SUB-TABS */}
      <OutcomesSubNav
        courseId={courseId}
        activeTab="rules"
        matrixCount={assessableBlocks.length}
      />

      {/* Top decorative accent bar */}
      <div className="w-1.5 h-6 bg-[#ff7a1a] rounded-full" aria-hidden="true" />

      {/* 4. SECTION 1: QUY TẮC ĐIỂM TỔNG KẾT */}
      <section
        aria-labelledby="grading-rule-heading"
        className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-muted/60 dark:bg-muted/30 border border-border/80 flex items-center justify-center shrink-0 mt-0.5">
              <FileCheck className="h-5 w-5 text-[#ff7a1a]" />
            </div>
            <div className="space-y-0.5">
              <h2 id="grading-rule-heading" className="text-sm sm:text-base font-bold uppercase tracking-wider text-foreground">
                Quy tắc điểm tổng kết
              </h2>
              <p className="text-xs text-muted-foreground">
                Cấu hình cách thức tính điểm tổng kết, ngưỡng đạt và phân bổ tỷ lệ đánh giá
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <label htmlFor="pass-threshold-input">Ngưỡng đạt:</label>
              <input
                id="pass-threshold-input"
                type="number"
                min={0}
                max={100}
                value={passThresholdPct}
                onChange={(e) => setPassThresholdPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                className="w-14 h-7 text-center text-xs font-bold rounded-lg border border-input bg-background focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
              />
              <span>%</span>
            </div>

            <div className="text-xs font-semibold text-muted-foreground">
              Tổng trọng số:{' '}
              <span className="font-bold text-foreground">{activeTotalWeight}% / 100%</span>
            </div>
            {isTotalWeightValid ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Hợp lệ</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>{activeTotalWeight > 100 ? `Vượt ${activeTotalWeight - 100}%` : 'Chưa đủ 100%'}</span>
              </span>
            )}
          </div>
        </div>

        {/* Phương thức tính điểm tổng kết */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#ff7a1a]" />
            <span>Phương thức tính điểm tổng kết:</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Card 1: Tính theo bài đánh giá */}
            <button
              type="button"
              onClick={() => setGradingMethod('BY_COMPONENT')}
              className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all ${
                gradingMethod === 'BY_COMPONENT'
                  ? 'border-[#ff7a1a] bg-[#ff7a1a]/10 ring-1 ring-[#ff7a1a] text-foreground'
                  : 'border-border/80 bg-muted/20 hover:border-border hover:bg-muted/40'
              }`}
            >
              <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${gradingMethod === 'BY_COMPONENT' ? 'bg-[#ff7a1a] text-white' : 'bg-muted'}`}>
                <SlidersHorizontal className="h-4 w-4" />
              </div>
              <div className="space-y-0.5">
                <span className={`text-xs sm:text-sm font-bold block ${gradingMethod === 'BY_COMPONENT' ? 'text-[#ff7a1a]' : 'text-foreground'}`}>
                  Tính theo bài đánh giá (Mặc định)
                </span>
                <span className="text-[11px] text-muted-foreground block">
                  Tổng hợp điểm từ các cột điểm bài tập, quiz, lab và bài thi.
                </span>
              </div>
            </button>

            {/* Card 2: Tính theo CLO */}
            <button
              type="button"
              onClick={() => setGradingMethod('BY_CLO')}
              className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all ${
                gradingMethod === 'BY_CLO'
                  ? 'border-[#ff7a1a] bg-[#ff7a1a]/10 ring-1 ring-[#ff7a1a] text-foreground'
                  : 'border-border/80 bg-muted/20 hover:border-border hover:bg-muted/40'
              }`}
            >
              <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${gradingMethod === 'BY_CLO' ? 'bg-[#ff7a1a] text-white' : 'bg-muted'}`}>
                <Award className="h-4 w-4" />
              </div>
              <div className="space-y-0.5">
                <span className={`text-xs sm:text-sm font-bold block ${gradingMethod === 'BY_CLO' ? 'text-[#ff7a1a]' : 'text-foreground'}`}>
                  Tính theo CLO (Chuẩn đầu ra)
                </span>
                <span className="text-[11px] text-muted-foreground block">
                  Tính tự động từ mức độ tích lũy các chuẩn đầu ra khóa học.
                </span>
              </div>
            </button>
          </div>

          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-muted/30 border border-border/60 text-xs text-muted-foreground leading-relaxed">
            <Info className="h-4 w-4 text-[#ff7a1a] shrink-0 mt-0.5" />
            <span>
              {gradingMethod === 'BY_COMPONENT'
                ? 'Điểm tổng kết được tính theo trung bình có trọng số (%) của từng bài kiểm tra / bài tập thành phần bên dưới.'
                : 'Điểm tổng kết được tổng hợp tự động từ mức độ đạt các chuẩn đầu ra (CLO) của học viên theo trọng số % của từng CLO.'}
            </span>
          </div>
        </div>

        {/* Multi-segment color progress bar */}
        <div className="space-y-2 pt-1">
          <div className="h-3 w-full rounded-full bg-muted/50 overflow-hidden flex">
            {gradingMethod === 'BY_COMPONENT'
              ? assessableBlocks.map((block, idx) => {
                  const weight = componentWeightsState[block.blockId] ?? block.courseWeight ?? 0;
                  const barColor = COMPONENT_BAR_COLORS[idx % COMPONENT_BAR_COLORS.length];
                  return (
                    <div
                      key={block.blockId}
                      style={{ width: `${Math.min(100, weight)}%` }}
                      title={`${block.title}: ${weight}%`}
                      className={`${barColor} h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full border-r border-background/20 last:border-r-0`}
                    />
                  );
                })
              : activeClos.map((clo, idx) => {
                  const weight = cloWeightsState[clo.id] ?? cloWeightsState[clo.code] ?? clo.weight;
                  const barColor = COMPONENT_BAR_COLORS[idx % COMPONENT_BAR_COLORS.length];
                  return (
                    <div
                      key={clo.code}
                      style={{ width: `${Math.min(100, weight)}%` }}
                      title={`${clo.code}: ${weight}%`}
                      className={`${barColor} h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full border-r border-background/20 last:border-r-0`}
                    />
                  );
                })}
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold">
            <span>0%</span>
            <span className="text-foreground font-bold">
              {gradingMethod === 'BY_COMPONENT'
                ? `Đã phân bổ ${assessableBlocks.length} bài đánh giá (${totalComponentWeight}%)`
                : `Đã phân bổ ${activeClos.length} chuẩn đầu ra CLO (${totalCloWeight}%)`}
            </span>
            <span>100%</span>
          </div>
        </div>

        {/* Component OR CLO weights editable list */}
        {gradingMethod === 'BY_COMPONENT' ? (
          assessableBlocks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/15 p-6 text-center space-y-2">
              <p className="text-xs sm:text-sm text-muted-foreground">
                Chưa có bài đánh giá (Quiz / Bài tập) nào được xuất bản trong khóa học.
              </p>
              <Link
                to={`/courses/${courseId}/manage/content`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#ff7a1a] hover:underline"
              >
                <span>Đi tới Danh sách chương để tạo bài đánh giá</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5 pt-2">
              {assessableBlocks.map((block, idx) => {
                const weight = componentWeightsState[block.blockId] ?? block.courseWeight ?? 0;
                const barColor = COMPONENT_BAR_COLORS[idx % COMPONENT_BAR_COLORS.length];

                return (
                  <div
                    key={block.blockId}
                    className="flex items-center justify-between gap-3 p-3 sm:p-3.5 rounded-xl border border-border/80 bg-muted/20 hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`h-6 w-6 rounded-full ${barColor} text-white text-xs font-bold flex items-center justify-center shrink-0`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs sm:text-sm font-semibold text-foreground block truncate">
                          {block.title}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {block.sourceKind} • Điểm tối đa: {block.maxScore}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        aria-label={`Trọng số của ${block.title}`}
                        value={weight}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                          setComponentWeightsState((prev) => ({
                            ...prev,
                            [block.blockId]: val,
                          }));
                        }}
                        className="w-16 h-8 text-center text-xs font-bold rounded-lg border border-input bg-background focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                      />
                      <span className="text-xs sm:text-sm font-bold text-muted-foreground">%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : activeClos.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-muted/15 p-6 text-center space-y-2">
            <p className="text-xs sm:text-sm text-muted-foreground">
              Khóa học chưa có chuẩn đầu ra (CLO) nào.
            </p>
            <Link
              to={`/courses/${courseId}/manage/outcomes`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#ff7a1a] hover:underline"
            >
              <span>Đi tới mục CLO để tạo chuẩn đầu ra</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="space-y-2.5 pt-2">
            {activeClos.map((clo, idx) => {
              const weight = cloWeightsState[clo.id] ?? cloWeightsState[clo.code] ?? clo.weight;
              const barColor = COMPONENT_BAR_COLORS[idx % COMPONENT_BAR_COLORS.length];

              return (
                <div
                  key={clo.id || clo.code}
                  className="flex items-center justify-between gap-3 p-3 sm:p-3.5 rounded-xl border border-border/80 bg-muted/20 hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`h-6 w-6 rounded-full ${barColor} text-white text-xs font-bold flex items-center justify-center shrink-0`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <span className="text-xs sm:text-sm font-semibold text-foreground block">
                        {clo.code}: {clo.description}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 pl-3">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      aria-label={`Trọng số của ${clo.code}`}
                      value={weight}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                        setCloWeightsState((prev) => ({
                          ...prev,
                          [clo.id]: val,
                          [clo.code]: val,
                        }));
                      }}
                      className="w-16 h-8 text-center text-xs font-bold rounded-lg border border-input bg-background focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                    />
                    <span className="text-xs sm:text-sm font-bold text-muted-foreground">%</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Section 1 Footer Link */}
        <div className="flex items-center justify-between pt-3 border-t border-border/60 text-xs">
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#ff7a1a]" />
            <span>
              {gradingMethod === 'BY_COMPONENT'
                ? 'Cần liên kết bài đánh giá với CLO?'
                : 'Cần thêm hoặc sửa danh sách CLO?'}
            </span>
          </div>
          <Link
            to={
              gradingMethod === 'BY_COMPONENT'
                ? `/courses/${courseId}/manage/outcomes/mapping`
                : `/courses/${courseId}/manage/outcomes`
            }
            className="text-[#ff7a1a] hover:underline font-semibold inline-flex items-center gap-1"
          >
            <span>
              {gradingMethod === 'BY_COMPONENT' ? 'Đi tới Ma trận bài đánh giá' : 'Đi tới mục CLO'}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      {/* 5. SECTION 2: XẾP LOẠI HỌC LỰC */}
      <section
        aria-labelledby="grading-scale-heading"
        className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Star className="h-4 w-4 text-[#ff7a1a]" />
            <h2 id="grading-scale-heading" className="text-sm sm:text-base font-bold uppercase tracking-wider text-foreground">
              Xếp loại học lực
            </h2>
          </div>

          {rankScheme === 'CUSTOM' && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddCustomGradeRow}
              className="rounded-xl text-xs font-semibold gap-1.5 self-start sm:self-auto"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Thêm mức xếp loại</span>
            </Button>
          )}
        </div>

        {/* 3 Option Radio Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* Card 1: Hệ 5 mức MOET */}
          <button
            type="button"
            onClick={() => setRankScheme('MOET')}
            className={`flex items-start justify-between p-4 rounded-xl border text-left transition-all ${
              rankScheme === 'MOET'
                ? 'border-[#ff7a1a] bg-[#ff7a1a]/5 ring-1 ring-[#ff7a1a]/30'
                : 'border-border/80 bg-muted/20 hover:border-border hover:bg-muted/40'
            }`}
          >
            <div className="space-y-1 pr-2">
              <span className={`text-sm font-bold block ${rankScheme === 'MOET' ? 'text-[#ff7a1a]' : 'text-foreground'}`}>
                Hệ 5 mức MOET
              </span>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Xuất sắc, Giỏi, Khá, Trung bình, Yếu/Trượt.
              </p>
            </div>
            {rankScheme === 'MOET' ? (
              <CheckCircle2 className="h-5 w-5 text-[#ff7a1a] shrink-0 mt-0.5" />
            ) : (
              <Circle className="h-5 w-5 text-muted-foreground/40 shrink-0 mt-0.5" />
            )}
          </button>

          {/* Card 2: Hệ tín chỉ Chữ (ECTS) */}
          <button
            type="button"
            onClick={() => setRankScheme('ECTS')}
            className={`flex items-start justify-between p-4 rounded-xl border text-left transition-all ${
              rankScheme === 'ECTS'
                ? 'border-[#ff7a1a] bg-[#ff7a1a]/5 ring-1 ring-[#ff7a1a]/30'
                : 'border-border/80 bg-muted/20 hover:border-border hover:bg-muted/40'
            }`}
          >
            <div className="space-y-1 pr-2">
              <span className={`text-sm font-bold block ${rankScheme === 'ECTS' ? 'text-[#ff7a1a]' : 'text-foreground'}`}>
                Hệ tín chỉ Chữ (ECTS)
              </span>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Thang điểm A, B, C, D, F quốc tế.
              </p>
            </div>
            {rankScheme === 'ECTS' ? (
              <CheckCircle2 className="h-5 w-5 text-[#ff7a1a] shrink-0 mt-0.5" />
            ) : (
              <Circle className="h-5 w-5 text-muted-foreground/40 shrink-0 mt-0.5" />
            )}
          </button>

          {/* Card 3: Tùy biến khung điểm */}
          <button
            type="button"
            onClick={() => setRankScheme('CUSTOM')}
            className={`flex items-start justify-between p-4 rounded-xl border text-left transition-all ${
              rankScheme === 'CUSTOM'
                ? 'border-[#ff7a1a] bg-[#ff7a1a]/5 ring-1 ring-[#ff7a1a]/30'
                : 'border-border/80 bg-muted/20 hover:border-border hover:bg-muted/40'
            }`}
          >
            <div className="space-y-1 pr-2">
              <span className={`text-sm font-bold block ${rankScheme === 'CUSTOM' ? 'text-[#ff7a1a]' : 'text-foreground'}`}>
                Tùy biến khung điểm
              </span>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Tự do chỉnh sửa nhãn và dải phần trăm (%).
              </p>
            </div>
            {rankScheme === 'CUSTOM' ? (
              <CheckCircle2 className="h-5 w-5 text-[#ff7a1a] shrink-0 mt-0.5" />
            ) : (
              <Circle className="h-5 w-5 text-muted-foreground/40 shrink-0 mt-0.5" />
            )}
          </button>
        </div>

        {/* Grade scale table */}
        <div
          className="overflow-x-auto rounded-xl border border-border/80"
          tabIndex={0}
          role="region"
          aria-labelledby="grading-scale-heading"
        >
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-border/70 text-xs font-bold text-muted-foreground uppercase tracking-wider bg-muted/20">
                <th scope="col" className="py-3 px-4 sm:px-6">Danh hiệu xếp loại</th>
                <th scope="col" className="py-3 px-4 sm:px-6">Dải điểm %</th>
                <th scope="col" className="py-3 px-4 sm:px-6">Quy đổi hệ 10</th>
                <th scope="col" className="py-3 px-4 sm:px-6 text-right">
                  {rankScheme === 'CUSTOM' ? 'Trạng thái / Thao tác' : 'Trạng thái'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {activeGradeScale.map((row, idx) => {
                const palette = COLOR_BADGE_MAP[row.color] ?? COLOR_BADGE_MAP.red!;

                if (rankScheme === 'CUSTOM') {
                  return (
                    <tr key={`custom-grade-${idx}`} className="hover:bg-muted/20 transition-colors">
                      <td className="py-3 px-4 sm:px-6">
                        <div className="flex items-center gap-2">
                          <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${palette.dot}`} />
                          <input
                            type="text"
                            value={row.rank}
                            aria-label={`Tên xếp loại hàng ${idx + 1}`}
                            onChange={(e) => handleUpdateCustomGradeRow(idx, { rank: e.target.value })}
                            className="w-40 h-8 px-2.5 text-xs font-semibold rounded-lg border border-input bg-background focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                          />
                        </div>
                      </td>

                      <td className="py-3 px-4 sm:px-6">
                        <div className="flex items-center gap-1.5 text-xs">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            aria-label={`Điểm tối thiểu % của ${row.rank}`}
                            value={row.minPct}
                            onChange={(e) =>
                              handleUpdateCustomGradeRow(idx, { minPct: Number(e.target.value) })
                            }
                            className="w-14 h-8 text-center font-mono font-bold rounded-lg border border-input bg-background focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                          />
                          <span className="text-muted-foreground">% —</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            aria-label={`Điểm tối đa % của ${row.rank}`}
                            value={row.maxPct}
                            onChange={(e) =>
                              handleUpdateCustomGradeRow(idx, { maxPct: Number(e.target.value) })
                            }
                            className="w-14 h-8 text-center font-mono font-bold rounded-lg border border-input bg-background focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                          />
                          <span className="text-muted-foreground">%</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 sm:px-6 font-mono text-xs sm:text-sm text-foreground">
                        {row.gpa10Min.toFixed(1)} — {row.gpa10Max.toFixed(1)}
                      </td>

                      <td className="py-3 px-4 sm:px-6 text-right">
                        <div className="inline-flex items-center gap-2">
                          <input
                            type="text"
                            value={row.status}
                            aria-label={`Nhãn trạng thái của ${row.rank}`}
                            onChange={(e) => handleUpdateCustomGradeRow(idx, { status: e.target.value })}
                            className="w-28 h-8 px-2.5 text-xs font-semibold rounded-lg border border-input bg-background focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                          />
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomGradeRow(idx)}
                            aria-label={`Xóa mức ${row.rank}`}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr key={row.rank} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3.5 px-4 sm:px-6 font-semibold text-foreground flex items-center gap-2.5">
                      <span className={`h-2.5 w-2.5 rounded-full ${palette.dot}`} />
                      <span>{row.rank}</span>
                    </td>

                    <td className="py-3.5 px-4 sm:px-6 font-mono text-xs sm:text-sm text-foreground">
                      {row.minPct === 0 ? `< ${row.maxPct}%` : `${row.minPct} — ${row.maxPct === 100 ? '100%' : `< ${row.maxPct}%`}`}
                    </td>

                    <td className="py-3.5 px-4 sm:px-6 font-mono text-xs sm:text-sm text-foreground">
                      {row.gpa10Min === 0 ? `< ${row.gpa10Max.toFixed(1)}` : `${row.gpa10Min.toFixed(1)} — ${row.gpa10Max.toFixed(1)}`}
                    </td>

                    <td className="py-3.5 px-4 sm:px-6 text-right whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${palette.badge}`}>
                        {row.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 6. SECTION 3: MỨC ĐẠT CLO */}
      <section
        aria-labelledby="clo-achievement-heading"
        className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <Trophy className="h-4 w-4 text-[#ff7a1a]" />
              <h2 id="clo-achievement-heading" className="text-sm sm:text-base font-bold uppercase tracking-wider text-foreground">
                Mức đạt CLO
              </h2>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-3xl">
              Khung thang đo đánh giá mức độ thuần thục của học viên đối với từng chuẩn đầu ra môn học dựa trên điểm số trung bình tích lũy từ các bài kiểm tra được gán nhãn ma trận CLO tương ứng.
            </p>
          </div>

          <Button
            type="button"
            onClick={handleAddAchievementLevel}
            aria-label="Thêm mức chuẩn"
            variant="outline"
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl font-semibold shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Thêm mức chuẩn</span>
          </Button>
        </div>

        {/* Level Cards List */}
        <div className="space-y-3">
          {achievementLevels.map((lvl) => {
            return (
              <div
                key={lvl.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-border/80 bg-muted/20 hover:bg-muted/30 transition-colors"
              >
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <span className={`h-3 w-3 rounded-full ${lvl.dotColor} shrink-0 mt-1.5`} />
                  <div className="space-y-1 flex-1 min-w-0">
                    {editingAchievementId === lvl.id ? (
                      <div className="flex items-center gap-2 max-w-md">
                        <input
                          type="text"
                          value={lvl.title}
                          aria-label={`Tên mức đạt ${lvl.code}`}
                          onChange={(e) =>
                            setAchievementLevels(
                              achievementLevels.map((l) =>
                                l.id === lvl.id ? { ...l, title: e.target.value } : l
                              )
                            )
                          }
                          className="w-full text-sm font-bold text-foreground bg-background border border-input rounded-md px-2 py-0.5 focus:border-[#ff7a1a] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setEditingAchievementId(null)}
                          aria-label={`Xong chỉnh sửa ${lvl.code}`}
                          className="p-1 rounded-md text-emerald-600 hover:bg-emerald-500/10"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-foreground">{lvl.title}</span>
                        <button
                          type="button"
                          onClick={() => setEditingAchievementId(lvl.id)}
                          aria-label={`Chỉnh sửa tên mức ${lvl.title}`}
                          className="p-1 rounded-md text-muted-foreground hover:text-[#ff7a1a] hover:bg-muted transition-colors"
                          title="Đổi tên mức đạt"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                    <span className="text-xs text-muted-foreground block">
                      {lvl.description}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <span className="text-xs text-muted-foreground font-semibold">Từ:</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    aria-label={`Ngưỡng tối thiểu của ${lvl.title}`}
                    value={lvl.minPct}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                      setAchievementLevels(
                        achievementLevels.map((l) => (l.id === lvl.id ? { ...l, minPct: val } : l))
                      );
                    }}
                    className="w-14 h-8 text-center text-xs font-bold rounded-lg border border-input bg-background focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                  />
                  <span className="text-xs text-muted-foreground font-semibold">% đến</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    aria-label={`Ngưỡng tối đa của ${lvl.title}`}
                    value={lvl.maxPct}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                      setAchievementLevels(
                        achievementLevels.map((l) => (l.id === lvl.id ? { ...l, maxPct: val } : l))
                      );
                    }}
                    className="w-14 h-8 text-center text-xs font-bold rounded-lg border border-input bg-background focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                  />
                  <span className="text-xs text-muted-foreground font-semibold">%</span>

                  {achievementLevels.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteAchievementLevel(lvl.id)}
                      aria-label={`Xóa mức ${lvl.title}`}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors ml-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 7. SAVE FOOTER */}
      <div className="flex items-center justify-end gap-3 pt-4 pb-8">
        <Button
          type="button"
          variant="outline"
          onClick={handleReset}
          disabled={isSaving || isSavingConfig}
          className="rounded-xl font-semibold border-border/80 hover:bg-muted/50 flex items-center gap-1.5 px-4 py-2.5"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Hủy thay đổi</span>
        </Button>

        <Button
          type="button"
          onClick={handleSaveAll}
          disabled={isSaving || isSavingConfig}
          className="bg-[#ff7a1a] hover:bg-[#e86f17] text-white flex items-center gap-2 px-6 py-2.5 rounded-xl font-semibold shadow-md"
        >
          <Save className="h-4 w-4" />
          <span>{isSaving || isSavingConfig ? 'Đang lưu...' : 'Lưu cấu hình quy tắc'}</span>
        </Button>
      </div>
    </div>
  );
}
