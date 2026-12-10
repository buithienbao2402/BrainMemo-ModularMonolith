import { useState } from 'react';
import {
  AlertCircle,
  Megaphone,
  Radio,
  Send,
} from 'lucide-react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  useToast,
} from '@/shared/ui';
import { useCreateAnnouncement } from '../api/adminApi';

export function AdminAnnouncementsPage() {
  const { pushToast } = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [previewTab, setPreviewTab] = useState<'EDIT' | 'PREVIEW'>('EDIT');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { mutateAsync: createAnnouncement, isPending } = useCreateAnnouncement();

  const handleOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!title.trim()) {
      setErrorMessage('Vui lòng nhập tiêu đề thông báo.');
      return;
    }
    if (!body.trim()) {
      setErrorMessage('Vui lòng nhập nội dung thông báo phát thanh.');
      return;
    }

    setConfirmOpen(true);
  };

  const handleBroadcast = async () => {
    setErrorMessage(null);
    try {
      await createAnnouncement({
        title: title.trim(),
        body: body.trim(),
      });

      setConfirmOpen(false);
      setTitle('');
      setBody('');
      setPreviewTab('EDIT');

      pushToast({
        title: 'Đã phát sóng thông báo toàn hệ thống',
        description: 'Thông báo đã được tiếp nhận và gửi tới toàn bộ tài khoản người dùng.',
        tone: 'success',
      });
    } catch (err: any) {
      setConfirmOpen(false);
      setErrorMessage(err?.detail || err?.message || 'Không thể phát sóng thông báo. Vui lòng thử lại.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto p-6 sm:p-8 text-zinc-100" data-testid="admin-announcements-page">
      {/* Header */}
      <div className="flex items-start gap-3">
        <span className="mt-1 w-1.5 h-7 rounded-full bg-[#f97316] shrink-0" />
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white uppercase flex items-center gap-2.5">
            <Megaphone className="h-5 w-5 text-[#f97316]" />
            Thông báo toàn hệ thống
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Gửi thông điệp khẩn, thông báo bảo trì hoặc cập nhật chính sách đến toàn bộ người dùng trên BrainMemo LMS.
          </p>
        </div>
      </div>

      {/* Info Card */}
      <div className="flex items-start gap-3 rounded-xl border border-[#f97316]/30 bg-[#f97316]/10 p-4 text-xs text-zinc-300">
        <Radio className="h-5 w-5 text-[#f97316] shrink-0 mt-0.5 animate-pulse" />
        <div className="space-y-1">
          <p className="font-bold text-white">Cơ chế phát sóng toàn hệ thống (System Broadcast)</p>
          <p className="text-zinc-300/90 leading-relaxed">
            Thông báo sau khi phát sẽ được lưu trực tiếp vào hộp thư chuông thông báo cá nhân của mọi học viên và giảng viên đang hoạt động.
          </p>
        </div>
      </div>

      {errorMessage ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-red-400" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {/* Form Card */}
      <div className="rounded-xl border border-[#202029] bg-[#141419] p-6 shadow-sm space-y-6">
        <form onSubmit={handleOpenConfirm} className="space-y-5">
          {/* Title */}
          <div className="space-y-2">
            <label htmlFor="announcement-title" className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Tiêu đề thông báo <span className="text-red-400">*</span>
            </label>
            <Input
              id="announcement-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Bảo trì nâng cấp hệ thống máy chủ ngày 20/11..."
              className="text-sm font-semibold bg-[#181820] border-[#262632] text-white placeholder:text-zinc-500 focus-visible:ring-[#f97316]"
            />
          </div>

          {/* Edit / Preview Tabs */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="announcement-body" className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Nội dung thông báo <span className="text-red-400">*</span>
              </label>

              <div className="flex items-center gap-1 rounded-lg border border-[#262632] bg-[#181820] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewTab('EDIT')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    previewTab === 'EDIT'
                      ? 'bg-[#24242e] text-white shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Soạn thảo
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('PREVIEW')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    previewTab === 'PREVIEW'
                      ? 'bg-[#24242e] text-white shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Xem trước (Preview)
                </button>
              </div>
            </div>

            {previewTab === 'EDIT' ? (
              <textarea
                id="announcement-body"
                rows={8}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Nhập chi tiết nội dung thông báo. Bạn có thể sử dụng định dạng văn bản rõ ràng, gạch đầu dòng..."
                className="w-full rounded-xl border border-[#262632] bg-[#181820] p-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#f97316]"
              />
            ) : (
              <div className="min-h-[200px] rounded-xl border border-[#262632] bg-[#181820] p-5 space-y-3">
                <div className="flex items-center gap-2 text-[#f97316] font-bold text-base">
                  <Megaphone className="h-5 w-5" />
                  <h3 className="text-white">{title.trim() || 'Chưa có tiêu đề'}</h3>
                </div>
                <div className="text-sm text-zinc-200 whitespace-pre-wrap leading-relaxed">
                  {body.trim() || <span className="text-zinc-500 italic">Chưa có nội dung soạn thảo.</span>}
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              className="gap-2 font-semibold bg-[#f97316] hover:bg-[#ea580c] text-white"
            >
              <Send className="h-4 w-4" />
              Phát thông báo ngay
            </Button>
          </div>
        </form>
      </div>

      {/* Confirmation Modal */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md border border-[#f97316]/35 bg-[#181820] text-zinc-100">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#f97316]">
              <Megaphone className="h-5 w-5" />
              Xác nhận phát thông báo toàn hệ thống
            </DialogTitle>
            <DialogDescription className="text-zinc-400">
              Hành động này sẽ gửi broadcast thông điệp tới toàn bộ tài khoản người dùng và không thể hoàn tác.
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-xl border border-[#262632] bg-[#121217] p-3 space-y-1.5 text-xs">
            <p className="font-bold text-white truncate">Tiêu đề: {title}</p>
            <p className="text-zinc-400 line-clamp-3 italic">"{body}"</p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={isPending}
              className="border-zinc-700 bg-[#22222b] text-zinc-200 hover:bg-zinc-800 hover:text-white"
            >
              Hủy
            </Button>
            <Button
              type="button"
              onClick={handleBroadcast}
              disabled={isPending}
              className="bg-[#f97316] hover:bg-[#ea580c] text-white font-semibold"
            >
              {isPending ? 'Đang phát sóng...' : 'Xác nhận phát sóng'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
