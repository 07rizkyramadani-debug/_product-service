import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { UserClientService } from './user-client.service';

/**
 * Module klien untuk User Service.
 * Alamat dan timeout dapat diubah lewat variabel lingkungan:
 *   USER_SERVICE_URL         (bawaan: http://localhost:3001)
 *   USER_SERVICE_TIMEOUT_MS  (bawaan: 5000)
 */
@Module({
  imports: [
    HttpModule.register({
      timeout: Number(process.env.USER_SERVICE_TIMEOUT_MS ?? 5000),
      maxRedirects: 5,
      baseURL: process.env.USER_SERVICE_URL ?? 'http://localhost:3001',
    }),
  ],
  providers: [UserClientService],
  exports: [UserClientService],
})
export class UserClientModule {}


