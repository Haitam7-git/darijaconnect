import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ChatRequestDto {
  @ApiProperty({
    minLength: 1,
    maxLength: 2000,
    example: 'Comment obtenir un passeport biométrique marocain ?',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  question!: string;

  @ApiPropertyOptional({
    maxLength: 128,
    description: 'Identifiant de session opaque et non nominatif. Il n’est pas persisté par le fallback actuel.',
    example: 'session-123456',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'sessionId must contain at least one non-whitespace character' })
  @MaxLength(128)
  sessionId?: string;
}