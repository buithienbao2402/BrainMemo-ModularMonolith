import { useState, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertTriangle,
  Upload,
  ArrowRight,
  FileUp,
} from 'lucide-react';
import { useImportQuestionsMutation } from '../api/contentApi';

interface ImportQuestionsModalProps {
  courseId: string;
  isOpen: boolean;
  onClose: () => void;
}

interface ParsedCsvPreview {
  totalRows: number;
  validCount: number;
  errorCount: number;
}

const VALID_QUESTION_TYPES = new Set([
  'SINGLECHOICE',
  'MULTIPLECHOICE',
  'TRUEFALSE',
  'FILLBLANK',
  'MATCHING',
  'SHORTESSAY',
]);

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let inQuotes = false;
  let current = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += c;
    }
  }
  result.push(current);
  return result;
}

function previewCsvContent(text: string): ParsedCsvPreview {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .slice(1)
    .filter((l) => l.trim().length > 0);

  let validCount = 0;
  let errorCount = 0;

  for (const line of lines) {
    const parts = splitCsvLine(line);
    const type = (parts[0] ?? '').trim().toUpperCase();
    const stem = (parts[1] ?? '').trim();
    if (parts.length >= 2 && VALID_QUESTION_TYPES.has(type) && stem.length > 0) {
      validCount++;
    } else {
      errorCount++;
    }
  }

  return {
    totalRows: lines.length,
    validCount,
    errorCount,
  };
}

