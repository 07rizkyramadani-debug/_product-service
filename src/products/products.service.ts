import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import {
  ProductResponseDto,
  ProductDetailResponseDto,
} from './dto/product-response.dto';
import { UserClientService } from '../user-client/user-client.service';
import { plainToInstance } from 'class-transformer';

export interface Product {
  id: number;
  name: string;
  slug: string;
  price: number;
  stock: number;
  description?: string;
  createdBy: number;
  createdAt: Date;
}

@Injectable()
export class ProductsService {
  private products: Product[] = [
    {
      id: 1,
      name: 'Laptop',
      slug: 'laptop',
      price: 15000000,
      stock: 10,
      description: 'Laptop gaming',
      createdBy: 1,
      createdAt: new Date(),
    },
  ];
  private nextId = 2;

  constructor(private readonly userClientService: UserClientService) { }

  private toResponse(product: Product): ProductResponseDto {
    return plainToInstance(ProductResponseDto, product, {
      excludeExtraneousValues: true,
    });
  }

  private findOrFail(id: number): Product {
    const product = this.products.find(p => p.id === id);
    if (!product) {
      throw new NotFoundException(`Produk dengan ID ${id} tidak ditemukan`);
    }
    return product;
  }

  async findAll(): Promise<ProductResponseDto[]> {
    return this.products.map(p => this.toResponse(p));
  }

  async findOne(id: number): Promise<ProductResponseDto> {
    return this.toResponse(this.findOrFail(id));
  }

  /**
   * Menampilkan produk beserta detail user pembuatnya.
   * Detail diambil dari User Service lewat HTTP.
   * Error: 404 (user tidak ada), 503 (service down), 504 (timeout).
   */
  async findOneWithCreator(id: number): Promise<ProductDetailResponseDto> {
    const product = this.findOrFail(id);

    const lookup = await this.userClientService.findUserById(product.createdBy);
    if (!lookup) {
      throw new NotFoundException(
        `User pembuat produk (ID ${product.createdBy}) tidak ditemukan`,
      );
    }

    return {
      ...this.toResponse(product),
      creator: {
        id: lookup.user.id,
        name: lookup.user.name,
        email: lookup.user.email,
        role: lookup.user.role,
      },
      creatorSource: lookup.source,
    };
  }

  async create(createProductDto: CreateProductDto): Promise<ProductResponseDto> {
    // Validasi user via User Service
    const userExists = await this.userClientService.validateUserExists(
      createProductDto.createdBy,
    );
    if (!userExists) {
      throw new BadRequestException(
        `User dengan ID ${createProductDto.createdBy} tidak ditemukan`,
      );
    }
    const product: Product = {
      id: this.nextId++,
      ...createProductDto,
      createdAt: new Date(),
    };
    this.products.push(product);
    return this.toResponse(product);
  }

  async update(
    id: number,
    updateProductDto: UpdateProductDto,
  ): Promise<ProductResponseDto> {
    const index = this.products.findIndex(p => p.id === id);
    if (index === -1) {
      throw new NotFoundException(`Produk dengan ID ${id} tidak ditemukan`);
    }
    this.products[index] = { ...this.products[index], ...updateProductDto };
    return this.toResponse(this.products[index]);
  }

  /**
   * Mengurangi stok produk. Dipanggil Order Service saat membuat order.
   * Pengecekan dan pengurangan dilakukan dalam satu langkah sinkron
   * sehingga dua order tidak dapat melewati batas stok bersamaan.
   */
  async reduceStock(id: number, quantity: number): Promise<ProductResponseDto> {
    const product = this.findOrFail(id);
    if (product.stock < quantity) {
      throw new BadRequestException(
        `Stok tidak cukup. Tersedia: ${product.stock}, diminta: ${quantity}`,
      );
    }
    product.stock -= quantity;
    return this.toResponse(product);
  }

  async remove(id: number): Promise<void> {
    const index = this.products.findIndex(p => p.id === id);
    if (index === -1) {
      throw new NotFoundException(`Produk dengan ID ${id} tidak ditemukan`);
    }
    this.products.splice(index, 1);
  }
}
