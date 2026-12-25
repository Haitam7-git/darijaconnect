import { ApiProperty } from '@nestjs/swagger';

export class SourceResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ format: 'uri' })
  url!: string;

  @ApiProperty()
  organization!: string;

  @ApiProperty({ example: 'fr' })
  language!: string;

  @ApiProperty()
  version!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  collectedAt!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  publishedAt!: string | null;
}

export class SourcesPaginationDto {
  @ApiProperty({ example: 20 })
  limit!: number;

  @ApiProperty({ example: 0 })
  offset!: number;

  @ApiProperty({ example: 42 })
  total!: number;
}

export class SourcesListResponseDto {
  @ApiProperty({ type: [SourceResponseDto] })
  items!: SourceResponseDto[];

  @ApiProperty({ type: SourcesPaginationDto })
  pagination!: SourcesPaginationDto;
}