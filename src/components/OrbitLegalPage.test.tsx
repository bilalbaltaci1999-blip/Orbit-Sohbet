import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  ORBIT_PRIVACY_PATH,
  ORBIT_TERMS_PATH,
  PRIVACY_POLICY_DOCUMENT,
  TERMS_OF_SERVICE_DOCUMENT,
} from '../lib/orbitLegalContent';
import { OrbitLegalPage } from './OrbitLegalPage';

describe('OrbitLegalPage & legal documents completeness', () => {
  it('defines all 26 required Privacy Policy sections with accurate canonical metadata', () => {
    expect(PRIVACY_POLICY_DOCUMENT.path).toBe('/gizlilik-politikasi');
    expect(PRIVACY_POLICY_DOCUMENT.canonicalUrl).toBe('https://orbitsohbet.com/gizlilik-politikasi');
    expect(PRIVACY_POLICY_DOCUMENT.seoTitle).toBe('Orbit Gizlilik Politikası | Resmî');
    expect(PRIVACY_POLICY_DOCUMENT.sections).toHaveLength(26);

    const ids = PRIVACY_POLICY_DOCUMENT.sections.map((s) => s.id);
    expect(new Set(ids).size).toBe(26);
    expect(PRIVACY_POLICY_DOCUMENT.sections[0].title).toBe('Amaç ve Kapsam');
    expect(PRIVACY_POLICY_DOCUMENT.sections[13].title).toBe('Firebase ve Google Hizmetleri');
    expect(PRIVACY_POLICY_DOCUMENT.sections[21].title).toBe('Kullanıcıların KVKK Kapsamındaki Hakları');
    expect(PRIVACY_POLICY_DOCUMENT.sections[25].title).toBe('Başvuru ve İletişim Yöntemleri');
  });

  it('defines all 28 required Terms of Service sections preserving statutory consumer rights', () => {
    expect(TERMS_OF_SERVICE_DOCUMENT.path).toBe('/hizmet-sartlari');
    expect(TERMS_OF_SERVICE_DOCUMENT.canonicalUrl).toBe('https://orbitsohbet.com/hizmet-sartlari');
    expect(TERMS_OF_SERVICE_DOCUMENT.seoTitle).toBe('Orbit Hizmet Şartları | Resmî');
    expect(TERMS_OF_SERVICE_DOCUMENT.sections).toHaveLength(28);

    const ids = TERMS_OF_SERVICE_DOCUMENT.sections.map((s) => s.id);
    expect(new Set(ids).size).toBe(28);
    expect(TERMS_OF_SERVICE_DOCUMENT.sections[0].title).toBe('Sözleşmenin Amacı ve Kapsamı');
    expect(TERMS_OF_SERVICE_DOCUMENT.sections[23].paragraphs.join(' ')).toContain('6502');
    expect(TERMS_OF_SERVICE_DOCUMENT.sections[26].paragraphs.join(' ')).toContain('Tüketici');
    expect(TERMS_OF_SERVICE_DOCUMENT.sections[27].title).toBe('İletişim');
  });

  it('renders standalone Privacy Policy page with TOC anchors, section IDs, and navigation actions', async () => {
    const user = userEvent.setup();
    const onNavigatePath = vi.fn();

    const { container } = render(
      <OrbitLegalPage docType="privacy" onNavigatePath={onNavigatePath} />
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Gizlilik Politikası' })).toBeInTheDocument();
    expect(screen.getByText('ORB-GP-2026')).toBeInTheDocument();
    expect(screen.getAllByText('11 Aralık 2026').length).toBeGreaterThan(0);
    expect(screen.getByText('Bilal Baltacı')).toBeInTheDocument();
    expect(screen.getByText('Canlı Sürüm (Genel Yayın)')).toBeInTheDocument();
    expect(screen.getByText('Orbit Sohbet (orbitsohbet.com)')).toBeInTheDocument();
    expect(screen.getByText('Orbit Sohbet')).toBeInTheDocument();

    const privacyText = JSON.stringify(PRIVACY_POLICY_DOCUMENT);
    const termsText = JSON.stringify(TERMS_OF_SERVICE_DOCUMENT);
    expect(privacyText).not.toMatch(/\[[A-ZÇĞİÖŞÜ]{3,}[^\]]*\]/);
    expect(termsText).not.toMatch(/\[[A-ZÇĞİÖŞÜ]{3,}[^\]]*\]/);

    for (const section of PRIVACY_POLICY_DOCUMENT.sections) {
      const sectionEl = container.querySelector(`#${section.id}`);
      expect(sectionEl).not.toBeNull();
      const tocLinks = container.querySelectorAll(`a[href="#${section.id}"]`);
      expect(tocLinks.length).toBeGreaterThan(0);
    }

    const homeLinks = screen.getAllByRole('link', { name: 'Orbit Sohbet Ana Sayfasına Dön' });
    expect(homeLinks.length).toBeGreaterThanOrEqual(2);
    expect(homeLinks[homeLinks.length - 1]).toHaveAttribute('href', '/');
    await user.click(homeLinks[homeLinks.length - 1]);
    expect(onNavigatePath).toHaveBeenCalledWith('/');

    const termsNavLinks = screen.getAllByRole('link', { name: /Hizmet Şartları/i });
    expect(termsNavLinks[0]).toHaveAttribute('href', ORBIT_TERMS_PATH);
    await user.click(termsNavLinks[0]);
    expect(onNavigatePath).toHaveBeenCalledWith(ORBIT_TERMS_PATH);
  });

  it('renders standalone Terms of Service page with all 28 section anchors and return links', async () => {
    const user = userEvent.setup();
    const onNavigatePath = vi.fn();

    const { container } = render(
      <OrbitLegalPage docType="terms" onNavigatePath={onNavigatePath} />
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Hizmet Şartları ve Kullanım Koşulları' })
    ).toBeInTheDocument();
    expect(screen.getByText('ORB-HS-2026')).toBeInTheDocument();

    for (const section of TERMS_OF_SERVICE_DOCUMENT.sections) {
      expect(container.querySelector(`#${section.id}`)).not.toBeNull();
      expect(container.querySelectorAll(`a[href="#${section.id}"]`).length).toBeGreaterThan(0);
    }

    const privacyLinks = screen.getAllByRole('link', { name: /Gizlilik Politikası/i });
    expect(privacyLinks[0]).toHaveAttribute('href', ORBIT_PRIVACY_PATH);
    await user.click(privacyLinks[0]);
    expect(onNavigatePath).toHaveBeenCalledWith(ORBIT_PRIVACY_PATH);
  });
});
