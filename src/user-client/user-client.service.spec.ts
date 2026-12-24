import { HttpException } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { UserClientService } from './user-client.service';

/** Membuat error mirip AxiosError untuk keperluan pengujian. */
const axiosError = (code?: string, status?: number) =>
  Object.assign(new Error(code ?? `status ${status}`), {
    code,
    response: status ? { status } : undefined,
  });

const userResponse = {
  status: 200,
  data: {
    statusCode: 200,
    message: 'Success',
    data: { id: 1, name: 'Administrator', email: 'admin@example.com', role: 'admin' },
  },
};

describe('UserClientService', () => {
  let get: ReturnType<typeof vi.fn>;
  let service: UserClientService;

  beforeEach(() => {
    process.env.USER_SERVICE_RETRY_DELAY_MS = '1';
    get = vi.fn();
    service = new UserClientService({ get } as never);
  });

  it('mengembalikan user dari User Service', async () => {
    get.mockReturnValue(of(userResponse));
    const result = await service.findUserById(1);
    expect(result?.user.name).toBe('Administrator');
    expect(result?.source).toBe('user-service');
  });

  it('mengembalikan null saat user tidak ditemukan (404) dan tidak mencoba ulang', async () => {
    get.mockReturnValue(throwError(() => axiosError(undefined, 404)));
    expect(await service.findUserById(99)).toBeNull();
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('mencoba 3 kali lalu melempar 503 saat koneksi ditolak', async () => {
    get.mockReturnValue(throwError(() => axiosError('ECONNREFUSED')));
    await expect(service.findUserById(2)).rejects.toMatchObject({ status: 503 });
    expect(get).toHaveBeenCalledTimes(3);
  });

  it('melempar 504 saat timeout', async () => {
    get.mockReturnValue(throwError(() => axiosError('ECONNABORTED')));
    await expect(service.findUserById(2)).rejects.toMatchObject({ status: 504 });
  });

  it('melempar 502 saat User Service membalas 500', async () => {
    get.mockReturnValue(throwError(() => axiosError(undefined, 500)));
    const error = await service.findUserById(2).catch((e: HttpException) => e);
    expect((error as HttpException).getStatus()).toBe(502);
    expect(get).toHaveBeenCalledTimes(3);
  });

  it('berhasil pada percobaan kedua setelah satu kegagalan', async () => {
    get
      .mockReturnValueOnce(throwError(() => axiosError('ECONNRESET')))
      .mockReturnValueOnce(of(userResponse));
    const result = await service.findUserById(1);
    expect(result?.source).toBe('user-service');
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('memakai cache (fallback) saat User Service gagal', async () => {
    get.mockReturnValueOnce(of(userResponse));
    await service.findUserById(1);

    get.mockReturnValue(throwError(() => axiosError('ECONNREFUSED')));
    const result = await service.findUserById(1);
    expect(result?.source).toBe('cache');
    expect(result?.user.id).toBe(1);
  });

  it('tidak memakai cache untuk user yang belum pernah diambil', async () => {
    get.mockReturnValue(throwError(() => axiosError('ECONNREFUSED')));
    await expect(service.findUserById(7)).rejects.toMatchObject({ status: 503 });
  });
});
