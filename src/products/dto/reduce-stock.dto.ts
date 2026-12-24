import { IsInt, Min } from 'class-validator';

/** Body untuk PATCH /products/:id/reduce-stock (dipakai Order Service). */
export class ReduceStockDto {
    @IsInt()
    @Min(1)
    readonly quantity: number;
}
