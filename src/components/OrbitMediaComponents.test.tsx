import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrbitAnimatedGif, OrbitMediaPicker } from './OrbitMediaComponents';
import { getMicrophonePermissionStatus } from '../lib/orbitMediaUtils';
import * as klipyClient from '../lib/orbitKlipyClient';

vi.mock('../lib/orbitKlipyClient', () => ({
  fetchKlipyTrendingGifs: vi.fn(),
  fetchKlipySearchGifs: vi.fn(),
}));

const mockedTrending = vi.mocked(klipyClient.fetchKlipyTrendingGifs);
const mockedSearch = vi.mocked(klipyClient.fetchKlipySearchGifs);

describe('OrbitMediaPicker & OrbitAnimatedGif', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('loads Klipy trending GIFs by default and sends selected animated GIF', async () => {
    mockedTrending.mockResolvedValue({
      ok: true,
      configured: true,
      page: 1,
      hasNext: false,
      items: [
        {
          id: 'klipy-trend-1',
          slug: 'trend-kutlama',
          title: 'Trend Kutlama',
          previewUrl: 'https://static.klipy.com/ii/t1/sm.webp',
          gifUrl: 'https://static.klipy.com/ii/t1/md.gif',
          source: 'klipy',
        },
      ],
    });

    const onSelectGif = vi.fn();
    render(
      <OrbitMediaPicker
        mode="gif"
        onSelectEmoji={vi.fn()}
        onSelectGif={onSelectGif}
        onClose={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(mockedTrending).toHaveBeenCalledTimes(1);
    });

    const gifImg = await screen.findByAltText('Trend Kutlama');
    expect(gifImg).toHaveAttribute('src', 'https://static.klipy.com/ii/t1/sm.webp');

    fireEvent.click(gifImg.closest('[role="button"]')!);
    expect(onSelectGif).toHaveBeenCalledWith({
      url: 'https://static.klipy.com/ii/t1/md.gif',
      name: 'Trend Kutlama',
    });
  });

  it('supports Turkish GIF search with loading state and empty state', async () => {
    mockedTrending.mockResolvedValue({
      ok: true,
      configured: true,
      page: 1,
      hasNext: false,
      items: [],
    });

    mockedSearch.mockResolvedValueOnce({
      ok: true,
      configured: true,
      page: 1,
      hasNext: false,
      items: [
        {
          id: 'klipy-tr-1',
          slug: 'gunaydin-kahve',
          title: 'Günaydın Kahvesi',
          previewUrl: 'https://static.klipy.com/ii/tr1/sm.webp',
          gifUrl: 'https://static.klipy.com/ii/tr1/md.gif',
          source: 'klipy',
        },
      ],
    });

    render(
      <OrbitMediaPicker
        mode="gif"
        onSelectEmoji={vi.fn()}
        onSelectGif={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const searchInput = screen.getByPlaceholderText(/Türkçe GIF ara/i);
    fireEvent.change(searchInput, { target: { value: 'günaydın' } });

    await waitFor(() => {
      expect(mockedSearch).toHaveBeenCalledWith(
        'günaydın',
        expect.objectContaining({ page: 1, perPage: 24 })
      );
    });

    expect(await screen.findByAltText('Günaydın Kahvesi')).toBeInTheDocument();

    mockedSearch.mockResolvedValueOnce({
      ok: true,
      configured: true,
      page: 1,
      hasNext: false,
      items: [],
    });

    fireEvent.change(searchInput, { target: { value: 'qqqbilinmeyensorguxxx' } });
    expect(await screen.findByText('Hiçbir şey bulamadım.')).toBeInTheDocument();
  });

  it('falls back silently when Klipy is not configured and shows retry banner on API errors', async () => {
    mockedTrending.mockResolvedValueOnce({
      ok: false,
      configured: false,
      page: 1,
      hasNext: false,
      code: 'klipy_not_configured',
      message: 'Canlı GIF akışı şu anda devre dışı.',
      items: [],
    });

    const onSelectGif = vi.fn();
    render(
      <OrbitMediaPicker
        mode="gif"
        onSelectEmoji={vi.fn()}
        onSelectGif={onSelectGif}
        onClose={vi.fn()}
      />
    );

    const fallbackCard = await screen.findByText('Konfeti Kutlaması');
    expect(screen.queryByText(/API anahtarı/i)).not.toBeInTheDocument();
    fireEvent.click(fallbackCard);
    expect(onSelectGif).toHaveBeenCalledWith({
      url: 'gif://orbit-party',
      name: 'Konfeti Kutlaması',
    });

    mockedTrending.mockResolvedValueOnce({
      ok: false,
      configured: true,
      page: 1,
      hasNext: false,
      code: 'upstream_error',
      message: 'Klipy GIF servisinden şu anda yanıt alınamadı.',
      items: [],
    });

    fireEvent.click(screen.getByRole('button', { name: 'GIF akışını yenile' }));
    expect(
      await screen.findByText(/Klipy GIF servisinden şu anda yanıt alınamadı/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tekrar Dene' })).toBeInTheDocument();
  });

  it('filters categorized stickers and sends selected sticker token', () => {
    const onSelectSticker = vi.fn();
    render(
      <OrbitMediaPicker
        mode="sticker"
        onSelectEmoji={vi.fn()}
        onSelectSticker={onSelectSticker}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Kutlama' }));
    expect(screen.getByText('Coşkulu Tilki')).toBeInTheDocument();
    expect(screen.queryByText('Üzgün Tilki')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Coşkulu Tilki'));
    expect(onSelectSticker).toHaveBeenCalledWith('[tilki:coskulu]', 'Coşkulu Tilki');
  });

  it('renders external animated GIF and displays fallback when image fails to load', () => {
    render(
      <OrbitAnimatedGif
        url="https://static.klipy.com/ii/demo/broken.gif"
        name="Bozuk GIF"
      />
    );
    const img = screen.getByAltText('Bozuk GIF');
    fireEvent.error(img);
    expect(screen.getByText('Bozuk GIF')).toBeInTheDocument();
    expect(screen.getByText('GIF')).toBeInTheDocument();
  });

  it('keeps emoji and sticker in one picker without GIF, and renders GIF standalone without emoji or sticker', () => {
    const onSwitchTab = vi.fn();
    const { rerender } = render(
      <OrbitMediaPicker
        mode="emoji"
        allowEmojiTab
        allowStickerTab
        allowGifTab={false}
        onSwitchTab={onSwitchTab}
        onSelectEmoji={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: /Emojiler/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Çıkartma/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /GIF/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Çıkartma/i }));
    expect(onSwitchTab).toHaveBeenCalledWith('sticker');

    mockedTrending.mockResolvedValueOnce({
      ok: true,
      configured: true,
      page: 1,
      hasNext: false,
      items: [],
    });

    rerender(
      <OrbitMediaPicker
        mode="gif"
        allowEmojiTab={false}
        allowStickerTab={false}
        allowGifTab
        onSelectEmoji={vi.fn()}
        onSelectGif={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: /Emojiler/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Çıkartma/i })).not.toBeInTheDocument();
    expect(screen.getByText(/🎞️ GIF/i)).toBeInTheDocument();
  });

  it('detects microphone permission status cleanly across unsupported, prompt, denied, and granted states', async () => {
    const origMediaDevices = navigator.mediaDevices;
    const origPermissions = navigator.permissions;
    const origMediaRecorder = (globalThis as { MediaRecorder?: unknown }).MediaRecorder;

    try {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: undefined,
      });
      expect(await getMicrophonePermissionStatus()).toBe('unsupported');

      (globalThis as { MediaRecorder?: unknown }).MediaRecorder = class {};
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: vi.fn() },
      });

      Object.defineProperty(navigator, 'permissions', {
        configurable: true,
        value: { query: vi.fn().mockResolvedValue({ state: 'prompt' }) },
      });
      expect(await getMicrophonePermissionStatus()).toBe('prompt');

      Object.defineProperty(navigator, 'permissions', {
        configurable: true,
        value: { query: vi.fn().mockResolvedValue({ state: 'denied' }) },
      });
      expect(await getMicrophonePermissionStatus()).toBe('denied');

      Object.defineProperty(navigator, 'permissions', {
        configurable: true,
        value: { query: vi.fn().mockResolvedValue({ state: 'granted' }) },
      });
      expect(await getMicrophonePermissionStatus()).toBe('granted');
    } finally {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: origMediaDevices,
      });
      Object.defineProperty(navigator, 'permissions', {
        configurable: true,
        value: origPermissions,
      });
      (globalThis as { MediaRecorder?: unknown }).MediaRecorder = origMediaRecorder;
    }
  });
});
