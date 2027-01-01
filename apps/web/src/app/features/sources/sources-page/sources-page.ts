import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';

interface ApprovedSource {
  id: string;
  title: string;
  url: string;
  organization: string;
  language: string;
  version: string;
  collectedAt: string;
  publishedAt: string | null;
}
interface SourceList {
  items: ApprovedSource[];
  pagination: { limit: number; offset: number; total: number };
}

@Component({
  selector: 'app-sources-page',
  standalone: true,
  templateUrl: './sources-page.html',
  styleUrl: './sources-page.scss',
})
export class SourcesPage {
  private readonly http = inject(HttpClient);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly sources = signal<ApprovedSource[]>([]);
  readonly total = signal(0);
  readonly offset = signal(0);
  readonly limit = 12;

  constructor() { this.load(); }

  load(): void {
    this.error.set(false); this.loading.set(true);
    const url = `${environment.apiUrl}/sources?limit=${this.limit}&offset=${this.offset()}`;
    this.http.get<SourceList>(url).subscribe({
      next: (data) => {
        this.sources.set(data.items);
        this.total.set(data.pagination.total);
        this.loading.set(false);
      },
      error: () => { this.error.set(true); this.loading.set(false); },
    });
  }

  previous(): void { if (this.offset() > 0) { this.offset.update(x => Math.max(0, x - this.limit)); this.load(); } }
  next(): void { if (this.offset() + this.limit < this.total()) { this.offset.update(x => x + this.limit); this.load(); } }
}
