import { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Home,
  ChevronRight,
  Plus,
  Edit2,
  Trash2,
  Link2,
  CheckCircle2,
  Circle,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import { Button, Skeleton, useToast } from '@/shared/ui';
import { useCourseQuery } from '@/features/course/api/courseApi';
import { CourseManageSubNav } from '@/features/course/components/CourseManageSubNav';
import {
  useClos,
  useCreateClo,
  useUpdateClo,
  useDeleteClo,
  useAssessableBlocks,
  useAssessmentConfig,
  useUpdateAssessmentConfig,
  useUpsertComponentWeight,
  type CloDto,
  type ComponentDto,
} from '../api/assessmentApi';
import { OutcomesSubNav } from '../components/OutcomesSubNav';
import { BloomBadge } from '../components/BloomBadge';
import { CloFormModal, type CloFormData } from '../components/CloFormModal';
import { DeleteConfirmModal } from '../components/DeleteConfirmModal';
import { LinkAssessmentToCloModal } from '../components/LinkAssessmentToCloModal';
import {
  BLOOM_6_LEVELS,
  SCALE_1_5_LEVELS,
  DEFAULT_CUSTOM_LEVELS,
  CUSTOM_COLOR_PALETTE,
  parseBloomScaleConfig,
  mergeBloomScaleConfig,
  getScaleLevelsForType,
  type BloomScaleType,
  type ScaleLevelItem,
} from '../components/bloomScales';
import { DEFAULT_CLOS, type MockCloItem } from '../components/outcomesMockData';

const EMPTY_API_CLOS: CloDto[] = [];
const EMPTY_API_BLOCKS: ComponentDto[] = [];

export function OutcomesManagementPage() {
  const { courseId = '' } = useParams<{ courseId: string }>();
  const { pushToast } = useToast();

  const { data: course } = useCourseQuery(courseId);
  const { data: apiClos = EMPTY_API_CLOS, isLoading: isClosLoading } = useClos(courseId);
  const { data: assessableBlocks = EMPTY_API_BLOCKS } = useAssessableBlocks(courseId);
  const { data: config } = useAssessmentConfig(courseId);

  const createCloMutation = useCreateClo(courseId);
  const updateCloMutation = useUpdateClo(courseId);
  const deleteCloMutation = useDeleteClo(courseId);
  const updateConfigMutation = useUpdateAssessmentConfig(courseId);
  const upsertComponentWeightMutation = useUpsertComponentWeight(courseId);

  // Selected Bloom scale type & custom levels (persisted in AssessmentConfig.bloomScale)
  const [bloomScaleType, setBloomScaleType] = useState<BloomScaleType>('BLOOM_6');
  const [customLevels, setCustomLevels] = useState<ScaleLevelItem[]>(DEFAULT_CUSTOM_LEVELS);
  const [isEditingCustomScale, setIsEditingCustomScale] = useState(false);

  // Modal states
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingClo, setEditingClo] = useState<CloFormData | null>(null);
  const [cloToDelete, setCloToDelete] = useState<{ id: string; code: string } | null>(null);
  const [cloToLink, setCloToLink] = useState<{
    id: string;
    code: string;
    description: string;
  } | null>(null);

  // Sync Bloom scale configuration from backend AssessmentConfig
  useEffect(() => {
    if (!config?.bloomScale) return;
    const parsed = parseBloomScaleConfig(config.bloomScale);
    if (
      parsed.scaleType === 'BLOOM_6' ||
      parsed.scaleType === 'SCALE_1_5' ||
      parsed.scaleType === 'CUSTOM'
    ) {
      setBloomScaleType(parsed.scaleType);
    }
    if (Array.isArray(parsed.customLevels) && parsed.customLevels.length > 0) {
      setCustomLevels(parsed.customLevels);
    }
  }, [config]);

  const savedBloomConfig = useMemo(
    () => parseBloomScaleConfig(config?.bloomScale),
    [config?.bloomScale]
  );

  const activeScaleLevels = useMemo(
    () => getScaleLevelsForType(bloomScaleType, customLevels),
    [bloomScaleType, customLevels]
  );

  const courseTitle = course?.name || 'Khóa học';
  const isMock = import.meta.env.VITE_USE_MOCK === 'true';

  const displayClos: MockCloItem[] = useMemo(() => {
    if (apiClos.length > 0) {
      return apiClos.map((c: CloDto, index: number) => {
        const fallback = isMock
          ? (DEFAULT_CLOS[index % DEFAULT_CLOS.length] ?? DEFAULT_CLOS[0]!)
          : undefined;
        const persistedWeight =
          savedBloomConfig.cloWeights?.[c.id] ??
          savedBloomConfig.cloWeights?.[c.code] ??
          savedBloomConfig.cloMeta?.[c.id]?.weight;

        // Compute linked assessment methods from real assessableBlocks
        const linkedMethods = assessableBlocks
          .map((block) => {
            const cw = block.cloWeights?.find((w) => w.cloId === c.id);
            return cw ? `${block.title} (${cw.weight}%)` : null;
          })
          .filter((v): v is string => Boolean(v));

        const persistedMethod = savedBloomConfig.cloMeta?.[c.id]?.assessmentMethod;
        const resolvedMethod =
          linkedMethods.length > 0
            ? linkedMethods.join(', ')
            : persistedMethod ?? fallback?.assessmentMethod ?? '';

        return {
          id: c.id,
          code: c.code || fallback?.code || `CLO${index + 1}`,
          description: c.description || fallback?.description || '',
          bloomLevelCode: c.bloomLevelCode || fallback?.bloomLevelCode || '',
          weight: persistedWeight ?? fallback?.weight ?? 0,
          assessmentMethod: resolvedMethod,
        };
      });
    }
    return isMock ? DEFAULT_CLOS : [];
  }, [apiClos, assessableBlocks, isMock, savedBloomConfig]);

  const persistConfigWithBloomPatch = async (
    patch: Parameters<typeof mergeBloomScaleConfig>[1]
  ) => {
    await updateConfigMutation.mutateAsync({
      passThreshold: config?.passThreshold ?? 50,
      scoreSelectionRule: config?.scoreSelectionRule || 'HIGHEST',
      gradeScale: config?.gradeScale ?? null,
      achievementLevels: config?.achievementLevels ?? null,
      ploEnabled: config?.ploEnabled ?? false,
      bloomScale: mergeBloomScaleConfig(config?.bloomScale, patch),
    });
  };

  const handleSelectBloomScale = async (nextType: BloomScaleType) => {
    const previousType = bloomScaleType;
    setBloomScaleType(nextType);
    setIsEditingCustomScale(nextType === 'CUSTOM');

    try {
      await persistConfigWithBloomPatch({
        scaleType: nextType,
        customLevels: nextType === 'CUSTOM' ? customLevels : savedBloomConfig.customLevels,
      });
      pushToast({
        title: 'Đã cập nhật thang đo',
        description:
          nextType === 'BLOOM_6'
            ? 'Áp dụng thang Bloom 6 mức chuẩn.'
            : nextType === 'SCALE_1_5'
              ? 'Áp dụng thang số 1 - 5 (Beginner → Mastery).'
              : 'Đã chuyển sang thang đo tự đặt. Hãy tùy chỉnh các bậc bên dưới và nhấn Lưu.',
        tone: 'success',
      });
    } catch {
      setBloomScaleType(previousType);
      pushToast({
        title: 'Không thể lưu thang đo',
        description: 'Có lỗi xảy ra khi cập nhật cấu hình thang đo cho khóa học.',
        tone: 'error',
      });
    }
  };

  const handleAddCustomLevel = () => {
    const nextNum = customLevels.length + 1;
    const palette = CUSTOM_COLOR_PALETTE[(nextNum - 1) % CUSTOM_COLOR_PALETTE.length]!;
    setCustomLevels((prev) => [
      ...prev,
      {
        code: `M${nextNum}`,
        levelLabel: `M${nextNum}`,
        labelVi: `Bậc ${nextNum}`,
        labelEn: `Level ${nextNum}`,
        description: 'Mô tả mức độ nhận thức',
        colorClass: palette.colorClass,
        badgeClass: palette.badgeClass,
      },
    ]);
    setIsEditingCustomScale(true);
  };

  const handleUpdateCustomLevel = (
    idx: number,
    field: keyof ScaleLevelItem,
    value: string
  ) => {
    setCustomLevels((prev) =>
      prev.map((lvl, i) => {
        if (i !== idx) return lvl;
        if (field === 'levelLabel') {
          const trimmed = value.trim() || `M${i + 1}`;
          return { ...lvl, levelLabel: value, code: trimmed.toUpperCase() };
        }
        return { ...lvl, [field]: value };
      })
    );
  };

  const handleCycleCustomLevelColor = (idx: number) => {
    setCustomLevels((prev) =>
      prev.map((lvl, i) => {
        if (i !== idx) return lvl;
        const curIdx = CUSTOM_COLOR_PALETTE.findIndex((p) => p.colorClass === lvl.colorClass);
        const nextPalette = CUSTOM_COLOR_PALETTE[(curIdx + 1) % CUSTOM_COLOR_PALETTE.length]!;
        return {
          ...lvl,
          colorClass: nextPalette.colorClass,
          badgeClass: nextPalette.badgeClass,
        };
      })
    );
  };

  const handleDeleteCustomLevel = (idx: number) => {
    if (customLevels.length <= 1) {
      pushToast({
        title: 'Không thể xóa',
        description: 'Thang đo tùy chỉnh cần có ít nhất 1 mức độ.',
        tone: 'error',
      });
      return;
    }
    setCustomLevels((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveCustomScale = async () => {
    const sanitized = customLevels.map((lvl, i) => {
      const label = lvl.levelLabel.trim() || `M${i + 1}`;
      return {
        ...lvl,
        levelLabel: label,
        code: (lvl.code || label).trim().toUpperCase(),
        labelVi: lvl.labelVi.trim() || `Mức ${i + 1}`,
        labelEn: lvl.labelEn.trim() || `Level ${i + 1}`,
      };
    });

    setCustomLevels(sanitized);
    try {
      await persistConfigWithBloomPatch({
        scaleType: 'CUSTOM',
        customLevels: sanitized,
      });
      setIsEditingCustomScale(false);
      pushToast({
        title: 'Đã lưu thang đo tùy chỉnh',
        description: `Đã lưu ${sanitized.length} bậc thang đo cho khóa học.`,
        tone: 'success',
      });
    } catch {
      pushToast({
        title: 'Lưu thang đo thất bại',
        description: 'Không thể lưu thang đo tùy chỉnh lúc này.',
        tone: 'error',
      });
    }
  };

  const handleOpenCreate = () => {
    setEditingClo(null);
    setIsFormModalOpen(true);
  };

  const handleOpenEdit = (item: MockCloItem) => {
    setEditingClo({
      id: item.id,
      code: item.code,
      description: item.description,
      bloomLevelCode: item.bloomLevelCode,
      weight: item.weight,
      assessmentMethod: item.assessmentMethod,
    });
    setIsFormModalOpen(true);
  };

  const handleSaveClo = async (formData: CloFormData) => {
    try {
      let targetId = formData.id;
      if (formData.id) {
        const updated = await updateCloMutation.mutateAsync({
          id: formData.id,
          payload: {
            code: formData.code,
            description: formData.description,
            bloomLevelCode: formData.bloomLevelCode,
            linkedPloIds: [],
          },
        });
        targetId = updated?.id ?? formData.id;
      } else {
        const created = await createCloMutation.mutateAsync({
          code: formData.code,
          description: formData.description,
          bloomLevelCode: formData.bloomLevelCode,
          linkedPloIds: [],
        });
        targetId = created?.id;
      }

      if (targetId) {
        const nextWeights = { ...(savedBloomConfig.cloWeights ?? {}) };
        nextWeights[targetId] = formData.weight;
        nextWeights[formData.code] = formData.weight;

        const nextMeta = { ...(savedBloomConfig.cloMeta ?? {}) };
        nextMeta[targetId] = {
          weight: formData.weight,
          assessmentMethod: formData.assessmentMethod,
        };

        await persistConfigWithBloomPatch({
          cloWeights: nextWeights,
          cloMeta: nextMeta,
        });
      }

      pushToast({
        title: formData.id ? 'Cập nhật thành công' : 'Tạo CLO thành công',
        description: formData.id
          ? `Đã cập nhật thông tin chuẩn đầu ra ${formData.code}.`
          : `Đã thêm mới chuẩn đầu ra ${formData.code}.`,
        tone: 'success',
      });
    } catch (err: any) {
      pushToast({
        title: 'Thao tác thất bại',
        description: err?.detail || err?.message || 'Không thể lưu chuẩn đầu ra lúc này.',
        tone: 'error',
      });
      throw err;
    }
  };

  const handleDeleteConfirm = async () => {
    if (!cloToDelete) return;
    try {
      await deleteCloMutation.mutateAsync(cloToDelete.id);

      const nextWeights = { ...(savedBloomConfig.cloWeights ?? {}) };
      delete nextWeights[cloToDelete.id];
      delete nextWeights[cloToDelete.code];
      const nextMeta = { ...(savedBloomConfig.cloMeta ?? {}) };
      delete nextMeta[cloToDelete.id];

      await persistConfigWithBloomPatch({
        cloWeights: nextWeights,
        cloMeta: nextMeta,
      }).catch(() => {});

      pushToast({
        title: 'Đã xóa CLO',
        description: `Đã xóa chuẩn đầu ra ${cloToDelete.code} khỏi khóa học.`,
        tone: 'default',
      });
      setCloToDelete(null);
    } catch (err: any) {
      pushToast({
        title: 'Không thể xóa CLO',
        description:
          err?.detail ||
          err?.message ||
          'Chuẩn đầu ra này đang được gán trong ma trận bài đánh giá.',
        tone: 'error',
      });
    }
  };

  const handleSaveCloLinks = async (
    updates: Array<{ block: ComponentDto; linked: boolean; weight: number }>
  ) => {
    if (!cloToLink) return;
    try {
      for (const { block, linked, weight } of updates) {
        const existingWeights = block.cloWeights ?? [];
        const hasExisting = existingWeights.some((w) => w.cloId === cloToLink.id);
        const existingVal = existingWeights.find((w) => w.cloId === cloToLink.id)?.weight;

        // Skip unchanged blocks
        if (!linked && !hasExisting) continue;
        if (linked && hasExisting && existingVal === weight) continue;

        const nextCloWeights = existingWeights
          .filter((w) => w.cloId !== cloToLink.id)
          .map((w) => ({ cloId: w.cloId, weight: w.weight }));

        if (linked && weight > 0) {
          nextCloWeights.push({ cloId: cloToLink.id, weight });
        }

        await upsertComponentWeightMutation.mutateAsync({
          blockId: block.blockId,
          payload: {
            courseWeight: block.courseWeight ?? 0,
            cloWeights: nextCloWeights,
          },
        });
      }

      pushToast({
        title: 'Đã cập nhật liên kết bài đánh giá',
        description: `Đã lưu liên kết bài tập/bài kiểm tra cho ${cloToLink.code}.`,
        tone: 'success',
      });
    } catch (err: any) {
      pushToast({
        title: 'Không thể lưu liên kết',
        description: err?.detail || err?.message || 'Vui lòng thử lại sau.',
        tone: 'error',
      });
      throw err;
    }
  };

  if (isClosLoading) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
        <Skeleton className="h-6 w-72" />
        <Skeleton className="h-10 w-full rounded-full" />
        <Skeleton className="h-48 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-2xl" />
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
        <span className="font-semibold text-foreground">Chuẩn đầu ra</span>
      </nav>

      {/* 2. COURSE MANAGEMENT PRIMARY HORIZONTAL TABS */}
      <CourseManageSubNav courseId={courseId} activeTab="outcomes" />

      {/* 3. INNER CHUẨN ĐẦU RA SUB-TABS (CLO, Ma trận, Quy tắc) */}
      <OutcomesSubNav
        courseId={courseId}
        activeTab="clos"
        matrixCount={assessableBlocks.length}
      />

      {/* 4. SECTION 1: THANG MỨC BLOOM ÁP DỤNG */}
      <section
        aria-labelledby="bloom-scale-heading"
        className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-5"
      >
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <span className="h-4 w-1.5 rounded-full bg-[#ff7a1a]" aria-hidden="true" />
            <h2 id="bloom-scale-heading" className="text-sm sm:text-base font-bold uppercase tracking-wider text-foreground">
              Thang mức Bloom áp dụng
            </h2>
          </div>

          {bloomScaleType === 'CUSTOM' && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsEditingCustomScale((v) => !v)}
                className="rounded-xl text-xs font-semibold gap-1.5"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{isEditingCustomScale ? 'Xem trước thang đo' : 'Tùy chỉnh thang đo'}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddCustomLevel}
                className="rounded-xl text-xs font-semibold gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Thêm bậc thang đo</span>
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSaveCustomScale}
                disabled={updateConfigMutation.isPending}
                className="bg-[#ff7a1a] hover:bg-[#e86f17] text-white rounded-xl text-xs font-semibold gap-1.5"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{updateConfigMutation.isPending ? 'Đang lưu...' : 'Lưu thang đo'}</span>
              </Button>
            </div>
          )}
        </div>

        {/* 3 Option Radio Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* Option 1: Bloom 6 mức chuẩn */}
          <button
            type="button"
            onClick={() => handleSelectBloomScale('BLOOM_6')}
            className={`flex items-start justify-between p-4 rounded-xl border text-left transition-all ${
              bloomScaleType === 'BLOOM_6'
                ? 'border-[#ff7a1a] bg-[#ff7a1a]/5 ring-1 ring-[#ff7a1a]/30'
                : 'border-border/80 bg-muted/20 hover:border-border hover:bg-muted/40'
            }`}
          >
            <div className="space-y-1 pr-2">
              <span className={`text-sm font-bold block ${bloomScaleType === 'BLOOM_6' ? 'text-[#ff7a1a]' : 'text-foreground'}`}>
                Bloom 6 mức chuẩn
              </span>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Nhớ, Hiểu, Vận dụng, Phân tích, Đánh giá, Sáng tạo.
              </p>
            </div>
            {bloomScaleType === 'BLOOM_6' ? (
              <CheckCircle2 className="h-5 w-5 text-[#ff7a1a] shrink-0 mt-0.5" />
            ) : (
              <Circle className="h-5 w-5 text-muted-foreground/40 shrink-0 mt-0.5" />
            )}
          </button>

          {/* Option 2: Thang số 1 - 5 */}
          <button
            type="button"
            onClick={() => handleSelectBloomScale('SCALE_1_5')}
            className={`flex items-start justify-between p-4 rounded-xl border text-left transition-all ${
              bloomScaleType === 'SCALE_1_5'
                ? 'border-[#ff7a1a] bg-[#ff7a1a]/5 ring-1 ring-[#ff7a1a]/30'
                : 'border-border/80 bg-muted/20 hover:border-border hover:bg-muted/40'
            }`}
          >
            <div className="space-y-1 pr-2">
              <span className={`text-sm font-bold block ${bloomScaleType === 'SCALE_1_5' ? 'text-[#ff7a1a]' : 'text-foreground'}`}>
                Thang số 1 - 5
              </span>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Beginner → Foundation → Competent → Advanced → Mastery.
              </p>
            </div>
            {bloomScaleType === 'SCALE_1_5' ? (
              <CheckCircle2 className="h-5 w-5 text-[#ff7a1a] shrink-0 mt-0.5" />
            ) : (
              <Circle className="h-5 w-5 text-muted-foreground/40 shrink-0 mt-0.5" />
            )}
          </button>

          {/* Option 3: Tự đặt thang đo */}
          <button
            type="button"
            onClick={() => handleSelectBloomScale('CUSTOM')}
            className={`flex items-start justify-between p-4 rounded-xl border text-left transition-all ${
              bloomScaleType === 'CUSTOM'
                ? 'border-[#ff7a1a] bg-[#ff7a1a]/5 ring-1 ring-[#ff7a1a]/30'
                : 'border-border/80 bg-muted/20 hover:border-border hover:bg-muted/40'
            }`}
          >
            <div className="space-y-1 pr-2">
              <span className={`text-sm font-bold block ${bloomScaleType === 'CUSTOM' ? 'text-[#ff7a1a]' : 'text-foreground'}`}>
                Tự đặt thang đo
              </span>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Tùy biến tiêu chí nhận thức riêng theo đề cương môn học viện.
              </p>
            </div>
            {bloomScaleType === 'CUSTOM' ? (
              <CheckCircle2 className="h-5 w-5 text-[#ff7a1a] shrink-0 mt-0.5" />
            ) : (
              <Circle className="h-5 w-5 text-muted-foreground/40 shrink-0 mt-0.5" />
            )}
          </button>
        </div>

        {/* Scale Illustration / Customizer Row */}
        {bloomScaleType === 'BLOOM_6' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1">
            {BLOOM_6_LEVELS.map((item) => (
              <div
                key={item.code}
                className="flex flex-col items-center justify-center p-3 rounded-xl border border-border/80 bg-card/60 hover:bg-muted/20 transition-colors"
              >
                <span className={`text-xs font-bold ${item.colorClass}`}>
                  {item.levelLabel} - {item.labelVi}
                </span>
                <span className="text-[11px] text-muted-foreground mt-0.5">
                  {item.labelEn}
                </span>
              </div>
            ))}
          </div>
        )}

        {bloomScaleType === 'SCALE_1_5' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-1">
            {SCALE_1_5_LEVELS.map((item) => (
              <div
                key={item.code}
                className="flex flex-col items-center justify-center text-center p-3 rounded-xl border border-border/80 bg-card/60 hover:bg-muted/20 transition-colors"
              >
                <span className={`text-xs font-bold ${item.colorClass}`}>
                  {item.levelLabel} - {item.labelVi}
                </span>
                <span className="text-[11px] font-medium text-foreground/80 mt-0.5">
                  {item.labelEn}
                </span>
                {item.description && (
                  <span className="text-[11px] text-muted-foreground mt-1 leading-snug">
                    {item.description}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {bloomScaleType === 'CUSTOM' && (
          <div className="space-y-3 pt-1">
            {isEditingCustomScale ? (
              <div className="space-y-2.5">
                {customLevels.map((lvl, idx) => (
                  <div
                    key={`${lvl.code}-${idx}`}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center p-3 rounded-xl border border-border/80 bg-muted/20"
                  >
                    <div className="sm:col-span-2">
                      <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                        Ký hiệu
                      </label>
                      <input
                        type="text"
                        value={lvl.levelLabel}
                        onChange={(e) => handleUpdateCustomLevel(idx, 'levelLabel', e.target.value)}
                        placeholder="M1"
                        className="w-full h-8 px-2.5 text-xs font-bold rounded-lg border border-input bg-background focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                        Tên mức (Tiếng Việt)
                      </label>
                      <input
                        type="text"
                        value={lvl.labelVi}
                        onChange={(e) => handleUpdateCustomLevel(idx, 'labelVi', e.target.value)}
                        placeholder="Nhận biết"
                        className="w-full h-8 px-2.5 text-xs font-medium rounded-lg border border-input bg-background focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                        Nhãn phụ / Tiếng Anh
                      </label>
                      <input
                        type="text"
                        value={lvl.labelEn}
                        onChange={(e) => handleUpdateCustomLevel(idx, 'labelEn', e.target.value)}
                        placeholder="Awareness"
                        className="w-full h-8 px-2.5 text-xs rounded-lg border border-input bg-background focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="text-[10px] font-bold uppercase text-muted-foreground block mb-1">
                        Mô tả ngắn
                      </label>
                      <input
                        type="text"
                        value={lvl.description || ''}
                        onChange={(e) => handleUpdateCustomLevel(idx, 'description', e.target.value)}
                        placeholder="Mô tả tiêu chí..."
                        className="w-full h-8 px-2.5 text-xs rounded-lg border border-input bg-background focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                      />
                    </div>
                    <div className="sm:col-span-1 flex items-end justify-end gap-1 pt-4 sm:pt-0">
                      <button
                        type="button"
                        onClick={() => handleCycleCustomLevelColor(idx)}
                        title="Đổi màu hiển thị"
                        aria-label={`Đổi màu bậc ${lvl.levelLabel}`}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-bold ${lvl.colorClass} border-border hover:bg-muted`}
                      >
                        Màu
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomLevel(idx)}
                        title="Xóa bậc thang đo"
                        aria-label={`Xóa bậc ${lvl.levelLabel}`}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {customLevels.map((item, idx) => (
                  <div
                    key={`${item.code}-${idx}`}
                    className="flex flex-col items-center justify-center text-center p-3 rounded-xl border border-border/80 bg-card/60 hover:bg-muted/20 transition-colors"
                  >
                    <span className={`text-xs font-bold ${item.colorClass}`}>
                      {item.levelLabel} - {item.labelVi}
                    </span>
                    <span className="text-[11px] text-muted-foreground mt-0.5">
                      {item.labelEn}
                    </span>
                    {item.description && (
                      <span className="text-[11px] text-muted-foreground/80 mt-1 line-clamp-2">
                        {item.description}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 5. SECTION 2: DANH SÁCH CLO CỦA KHÓA HỌC */}
      <section
        aria-labelledby="clo-list-heading"
        className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden"
      >
        {/* Header bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 sm:p-6 border-b border-border/70">
          <div className="flex items-center gap-2.5">
            <span className="h-4 w-1.5 rounded-full bg-[#ff7a1a]" aria-hidden="true" />
            <h2 id="clo-list-heading" className="text-sm sm:text-base font-bold uppercase tracking-wider text-foreground">
              Danh sách CLO của khóa học
            </h2>
          </div>

          <Button
            type="button"
            onClick={handleOpenCreate}
            aria-label="Thêm CLO"
            className="bg-[#ff7a1a] hover:bg-[#e86f17] text-white font-semibold flex items-center gap-2 px-4 py-2 rounded-xl shadow-xs shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Thêm CLO</span>
          </Button>
        </div>

        {/* CLO Data Table */}
        <div
          className="overflow-x-auto"
          tabIndex={0}
          role="region"
          aria-labelledby="clo-list-heading"
        >
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-border/70 text-xs font-bold text-muted-foreground uppercase tracking-wider bg-muted/20">
                <th scope="col" className="py-3 px-4 sm:px-6 w-20">Mã</th>
                <th scope="col" className="py-3 px-4 sm:px-6">Mô tả chuẩn đầu ra</th>
                <th scope="col" className="py-3 px-4 sm:px-6 w-36">Mức Bloom</th>
                <th scope="col" className="py-3 px-4 sm:px-6 w-36">Tỷ trọng</th>
                <th scope="col" className="py-3 px-4 sm:px-6 w-32 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {displayClos.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 px-6 text-center text-sm text-muted-foreground">
                    <p>Khóa học chưa có chuẩn đầu ra (CLO) nào.</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleOpenCreate}
                      className="mt-3 rounded-xl gap-1.5"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Tạo CLO đầu tiên</span>
                    </Button>
                  </td>
                </tr>
              ) : (
                displayClos.map((clo) => {
                  return (
                    <tr
                      key={clo.id}
                      className="hover:bg-muted/30 transition-colors group"
                    >
                      {/* Mã */}
                      <td className="py-4 px-4 sm:px-6 font-bold text-[#ff7a1a] whitespace-nowrap">
                        {clo.code}
                      </td>

                      {/* Mô tả */}
                      <td className="py-4 px-4 sm:px-6 space-y-1">
                        <p className="font-medium text-foreground leading-relaxed">
                          {clo.description}
                        </p>
                        {clo.assessmentMethod && (
                          <p className="text-xs text-muted-foreground">
                            Đánh giá qua: <span className="text-foreground/80">{clo.assessmentMethod}</span>
                          </p>
                        )}
                      </td>

                      {/* Mức Bloom */}
                      <td className="py-4 px-4 sm:px-6 whitespace-nowrap">
                        <BloomBadge levelCode={clo.bloomLevelCode} customLevels={activeScaleLevels} />
                      </td>

                      {/* Tỷ trọng */}
                      <td className="py-4 px-4 sm:px-6 whitespace-nowrap">
                        <div className="space-y-1">
                          <span className="text-xs font-bold text-foreground block">
                            {clo.weight}%
                          </span>
                          <div className="w-24 sm:w-28 h-1.5 rounded-full bg-muted overflow-hidden">
                            <div
                              className="bg-[#ff7a1a] h-full rounded-full transition-all duration-300"
                              style={{ width: `${Math.min(100, clo.weight)}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Thao tác */}
                      <td className="py-4 px-4 sm:px-6 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setCloToLink({
                                id: clo.id,
                                code: clo.code,
                                description: clo.description,
                              })
                            }
                            title="Thêm bài tập liên kết tới CLO"
                            aria-label={`Thêm bài tập liên kết tới ${clo.code}`}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-[#ff7a1a] hover:bg-[#ff7a1a]/10 transition-colors"
                          >
                            <Link2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(clo)}
                            title="Chỉnh sửa CLO"
                            aria-label={`Chỉnh sửa ${clo.code}`}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setCloToDelete({ id: clo.id, code: clo.code })}
                            title="Xóa CLO"
                            aria-label={`Xóa ${clo.code}`}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* CLO Create / Edit Modal Dialog */}
      <CloFormModal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        onSave={handleSaveClo}
        initialData={editingClo}
        defaultCode={`CLO${displayClos.length + 1}`}
        scaleLevels={activeScaleLevels}
      />

      {/* Link Assessment to CLO Modal */}
      <LinkAssessmentToCloModal
        isOpen={Boolean(cloToLink)}
        onClose={() => setCloToLink(null)}
        courseId={courseId}
        clo={cloToLink}
        assessableBlocks={assessableBlocks}
        onSaveLinks={handleSaveCloLinks}
      />

      {/* Delete Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={Boolean(cloToDelete)}
        onClose={() => setCloToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title={`Xóa chuẩn đầu ra ${cloToDelete?.code}`}
        description={`Bạn có chắc chắn muốn xóa ${cloToDelete?.code}? Nếu chuẩn này đã liên kết với ma trận bài đánh giá, thao tác này có thể ảnh hưởng đến bảng điểm.`}
        confirmLabel="Xác nhận xóa"
      />
    </div>
  );
}
