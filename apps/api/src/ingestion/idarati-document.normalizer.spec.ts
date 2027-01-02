import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { IdaratiDocumentNormalizer } from './idarati-document.normalizer.js';
import type { IdaratiProcedureBundle } from './idarati-api.client.js';

const ID = 'dfea8b5a-719c-4dc2-b269-0996748b808b';

const fixture: IdaratiProcedureBundle = {
  procedure: {
    id: ID,
    title: 'Extrait ou copie intégrale de naissance',
    locale: 'fr',
    description: 'Procédure synthétique de test.',
    price: 'Deux dirhams',
    delay: 'Immédiatement',
    averageDelay: 1,
    administrationInCharge: { title: 'Commune' },
    receivingAdministrations: [{ title: 'Commune' }],
    deliveringAdministrations: [{ title: 'Commune' }],
  },
  requiredDocuments: [
    { id: 'doc-1', title: 'Copie de l’acte de naissance' },
    { id: 'doc-2', title: 'Livret de famille' },
  ],
  legalProvisions: [
    { id: 'law-1', content: 'Loi synthétique sur l’état civil' },
  ],
  durations: [
    {
      durationId: 0,
      description: 'Immédiatement',
      durationInDays: 1,
    },
  ],
};

describe('IdaratiDocumentNormalizer', () => {
  const normalizer = new IdaratiDocumentNormalizer();

  it('creates a structured document with source provenance', () => {
    const result = normalizer.normalize(
      fixture,
      new Date('2027-01-02T12:00:00.000Z'),
    );

    expect(result.source.provider).toBe('idarati');
    expect(result.source.externalId).toBe(ID);
    expect(result.source.organization).toBe('Commune');
    expect(result.source.language).toBe('fr');
    expect(result.source.collectedAt).toBe('2027-01-02T12:00:00.000Z');
    expect(result.source.url).toContain(ID);
    expect(result.source.version).toMatch(/^sha256:[a-f0-9]{64}$/);
  });

  it('preserves procedure fields, documents and legal provisions', () => {
    const result = normalizer.normalize(fixture);

    expect(result.content).toContain('Extrait ou copie intégrale');
    expect(result.content).toContain('Deux dirhams');
    expect(result.content).toContain('Copie de l’acte de naissance');
    expect(result.content).toContain('Livret de famille');
    expect(result.content).toContain('Loi synthétique sur l’état civil');
  });

  it('keeps descriptive and numerical delays separate', () => {
    const result = normalizer.normalize(fixture);

    expect(result.content).toContain(
      'Délai communiqué par Idarati : Immédiatement',
    );
    expect(result.content).toContain(
      'Délai moyen (jours, champ averageDelay) : 1',
    );
    expect(result.content).toContain('Délai numérique en jours : 1');
  });

  it('generates a deterministic version for identical content', () => {
    const first = normalizer.normalize(
      fixture,
      new Date('2027-01-02T12:00:00Z'),
    );
    const second = normalizer.normalize(
      fixture,
      new Date('2027-01-03T12:00:00Z'),
    );

    expect(first.source.version).toBe(second.source.version);
  });

  it('changes the version when the source content changes', () => {
    const changed: IdaratiProcedureBundle = {
      ...fixture,
      procedure: {
        ...fixture.procedure,
        price: 'Tarif synthétique modifié',
      },
    };

    expect(normalizer.normalize(fixture).source.version).not.toBe(
      normalizer.normalize(changed).source.version,
    );
  });

  it('rejects an invalid collection date', () => {
    expect(() =>
      normalizer.normalize(fixture, new Date('invalid')),
    ).toThrow(BadRequestException);
  });
});
