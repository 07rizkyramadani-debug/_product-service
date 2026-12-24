import { Expose, Type } from 'class-transformer';

export class ProductResponseDto {
    @Expose()
    readonly id: number;

    @Expose()
    readonly name: string;

    @Expose()
    readonly slug: string;

    @Expose()
    readonly price: number;

    @Expose()
    readonly stock: number;

    @Expose()
    readonly description?: string;

    @Expose()
    readonly createdBy: number;
}

/** Detail user pembuat produk yang diambil dari User Service. */
export class ProductCreatorDto {
    id: number;
    name: string;
    email: string;
    role: string;
}

/** Produk beserta detail pembuatnya (hasil komunikasi ke User Service). */
export class ProductDetailResponseDto extends ProductResponseDto {
    creator: ProductCreatorDto;
    /** 'user-service' = data segar, 'cache' = fallback saat User Service gagal */
    creatorSource: 'user-service' | 'cache';
}
