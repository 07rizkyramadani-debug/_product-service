import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ProductsModule } from './products/products.module';
import { UserClientModule } from './user-client/user-client.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [ProductsModule, UserClientModule],
  controllers: [AppController, HealthController],
  providers: [AppService],
})
export class AppModule {}
