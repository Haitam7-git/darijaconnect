import { Injectable } from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';

export interface PublicSource {
  id: string;
  title: string;
  url: string;
  organization: string;
  language: string;
  version: string;
  collectedAt: string;
  publishedAt: string | null;
}

interface PublicSourcesPageRow extends QueryResultRow {
  total: number;
  items: PublicSource[];
}

interface PublicSourceRow extends QueryResultRow, PublicSource {}

export interface PublicSourcesPage {
  items: PublicSource[];
  total: number;
}

@Injectable()
export class DocumentsRepository {
  constructor(private readonly database: DatabaseService) {}

  async findApprovedPage(
    limit: number,
    offset: number,
  ): Promise<PublicSourcesPage> {
    const result = await this.database.query<PublicSourcesPageRow>(
      `
        WITH eligible AS MATERIALIZED (
          SELECT
            id,
            title,
            url,
            organization,
            language,
            version,
            collected_at,
            published_at
          FROM public.source_document
          WHERE status = 'approved'
            AND reuse_authorized IS TRUE
        )
        SELECT
          (SELECT count(*)::integer FROM eligible) AS total,
          COALESCE(
            (
              SELECT json_agg(
                json_build_object(
                  'id', page.id,
                  'title', page.title,
                  'url', page.url,
                  'organization', page.organization,
                  'language', page.language,
                  'version', page.version,
                  'collectedAt', to_char(
                    page.collected_at AT TIME ZONE 'UTC',
                    'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
                  ),
                  'publishedAt', CASE
                    WHEN page.published_at IS NULL THEN NULL
                    ELSE to_char(
                      page.published_at AT TIME ZONE 'UTC',
                      'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
                    )
                  END
                )
                ORDER BY page.collected_at DESC, page.id DESC
              )
              FROM (
                SELECT *
                FROM eligible
                ORDER BY collected_at DESC, id DESC
                LIMIT $1 OFFSET $2
              ) AS page
            ),
            '[]'::json
          ) AS items
      `,
      [limit, offset],
    );

    const row = result.rows[0];

    return {
      items: row?.items ?? [],
      total: row?.total ?? 0,
    };
  }

  async findApprovedById(id: string): Promise<PublicSource | null> {
    const result = await this.database.query<PublicSourceRow>(
      `
        SELECT
          id::text AS id,
          title,
          url,
          organization,
          language,
          version,
          to_char(
            collected_at AT TIME ZONE 'UTC',
            'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
          ) AS "collectedAt",
          CASE
            WHEN published_at IS NULL THEN NULL
            ELSE to_char(
              published_at AT TIME ZONE 'UTC',
              'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
            )
          END AS "publishedAt"
        FROM public.source_document
        WHERE id = $1::uuid
          AND status = 'approved'
          AND reuse_authorized IS TRUE
        LIMIT 1
      `,
      [id],
    );

    return result.rows[0] ?? null;
  }
}