import { Controller, Get, HttpException, HttpStatus } from '@nestjs/common';
import { UserClientService } from '../user-client/user-client.service';

/**
 * Health check Product Service.
 * Selain memeriksa dirinya sendiri, endpoint ini memeriksa koneksi ke User Service.
 * - 200 jika semua sehat
 * - 503 jika User Service tidak dapat dijangkau (status "degraded")
 */
@Controller('health')
export class HealthController {
  constructor(private readonly userClientService: UserClientService) { }

  @Get()
  async check() {
    const userService = await this.userClientService.ping();
    const body = {
      status: userService.up ? 'ok' : 'degraded',
      service: 'product-service',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      dependencies: {
        userService: {
          status: userService.up ? 'up' : 'down',
          latencyMs: userService.latencyMs,
          ...(userService.error ? { error: userService.error } : {}),
        },
      },
    };

    if (!userService.up) {
      throw new HttpException(body, HttpStatus.SERVICE_UNAVAILABLE);
    }
    return body;
  }
}

