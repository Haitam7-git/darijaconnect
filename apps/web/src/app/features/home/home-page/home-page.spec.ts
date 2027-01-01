import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { HomePage } from './home-page';

describe('HomePage (Stitch layout)', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({imports: [HomePage], providers: [provideRouter([])]}).compileComponents();
  });
  it('shows a home page with the administrative disclaimer', () => {
    const fixture = TestBed.createComponent(HomePage); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Vos démarches administratives');
    expect(fixture.nativeElement.textContent).toContain('Projet académique');
  });
  it('switches RTL when Arabic is selected', () => {
    const fixture = TestBed.createComponent(HomePage);
    fixture.componentInstance.setLanguage('ar'); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.landing').getAttribute('dir')).toBe('rtl');
  });
  it('opens chat without automatically sending an illustrative question', () => {
    const fixture = TestBed.createComponent(HomePage);
    const router = TestBed.inject(Router);
    const spy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.componentInstance.openChat('Question illustrative');
    expect(spy).toHaveBeenCalledWith(['/chat'], {queryParams:{lang:'fr',question:'Question illustrative'}});
  });
  it('should preserve Darija when navigating to chat', () => {
    const fixture = TestBed.createComponent(HomePage);
    const component = fixture.componentInstance;
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    component.setLanguage('darija');
    component.openChat();

    expect(navigateSpy).toHaveBeenCalledWith(['/chat'], {
      queryParams: {
        lang: 'darija',
      },
    });
  });
});
