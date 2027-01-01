import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { RequestWithId } from '../common/middleware/request-id.middleware.js';
import { ChatRequestDto } from './dto/chat-request.dto.js';
import { ChatResponseDto } from './dto/chat-response.dto.js';
import { ChatService } from './chat.service.js';

@ApiTags('chat')
@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('query')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit a question to DarijaConnect',
    description:
      'Uses the verified-document RAG pipeline when providers are configured and otherwise returns a safe insufficient_sources response.',
  })
  @ApiOkResponse({ type: ChatResponseDto })
  @ApiBadRequestResponse({ description: 'The question or session identifier is invalid.' })
  async query(
    @Body() request: ChatRequestDto,
    @Req() httpRequest: RequestWithId,
  ): Promise<ChatResponseDto> {
    return this.chatService.query(request, httpRequest.id);
  }
}