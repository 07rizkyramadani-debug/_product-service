import {
  Controller, Get, Post, Put, Patch, Delete,
  Param, Body, HttpCode, HttpStatus,
  UseInterceptors, ParseIntPipe
} from '@nestjs/common';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ReduceStockDto } from './dto/reduce-stock.dto';
import { ProductResponseDto, ProductDetailResponseDto } from './dto/product-response.dto';
import { TransformInterceptor } from '../common/interceptors/transform.interceptor';

@Controller('products')
@UseInterceptors(TransformInterceptor)
export class ProductsController {
  constructor(private readonly productsService: ProductsService) { }

  @Get()
  async findAll(): Promise<ProductResponseDto[]> {
    return this.productsService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number): Promise<ProductResponseDto> {
    return this.productsService.findOne(id);
  }

  // Produk beserta detail user pembuat (memanggil User Service)
  @Get(':id/detail')
  async findOneWithCreator(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<ProductDetailResponseDto> {
    return this.productsService.findOneWithCreator(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createProductDto: CreateProductDto): Promise<ProductResponseDto> {
    return this.productsService.create(createProductDto);
  }

  @Put(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateProductDto: UpdateProductDto,
  ): Promise<ProductResponseDto> {
    return this.productsService.update(id, updateProductDto);
  }

  // Dipanggil Order Service untuk mengurangi stok
  @Patch(':id/reduce-stock')
  async reduceStock(
    @Param('id', ParseIntPipe) id: number,
    @Body() reduceStockDto: ReduceStockDto,
  ): Promise<ProductResponseDto> {
    return this.productsService.reduceStock(id, reduceStockDto.quantity);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.productsService.remove(id);
  }
}
