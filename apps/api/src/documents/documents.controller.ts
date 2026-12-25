import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { DocumentsService } from './documents.service.js';
import { ListSourcesQueryDto } from './dto/list-sources-query.dto.js';
import {
  SourceResponseDto,
  SourcesListResponseDto,
} from './dto/source-response.dto.js';

@ApiTags('sources')
@Controller('sources')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get()
  @ApiOperation({
    summary: 'List publicly approved administrative sources',
  })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiOkResponse({ type: SourcesListResponseDto })
  list(@Query() query: ListSourcesQueryDto): Promise<SourcesListResponseDto> {
    return this.documentsService.listSources(query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get metadata for a publicly approved source',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: SourceResponseDto })
  getById(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<SourceResponseDto> {
    return this.documentsService.getSourceById(id);
  }
}