export function ImportQuestionsModal({
  courseId,
  isOpen,
  onClose,
}: ImportQuestionsModalProps) {
  const titleId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const importMutation = useImportQuestionsMutation(courseId);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ParsedCsvPreview | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [importedResult, setImportedResult] = useState<{
    importedCount: number;
    errors?: Array<{ rowNumber?: number; message?: string } | string>;
  } | null>(null);

  const handleDownloadSample = () => {
    const sampleCsv = [
      'Type,Stem,AllowMultiple,Explanation,ReferenceAnswer,DifficultyCode,DefaultPoints,Tags,Options',
      'SingleChoice,"Thủ đô của Việt Nam là gì?",false,"Hà Nội là thủ đô của Việt Nam",,1,1,"Địa lý;Việt Nam","Hà Nội|true;TP Hồ Chí Minh|false;Đà Nẵng|false;Huế|false"',
      'TrueFalse,"Mặt Trời quay quanh Trái Đất?",false,"Trái Đất quay quanh Mặt Trời",,1,1,"Khoa học","Đúng|false;Sai|true"',
      'FillBlank,"Nước sôi ở nhiệt độ [1] độ C và đóng băng ở [2] độ C.",false,"Nước sôi ở 100 và đóng băng ở 0 độ C",,1,1,"Vật lý","100|true||1;0|true||2"',
      'Matching,"Ghép cặp quốc gia và thủ đô",false,"Thủ đô các quốc gia",,2,1,"Địa lý","Việt Nam|true|Hà Nội;Pháp|true|Paris;Nhật Bản|true|Tokyo"',
      'ShortEssay,"Hãy trình bày ngắn gọn định luật vạn vật hấp dẫn của Newton.",false,"Định luật do Isaac Newton công bố năm 1687","Mọi vật đều hút nhau với lực tỉ lệ thuận với tích khối lượng và tỉ lệ nghịch với bình phương khoảng cách.",3,2,"Vật lý",',
    ].join('\n');

    const blob = new Blob(['\uFEFF' + sampleCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'mau_nhap_cau_hoi_brainmemo.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMessage(null);
    setImportedResult(null);

    if (file.name.toLowerCase().endsWith('.xlsx')) {
      setSelectedFile(null);
      setPreview(null);
      setErrorMessage(
        'Hệ thống hiện chỉ hỗ trợ nhập trực tiếp định dạng .csv (UTF-8). Trong Excel, bạn vui lòng chọn "Save As -> CSV UTF-8 (.csv)" hoặc tải tệp mẫu .csv bên dưới.'
      );
      return;
    }

    setSelectedFile(file);
    try {
      const text = await file.text();
      setPreview(previewCsvContent(text));
    } catch {
      setPreview(null);
    }
  };

  const handleConfirmImport = async () => {
    if (!selectedFile) {
      setErrorMessage('Vui lòng chọn tệp .csv trước khi nhập câu hỏi.');
      return;
    }

    setErrorMessage(null);
    try {
      const res = await importMutation.mutateAsync(selectedFile);
      const count = (res as any)?.importedCount ?? (res as any)?.imported ?? 0;
      const errors = (res as any)?.errors ?? [];
      setImportedResult({ importedCount: count, errors });
      if (count > 0 && errors.length === 0) {
        setTimeout(() => {
          onClose();
        }, 1200);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Không thể nhập câu hỏi từ tệp. Vui lòng kiểm tra định dạng tệp.');
    }
  };

  if (!isOpen) return null;

  const currentStep = importedResult ? 3 : selectedFile ? 2 : 1;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="relative w-full max-w-xl rounded-2xl border border-border bg-card shadow-2xl p-6 sm:p-7 flex flex-col space-y-5 animate-in fade-in-50 zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between pb-1">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-amber-500 shrink-0" />
            <h3 id={titleId} className="font-serif text-lg sm:text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
              Nhập câu hỏi từ Excel/CSV
              <span className="sr-only">Nhập câu hỏi từ bảng tính (SCR-CNT-08)</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Stepper Progress Bar */}
        <div className="flex items-center justify-between px-2 pt-1 text-xs">
          <div className="flex items-center gap-2">
            <div
              className={`flex h-7 w-7 items-center justify-center rounded-full font-bold text-xs shadow-xs ${
                currentStep > 1
                  ? 'bg-emerald-500 text-white'
                  : 'bg-brand-orange text-white'
              }`}
            >
              {currentStep > 1 ? <CheckCircle2 className="h-4 w-4" /> : '1'}
            </div>
            <div>
              <span className="block text-[11px] text-muted-foreground">Bước 1</span>
              <span className="font-bold text-foreground">Chọn tệp</span>
            </div>
          </div>

          <div className={`flex-1 mx-3 h-0.5 rounded-full ${currentStep >= 2 ? 'bg-brand-orange' : 'bg-border'}`} />

          <div className="flex items-center gap-2">
            <div
              className={`flex h-7 w-7 items-center justify-center rounded-full font-bold text-xs ${
                currentStep > 2
                  ? 'bg-emerald-500 text-white'
                  : currentStep === 2
                  ? 'bg-brand-orange text-white'
                  : 'bg-muted text-muted-foreground border border-border'
              }`}
            >
              {currentStep > 2 ? <CheckCircle2 className="h-4 w-4" /> : '2'}
            </div>
            <div>
              <span className="block text-[11px] text-muted-foreground">Bước 2</span>
              <span className="font-bold text-foreground">Kiểm tra dữ liệu</span>
            </div>
          </div>

          <div className={`flex-1 mx-3 h-0.5 rounded-full ${currentStep === 3 ? 'bg-brand-orange' : 'bg-border'}`} />

          <div className="flex items-center gap-2">
            <div
              className={`flex h-7 w-7 items-center justify-center rounded-full font-semibold text-xs ${
                currentStep === 3
                  ? 'bg-emerald-500 text-white'
                  : 'bg-muted text-muted-foreground border border-border'
              }`}
            >
              {currentStep === 3 ? <CheckCircle2 className="h-4 w-4" /> : '3'}
            </div>
            <div>
              <span className="block text-[11px] text-muted-foreground">Bước 3</span>
              <span className="font-medium text-muted-foreground">Hoàn tất</span>
            </div>
          </div>
        </div>

        {/* File Picker Dropzone + Sample Download */}
        <div className="space-y-3">
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-border bg-muted/30 p-5 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-orange/10 text-brand-orange">
              <FileUp className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                {selectedFile
                  ? `${selectedFile.name} (${Math.max(1, Math.round(selectedFile.size / 1024))} KB)`
                  : 'Chưa chọn tệp dữ liệu câu hỏi'}
              </p>
              <p className="text-xs text-muted-foreground">
                Chấp nhận định dạng .csv hoặc .xlsx (khuyến nghị xuất CSV UTF-8 từ Excel theo tệp mẫu)
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
              >
                <Upload className="h-3.5 w-3.5 text-brand-orange" />
                <span>{selectedFile ? 'Chọn tệp khác' : 'Chọn tệp từ máy (.csv)'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadSample}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground hover:underline transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Tải tệp mẫu chuẩn (.csv)</span>
                <span className="sr-only">Tải tệp mẫu</span>
              </button>
            </div>
          </div>
        </div>

        {/* Preview Counts when CSV file is selected */}
        {preview && (
          <div className="flex items-center gap-3 text-xs flex-wrap">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{preview.validCount} hợp lệ</span>
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 font-semibold text-rose-600 dark:text-rose-400">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>{preview.errorCount} lỗi cần sửa</span>
            </span>

            <span className="text-muted-foreground font-medium pl-1">
              Tổng {preview.totalRows} dòng
            </span>
          </div>
        )}

        {/* Error Alert */}
        {errorMessage && (
          <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-600 dark:text-rose-400 text-xs font-medium flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Hidden File Input */}
        <input
          ref={fileInputRef}
          id="question-file-input"
          type="file"
          accept=".csv, .xlsx"
          className="hidden"
          onChange={handleFileChange}
        />

        {/* Import Result */}
        {importedResult && (
          <div className="space-y-2">
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Đã nhập thành công {importedResult.importedCount} câu hỏi vào ngân hàng!</span>
            </div>
            {importedResult.errors && importedResult.errors.length > 0 && (
              <div className="max-h-28 overflow-y-auto rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300 space-y-1">
                {importedResult.errors.map((errItem, idx) => (
                  <p key={idx}>
                    {typeof errItem === 'string'
                      ? errItem
                      : `Dòng ${errItem.rowNumber ?? '?'}: ${errItem.message ?? 'Lỗi dữ liệu'}`}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={onClose}
            className="text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors px-2 py-1.5"
          >
            Hủy bỏ
          </button>

          <button
            type="button"
            onClick={handleConfirmImport}
            disabled={importMutation.isPending || !selectedFile}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-brand-orange px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#ea6d10] active:bg-[#d8620c] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>{importMutation.isPending ? 'Đang nhập...' : 'Nhập câu hỏi'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
