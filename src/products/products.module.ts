import { Module } from '@nestjs/common';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { UserClientModule } from '../user-client/user-client.module';
@Module({
  imports: [UserClientModule],
  controllers: [ProductsController],
  providers: [ProductsService],
})
export class ProductsModule { }