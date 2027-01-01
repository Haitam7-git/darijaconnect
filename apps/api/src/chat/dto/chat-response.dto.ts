import { ApiProperty } from '@nestjs/swagger';
import type { ChatLanguage } from '../utils/chat-language.util.js';

export type ChatStatus = 'answered' | 'clarification_needed' | 'insufficient_sources';

export class ChatSourceDto {
  @ApiProperty({ example: 'document-001' })
  documentId!: string;

  @ApiProperty({ example: 'passage-001' })
  passageId!: string;

  @ApiProperty({ example: 'Titre du document source' })
  title!: string;

  @ApiProperty({ example: 'https://www.example.com/source', format: 'uri', description: 'URL de la source documentaire.' })
  url!: string;
}

export class ChatResponseDto {
  @ApiProperty({ example: 'b2f6c1a7-3e5f-4d8b-a4e1-123456789abc' })
  requestId!: string;

  @ApiProperty({
    enum: ['answered', 'clarification_needed', 'insufficient_sources'],
    example: 'insufficient_sources',
  })
  status!: ChatStatus;

  @ApiProperty({
    enum: ['fr', 'ar', 'darija', 'mixed', 'unknown'],
    example: 'fr',
    description: 'Détection heuristique initiale de la langue de la question.',
  })
  language!: ChatLanguage;

  @ApiProperty({
    example: 'Je ne peux pas encore répondre de manière fiable : aucune source administrative officielle et vérifiée n’est connectée au service.',
  })
  answer!: string;

  @ApiProperty({ type: [ChatSourceDto], example: [] })
  sources!: ChatSourceDto[];
}