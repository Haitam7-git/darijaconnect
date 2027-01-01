import { Injectable, NotFoundException } from '@nestjs/common';
import { ListSourcesQueryDto } from './dto/list-sources-query.dto.js';
import type { SourceResponseDto } from './dto/source-response.dto.js';
import { DocumentsRepository } from './documents.repository.js';

@Injectable()
export class DocumentsService {
  constructor(private readonly repository: DocumentsRepository) {}

  async listSources(query: ListSourcesQueryDto) {
    const page = await this.repository.findApprovedPage(
      query.limit,
      query.offset,
    );

    return {
      items: page.items,
      pagination: {
        limit: query.limit,
        offset: query.offset,
        total: page.total,
      },
    };
  }

  async getSourceById(id: string): Promise<SourceResponseDto> {
    const source = await this.repository.findApprovedById(id);

    if (!source) {
      throw new NotFoundException({
        code: 'SOURCE_NOT_FOUND',
        message: 'Source not found',
      });
    }

    return source;
  }
}