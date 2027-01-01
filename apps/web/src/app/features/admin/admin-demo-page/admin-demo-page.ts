import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';

type Tab = 'overview' | 'sources' | 'conversations' | 'feedback' | 'rag' | 'settings';
interface PublicSource { id: string; title: string; organization: string; language: string; url: string; version: string; collectedAt: string; publishedAt: string | null; }
interface SourceList { items: PublicSource[]; pagination: {total: number; offset: number; limit: number}; }

@Component({
  selector: 'app-admin-demo-page', standalone: true,
  templateUrl: './admin-demo-page.html', styleUrl: './admin-demo-page.scss',
})
export class AdminDemoPage {
  private readonly http = inject(HttpClient);
  readonly activeTab = signal<Tab>('overview');
  readonly tabs: { key: Tab; title: string; icon: string }[] = [
    { key:'overview', title:"Vue d'ensemble", icon:'▦' },
    { key:'sources', title:'Sources documentaires', icon:'▤' },
    { key:'conversations', title:'Conversations', icon:'▣' },
    { key:'feedback', title:'Retours utilisateurs', icon:'★' },
    { key:'rag', title:'Supervision RAG', icon:'◇' },
    { key:'settings', title:'Configuration', icon:'☷' },
  ];
  readonly sourceItems = signal<PublicSource[]>([]);
  readonly sourceCount = signal<number | null>(null);
  readonly apiError = signal(false);
  readonly loading = signal(true);
  readonly searchText = signal('');
  readonly menuOpen = signal(false);
  readonly selectedSource = signal<PublicSource | null>(null);

  constructor() { this.loadPublicSources(); }

  get sectionTitle(): string { return this.tabs.find(t => t.key === this.activeTab())?.title || 'Administration'; }
  get visibleSources(): PublicSource[] {
    const q = this.searchText().toLocaleLowerCase();
    return this.sourceItems().filter(s => `${s.title} ${s.organization}`.toLocaleLowerCase().includes(q));
  }
  select(tab: Tab): void { this.activeTab.set(tab); this.menuOpen.set(false); }
  loadPublicSources(): void {
    this.apiError.set(false); this.loading.set(true);
    // Safe: endpoint is PUBLIC and returns only APPROVED references. No admin write APIs are called.
    this.http.get<SourceList>(`${environment.apiUrl}/sources?limit=100&offset=0`).subscribe({
      next: data => {this.sourceItems.set(data.items); this.sourceCount.set(data.pagination.total); this.loading.set(false);},
      error: () => {this.apiError.set(true); this.loading.set(false);},
    });
  }
}
