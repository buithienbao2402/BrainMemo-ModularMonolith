import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/shared/hooks';
import { cn } from '@/shared/lib/utils';
import { Button, useToast } from '@/shared/ui';
import { useGoogleLoginMutation } from '../api';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdApi {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      logo_alignment?: 'left' | 'center';
      width?: number;
      locale?: string;
    }
  ) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleIdApi;
      };
    };
  }
}

let gisScriptPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window is not available'));
  }

  if (window.google?.accounts?.id) {
    return Promise.resolve();
  }

  if (gisScriptPromise) {
    return gisScriptPromise;
  }

  gisScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google GIS')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisScriptPromise = null;
      reject(new Error('Failed to load Google Identity Services script'));
    };
    document.head.appendChild(script);
  });

  return gisScriptPromise;
}

export interface GoogleAuthButtonProps {
  className?: string;
  disabled?: boolean;
  onSuccess?: () => void;
}

export function GoogleAuthButton({
  className,
  disabled = false,
  onSuccess,
}: GoogleAuthButtonProps) {
  const { t } = useTranslation();
  const { pushToast } = useToast();
  const { setAuthenticatedSession } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const googleLoginMutation = useGoogleLoginMutation();

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
  const isMockMode = import.meta.env.VITE_USE_MOCK === 'true';
  const gisContainerRef = useRef<HTMLDivElement | null>(null);
  const [gisReady, setGisReady] = useState(false);

  const completeGoogleLogin = useCallback(
    async (idToken: string) => {
      try {
        const tokens = await googleLoginMutation.mutateAsync({ idToken });
        await setAuthenticatedSession(tokens);

        if (isMockMode && typeof document !== 'undefined') {
          document.cookie = 'bm_mock_persona=user; path=/';
        }

        pushToast({
          id: 'google-auth-success',
          title: 'Google OAuth',
          description: t('auth.loginSuccess', { defaultValue: 'Đăng nhập Google thành công!' }),
          tone: 'success',
        });

        if (onSuccess) {
          onSuccess();
        } else {
          const nextUrl = searchParams.get('next') || '/';
          navigate(nextUrl, { replace: true });
        }
      } catch {
        pushToast({
          id: 'google-auth-error',
          title: 'Google OAuth',
          description: 'Không thể đăng nhập bằng tài khoản Google. Vui lòng thử lại.',
          tone: 'error',
        });
      }
    },
    [googleLoginMutation, isMockMode, navigate, onSuccess, pushToast, searchParams, setAuthenticatedSession, t]
  );

  useEffect(() => {
    if (!googleClientId || isMockMode) {
      return;
    }

    let cancelled = false;

    loadGoogleIdentityScript()
      .then(() => {
        if (cancelled) return;
        const googleId = window.google?.accounts?.id;
        const container = gisContainerRef.current;
        if (!googleId || !container) return;

        googleId.initialize({
          client_id: googleClientId,
          callback: (response) => {
            if (response.credential) {
              void completeGoogleLogin(response.credential);
            } else {
              pushToast({
                id: 'google-auth-error',
                title: 'Google OAuth',
                description: 'Không nhận được mã xác thực từ Google. Vui lòng thử lại.',
                tone: 'error',
              });
            }
          },
        });

        container.innerHTML = '';
        const width = Math.min(Math.max(container.offsetWidth || 360, 240), 400);
        googleId.renderButton(container, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          logo_alignment: 'left',
          width,
          locale: 'vi',
        });
        setGisReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setGisReady(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [completeGoogleLogin, googleClientId, isMockMode, pushToast]);

  const handleFallbackClick = async () => {
    if (googleClientId && !isMockMode) {
      pushToast({
        id: 'google-auth-error',
        title: 'Google OAuth',
        description: 'Không thể tải dịch vụ đăng nhập Google. Vui lòng kiểm tra kết nối mạng hoặc thử lại.',
        tone: 'error',
      });
      return;
    }

    await completeGoogleLogin('mock-google-id-token');
  };

  if (googleClientId && !isMockMode) {
    return (
      <div className={cn('w-full', className)}>
        <div
          ref={gisContainerRef}
          className={cn(
            'flex w-full justify-center overflow-hidden rounded-xl',
            (!gisReady || disabled || googleLoginMutation.isPending) && 'pointer-events-none opacity-60'
          )}
        />
        {!gisReady && (
          <Button
            type="button"
            variant="outline"
            size="md"
            disabled={disabled || googleLoginMutation.isPending}
            onClick={handleFallbackClick}
            className="mt-1 w-full gap-2.5 rounded-xl border border-input font-medium shadow-sm transition hover:bg-secondary/60"
          >
            <span>{t('auth.loginWithGoogle')}</span>
          </Button>
        )}
      </div>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="md"
      disabled={disabled || googleLoginMutation.isPending}
      onClick={handleFallbackClick}
      className={cn(
        'w-full gap-2.5 rounded-xl border border-input font-medium shadow-sm transition hover:bg-secondary/60',
        className
      )}
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          fill="#4285F4"
        />
        <path
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          fill="#34A853"
        />
        <path
          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
          fill="#FBBC05"
        />
        <path
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
          fill="#EA4335"
        />
      </svg>
      <span>{googleLoginMutation.isPending ? t('auth.submitting') : t('auth.loginWithGoogle')}</span>
    </Button>
  );
}
