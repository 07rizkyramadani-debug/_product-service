import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';

/** Data pengguna yang dipakai Product Service. */
export interface UserData {
  id: number;
  name: string;
  email: string;
  role: string;
}

/** Bentuk response User Service (dibungkus TransformInterceptor). */
interface UserServiceResponse {
  statusCode: number;
  message: string;
  data: UserData;
}

/** Hasil pencarian user beserta sumber datanya. */
export interface UserLookupResult {
  user: UserData;
  /** 'user-service' = data segar dari User Service, 'cache' = data fallback */
  source: 'user-service' | 'cache';
}

export interface PingResult {
  up: boolean;
  latencyMs: number;
  error?: string;
}

/** Kode error jaringan yang dikelompokkan berdasarkan penyebabnya. */
const REFUSED_CODES = ['ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EAI_AGAIN'];
const TIMEOUT_CODES = ['ETIMEDOUT', 'ECONNABORTED'];

/** Jenis kegagalan komunikasi setelah semua percobaan habis. */
type FailureKind = 'refused' | 'timeout' | 'upstream-error' | 'other';

@Injectable()
export class UserClientService {
  private readonly logger = new Logger(UserClientService.name);

  /** Jumlah percobaan maksimal untuk setiap pemanggilan (retry sederhana). */
  private readonly maxAttempts = 3;
  private readonly retryDelayMs = Number(
    process.env.USER_SERVICE_RETRY_DELAY_MS ?? 300,
  );

  /** Fallback: cache user yang pernah berhasil diambil dari User Service. */
  private readonly fallbackEnabled =
    (process.env.USER_FALLBACK_ENABLED ?? 'true') !== 'false';
  private readonly cacheTtlMs = Number(process.env.USER_CACHE_TTL_MS ?? 5 * 60 * 1000);
  private readonly cache = new Map<number, { user: UserData; cachedAt: number }>();

  constructor(private readonly httpService: HttpService) {}

  /**
   * Mengambil detail user dari User Service.
   * - Mengembalikan null jika user tidak ditemukan (404).
   * - Mencoba ulang sampai 3 kali untuk kegagalan sementara.
   * - Jika masih gagal dan ada data cache, memakai cache (fallback).
   * - Jika tidak ada cache: 503 (tidak terhubung), 504 (timeout), 502 (error upstream).
   */
  async findUserById(userId: number): Promise<UserLookupResult | null> {
    try {
      const user = await this.requestWithRetry(userId);
      this.cache.set(userId, { user, cachedAt: Date.now() });
      return { user, source: 'user-service' };
    } catch (error) {
      const axiosError = error as AxiosError;

      if (axiosError.response?.status === 404) {
        this.logger.warn(`User dengan ID ${userId} tidak ditemukan`);
        this.cache.delete(userId);
        return null;
      }

      const kind = this.classify(axiosError);

      const cached = this.getFromCache(userId);
      if (cached) {
        this.logger.warn(
          `User Service gagal (${kind}), memakai data cache untuk user ID ${userId}`,
        );
        return { user: cached, source: 'cache' };
      }

      throw this.toHttpException(kind, axiosError);
    }
  }

  async validateUserExists(userId: number): Promise<boolean> {
    const result = await this.findUserById(userId);
    return result !== null;
  }

  /** Memeriksa apakah User Service dapat dijangkau (dipakai health check). */
  async ping(): Promise<PingResult> {
    const start = Date.now();
    try {
      await firstValueFrom(this.httpService.get('/health', { timeout: 2000 }));
      return { up: true, latencyMs: Date.now() - start };
    } catch (error) {
      const axiosError = error as AxiosError;
      return {
        up: false,
        latencyMs: Date.now() - start,
        error: axiosError.code ?? axiosError.message,
      };
    }
  }

  // ---------------------------------------------------------------------------
  // Bagian internal
  // ---------------------------------------------------------------------------

  /** GET /users/:id dengan percobaan ulang untuk kegagalan sementara. */
  private async requestWithRetry(userId: number): Promise<UserData> {
    let lastError: unknown;

    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      const start = Date.now();
      try {
        this.logger.log(
          `GET /users/${userId} (percobaan ${attempt}/${this.maxAttempts})`,
        );
        const response = await firstValueFrom(
          this.httpService.get<UserServiceResponse>(`/users/${userId}`),
        );
        this.logger.log(
          `GET /users/${userId} -> ${response.status} (${Date.now() - start} ms)`,
        );
        // User Service membungkus hasil di properti "data"
        return response.data.data;
      } catch (error) {
        lastError = error;
        const axiosError = error as AxiosError;
        const reason =
          axiosError.response?.status ?? axiosError.code ?? axiosError.message;
        this.logger.warn(
          `GET /users/${userId} gagal: ${reason} (${Date.now() - start} ms)`,
        );

        if (!this.isTransient(axiosError) || attempt === this.maxAttempts) {
          throw error;
        }
        await this.sleep(this.retryDelayMs);
      }
    }
    throw lastError;
  }

  /** Kegagalan sementara yang layak dicoba ulang. 404 dan error 4xx lain tidak. */
  private isTransient(error: AxiosError): boolean {
    const status = error.response?.status;
    if (status !== undefined) {
      return status >= 500;
    }
    return [...REFUSED_CODES, ...TIMEOUT_CODES].includes(error.code ?? '');
  }

  private classify(error: AxiosError): FailureKind {
    if (error.response) {
      return error.response.status >= 500 ? 'upstream-error' : 'other';
    }
    if (TIMEOUT_CODES.includes(error.code ?? '')) {
      return 'timeout';
    }
    if (REFUSED_CODES.includes(error.code ?? '')) {
      return 'refused';
    }
    return 'other';
  }

  private toHttpException(kind: FailureKind, error: AxiosError): HttpException {
    switch (kind) {
      case 'refused':
        this.logger.error('User Service tidak dapat dihubungi');
        return new HttpException(
          'User Service sedang tidak tersedia',
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      case 'timeout':
        this.logger.error('Request ke User Service timeout');
        return new HttpException('User Service timeout', HttpStatus.GATEWAY_TIMEOUT);
      default:
        this.logger.error(`Error saat memanggil User Service: ${error.message}`);
        return new HttpException(
          'Gagal berkomunikasi dengan User Service',
          HttpStatus.BAD_GATEWAY,
        );
    }
  }

  private getFromCache(userId: number): UserData | null {
    if (!this.fallbackEnabled) {
      return null;
    }
    const entry = this.cache.get(userId);
    if (!entry || Date.now() - entry.cachedAt > this.cacheTtlMs) {
      return null;
    }
    return entry.user;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
