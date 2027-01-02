import { createHash } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import type { IdaratiProcedureBundle } from './idarati-api.client.js';

export interface NormalizedDocumentSection {
  heading: string;
  lines: string[];
}

export interface NormalizedIdaratiDocument {
  source: {
    provider: 'idarati';
    externalId: string;
    title: string;
    url: string;
    organization: string | null;
    language: string;
    version: string;
    collectedAt: string;
  };
  sections: NormalizedDocumentSection[];
  content: string;
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim()
    ? value.trim()
    : null;
}

function readNestedTitle(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      if (typeof item !== 'object' || item === null) return null;
      return readString((item as Record<string, unknown>).title);
    })
    .filter((title): title is string => title !== null);
}

@Injectable()
export class IdaratiDocumentNormalizer {
  normalize(
    bundle: IdaratiProcedureBundle,
    collectedAt: Date = new Date(),
  ): NormalizedIdaratiDocument {
    const procedure = bundle.procedure;

    if (
      !procedure.id ||
      !procedure.title.trim() ||
      !procedure.locale.trim() ||
      !Number.isFinite(collectedAt.getTime())
    ) {
      throw new BadRequestException(
        'The Idarati document or collection date is invalid.',
      );
    }

    const sections: NormalizedDocumentSection[] = [];

    const addSection = (heading: string, lines: string[]) => {
      const validLines = lines.filter((line) => line.trim().length > 0);

      if (validLines.length > 0) {
        sections.push({ heading, lines: validLines });
      }
    };

    addSection('Identification de la procédure', [
      `Titre : ${procedure.title}`,
      ...(readString(procedure.description)
        ? [`Description : ${readString(procedure.description)}`]
        : []),
    ]);

    const price = readString(procedure.price);

    addSection(
      'Coût',
      price ? [`Tarif communiqué par Idarati : ${price}`] : [],
    );

    addSection('Délais', [
      ...(readString(procedure.delay)
        ? [`Délai communiqué par Idarati : ${readString(procedure.delay)}`]
        : []),
      ...(typeof procedure.averageDelay === 'number' &&
      Number.isFinite(procedure.averageDelay)
        ? [`Délai moyen (jours, champ averageDelay) : ${procedure.averageDelay}`]
        : []),
    ]);

    const administration =
      typeof procedure.administrationInCharge === 'object' &&
      procedure.administrationInCharge !== null
        ? readString(
            (procedure.administrationInCharge as Record<string, unknown>)
              .title,
          )
        : null;

    addSection(
      'Administration responsable',
      administration ? [administration] : [],
    );

    addSection('Administrations de réception', [
      ...readNestedTitle(procedure.receivingAdministrations),
    ]);

    addSection('Administrations de délivrance', [
      ...readNestedTitle(procedure.deliveringAdministrations),
    ]);

    addSection(
      'Documents requis',
      bundle.requiredDocuments.map((document, index) =>
        `${index + 1}. ${document.title}`,
      ),
    );

    addSection(
      'Références légales',
      bundle.legalProvisions.map((provision, index) =>
        `${index + 1}. ${provision.content}`,
      ),
    );

    addSection(
      'Détail des délais',
      bundle.durations.flatMap((duration) => [
        ...(readString(duration.description)
          ? [`Libellé du délai : ${duration.description}`]
          : []),
        ...(duration.durationInDays !== null
          ? [`Délai numérique en jours : ${duration.durationInDays}`]
          : []),
      ]),
    );

    const content = sections
      .map((section) =>
        `${section.heading}\n${section.lines.join('\n')}`,
      )
      .join('\n\n');

    const url =
      `https://idarati.ma/idarati-procedures/procedures/procedure/` +
      encodeURIComponent(procedure.id);

    const versionHash = createHash('sha256')
      .update(
        JSON.stringify({
          procedureId: procedure.id,
          language: procedure.locale,
          content,
        }),
        'utf8',
      )
      .digest('hex');

    return {
      source: {
        provider: 'idarati',
        externalId: procedure.id,
        title: procedure.title.trim(),
        url,
        organization: administration,
        language: procedure.locale.trim(),
        version: `sha256:${versionHash}`,
        collectedAt: collectedAt.toISOString(),
      },
      sections,
      content,
    };
  }
}
