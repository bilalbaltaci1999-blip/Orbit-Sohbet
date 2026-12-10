import React, { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Bell, Plus, Settings, Trash2 } from 'lucide-react';
import {
  auditThemeContrast,
  Avatar,
  AvatarGroup,
  Badge,
  Button,
  Card,
  Checkbox,
  Divider,
  Dropdown,
  Icon,
  IconButton,
  Input,
  ListItem,
  Modal,
  Popover,
  RadioGroup,
  ScrollArea,
  Select,
  Skeleton,
  Slider,
  Switch,
  Tabs,
  Tag,
  Textarea,
  ToastProvider,
  Tooltip,
  useToast,
} from './index';
import { DesignSystemCatalog } from './DesignSystemCatalog';
import { ContextActionSheet } from '../components/modals/ContextActionSheet';

describe('Orbit Design System Contrast & Tokens', () => {
  it.each(['dark', 'midnight', 'light'] as const)(
    'passes WCAG AA contrast audit for %s theme',
    (themeKey) => {
      const results = auditThemeContrast(themeKey);
      expect(results.length).toBeGreaterThanOrEqual(15);
      const failures = results.filter((pair) => !pair.passes);
      expect(failures).toEqual([]);
    }
  );
});

describe('Icon & Button Primitives', () => {
  it('hides decorative icons and exposes accessible label for meaningful icons', () => {
    const { container } = render(
      <div>
        <Icon icon={Bell} />
        <Icon icon={Settings} label="Sistem ayarları" />
      </div>
    );
    const svgs = container.querySelectorAll('svg');
    expect(svgs).toHaveLength(2);
    expect(svgs[0]).toHaveAttribute('aria-hidden', 'true');
    expect(svgs[0]).not.toHaveAttribute('role');
    expect(screen.getByRole('img', { name: 'Sistem ayarları' })).toBeInTheDocument();
  });

  it('supports Button variants, loading, active, disabled and IconButton labels', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <div>
        <Button variant="primary" onClick={onClick}>
          Kaydet
        </Button>
        <Button variant="secondary" active>
          Seçili
        </Button>
        <Button variant="danger" loading>
          Siliniyor
        </Button>
        <IconButton icon={Trash2} label="Mesajı sil" tone="danger" onClick={onClick} />
      </div>
    );

    const saveBtn = screen.getByRole('button', { name: 'Kaydet' });
    await user.click(saveBtn);
    expect(onClick).toHaveBeenCalledTimes(1);

    const activeBtn = screen.getByRole('button', { name: 'Seçili' });
    expect(activeBtn).toHaveAttribute('aria-pressed', 'true');

    const loadingBtn = screen.getByRole('button', { name: 'Siliniyor' });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true');

    const iconBtn = screen.getByRole('button', { name: 'Mesajı sil' });
    await user.click(iconBtn);
    expect(onClick).toHaveBeenCalledTimes(2);
  });
});

describe('Form Controls & Accessibility', () => {
  it('renders Input, Textarea, and Select with labels and error states', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <div>
        <Input label="Kullanıcı Adı" placeholder="ör. orbit" error="Geçersiz ad" />
        <Textarea label="Biyografi" placeholder="Kendinden bahset" />
        <Select
          label="Tema"
          defaultValue="dark"
          onChange={(e) => onSelect(e.target.value)}
          options={[
            { value: 'dark', label: 'Koyu' },
            { value: 'light', label: 'Açık' },
          ]}
        />
      </div>
    );

    const input = screen.getByLabelText('Kullanıcı Adı');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Geçersiz ad');

    const bio = screen.getByLabelText('Biyografi');
    await user.type(bio, 'Merhaba Orbit');
    expect(bio).toHaveValue('Merhaba Orbit');

    const select = screen.getByLabelText('Tema');
    await user.selectOptions(select, 'light');
    expect(onSelect).toHaveBeenCalledWith('light');
  });

  it('toggles Checkbox, RadioGroup, Switch, and Slider cleanly', async () => {
    const user = userEvent.setup();
    function ControlsHarness() {
      const [checked, setChecked] = useState(false);
      const [radio, setRadio] = useState('a');
      const [sw, setSw] = useState(true);
      const [slider, setSlider] = useState(50);
      return (
        <div>
          <Checkbox
            label="Koşulları kabul et"
            checked={checked}
            onCheckedChange={setChecked}
          />
          <RadioGroup
            label="Kalite"
            value={radio}
            onChange={setRadio}
            options={[
              { value: 'a', label: 'Standart' },
              { value: 'b', label: 'Yüksek' },
            ]}
          />
          <Switch label="Gürültü azaltma" checked={sw} onChange={setSw} />
          <Slider
            label="Ses düzeyi"
            min={0}
            max={100}
            value={slider}
            onChange={setSlider}
          />
        </div>
      );
    }

    render(<ControlsHarness />);

    const cb = screen.getByRole('checkbox', { name: 'Koşulları kabul et' });
    expect(cb).not.toBeChecked();
    await user.click(cb);
    expect(cb).toBeChecked();

    const radioHigh = screen.getByRole('radio', { name: 'Yüksek' });
    await user.click(radioHigh);
    expect(radioHigh).toBeChecked();

    const switchEl = screen.getByRole('switch', { name: /Gürültü azaltma/i });
    expect(switchEl).toHaveAttribute('aria-checked', 'true');
    await user.click(switchEl);
    expect(switchEl).toHaveAttribute('aria-checked', 'false');

    const sliderEl = screen.getByRole('slider', { name: 'Ses düzeyi' });
    expect(sliderEl).toHaveAttribute('aria-valuenow', '50');
  });
});

describe('Avatar, Display, Navigation & Tabs', () => {
  it('renders Avatar status labels, AvatarGroup overflow, Badge, Tag, Divider, Skeleton, ScrollArea, Card, and ListItem', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    const onRowClick = vi.fn();

    render(
      <div>
        <Avatar displayName="Deniz Kaya" status="dnd" />
        <AvatarGroup
          max={2}
          items={[
            { id: '1', displayName: 'Ali' },
            { id: '2', displayName: 'Veli' },
            { id: '3', displayName: 'Ayşe' },
          ]}
        />
        <Badge tone="accent">BETA</Badge>
        <Tag onRemove={onRemove}>Tasarım</Tag>
        <Divider label="Veya" />
        <Skeleton lines={2} />
        <ScrollArea maxHeight="120px">
          <Card>
            <ListItem title="Genel Kanal" description="Topluluk sohbeti" onClick={onRowClick} />
          </Card>
        </ScrollArea>
      </div>
    );

    expect(screen.getByText('DK')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Durum: Rahatsız Etme' })).toBeInTheDocument();
    expect(screen.getByLabelText('Ve 1 kullanıcı daha')).toHaveTextContent('+1');
    expect(screen.getByText('BETA')).toBeInTheDocument();
    expect(screen.getByRole('separator')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Etiketi kaldır' }));
    expect(onRemove).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Genel Kanal/i }));
    expect(onRowClick).toHaveBeenCalledTimes(1);
  });

  it('supports keyboard navigation (ArrowRight/ArrowLeft/Home/End) on Tabs', async () => {
    const user = userEvent.setup();
    function TabsHarness() {
      const [val, setVal] = useState('one');
      return (
        <Tabs
          value={val}
          onChange={setVal}
          items={[
            { id: 'one', label: 'Birinci', content: <p>İçerik 1</p> },
            { id: 'two', label: 'İkinci', content: <p>İçerik 2</p> },
            { id: 'three', label: 'Üçüncü', content: <p>İçerik 3</p> },
          ]}
        />
      );
    }

    render(<TabsHarness />);
    const firstTab = screen.getByRole('tab', { name: 'Birinci' });
    firstTab.focus();

    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'İkinci' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('İçerik 2')).toBeInTheDocument();

    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Üçüncü' })).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Birinci' })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('Overlays: Tooltip, Popover, Dropdown, Modal, Toast & Catalog', () => {
  it('opens Tooltip on focus and closes on Escape', async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Yardım metni">
        <button type="button">Odakla</button>
      </Tooltip>
    );

    await user.tab();
    expect(screen.getByRole('button', { name: 'Odakla' })).toHaveFocus();
    expect(screen.getByRole('tooltip')).toHaveTextContent('Yardım metni');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('handles Popover outside click and Dropdown keyboard navigation', async () => {
    const user = userEvent.setup();
    const onSelectItem = vi.fn();

    render(
      <div>
        <button type="button">Dış Alan</button>
        <Popover trigger={<Button>Açılır Kutu</Button>}>
          <p>Popover içeriği</p>
        </Popover>
        <Dropdown
          menuLabel="İşlem menüsü"
          items={[
            { id: 'add', label: 'Ekle', icon: Plus, onSelect: onSelectItem },
            { id: 'del', label: 'Sil', tone: 'danger', onSelect: onSelectItem },
          ]}
          trigger={({ buttonProps }) => (
            <Button {...buttonProps}>Menü</Button>
          )}
        />
      </div>
    );

    await user.click(screen.getByRole('button', { name: 'Açılır Kutu' }));
    expect(screen.getByText('Popover içeriği')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dış Alan' }));
    expect(screen.queryByText('Popover içeriği')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Menü' }));
    const addItem = screen.getByRole('menuitem', { name: 'Ekle' });
    expect(addItem).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Sil' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onSelectItem).toHaveBeenCalledTimes(1);
  });

  it('traps focus in Modal, closes on Escape & backdrop, and restores focus', async () => {
    const user = userEvent.setup();
    function ModalHarness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <Button onClick={() => setOpen(true)}>Modalı Aç</Button>
          <Modal open={open} onClose={() => setOpen(false)} title="Test Başlığı">
            <Input label="Alan" />
            <Button>İkinci Buton</Button>
          </Modal>
        </div>
      );
    }

    render(<ModalHarness />);
    const trigger = screen.getByRole('button', { name: 'Modalı Aç' });
    await user.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Test Başlığı' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(trigger).toHaveFocus();

    await user.click(trigger);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByTestId('orbit-modal-backdrop'));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('renders ToastProvider toasts and dismisses them', async () => {
    const user = userEvent.setup();
    function ToastHarness() {
      const { toast } = useToast();
      return (
        <Button onClick={() => toast({ title: 'Başarılı', description: 'Kaydedildi', tone: 'success', durationMs: 0 })}>
          Bildirim Göster
        </Button>
      );
    }

    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Bildirim Göster' }));
    expect(screen.getByRole('status')).toHaveTextContent('Başarılı');
    await user.click(screen.getByRole('button', { name: 'Bildirimi kapat' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('renders DesignSystemCatalog without errors across sections', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <DesignSystemCatalog />
      </ToastProvider>
    );

    expect(screen.getByText(/Orbit Tasarım Sistemi/i)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Form' }));
    expect(screen.getByLabelText('Kanal Adı')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Katmanlar' }));
    expect(screen.getByRole('button', { name: 'Örnek Modal Aç' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Yapı' }));
    expect(screen.getByRole('group', { name: /kullanıcı/i })).toBeInTheDocument();
  });

  it('renders ContextActionSheet with grouped cards, topSlot, hideHeader, and handles action clicks', async () => {
    const user = userEvent.setup();
    const onReply = vi.fn();
    const onDelete = vi.fn();
    const onClose = vi.fn();

    render(
      <ContextActionSheet
        open
        hideHeader
        title="Mesaj İşlemleri"
        topSlot={<div>Hızlı Tepkiler</div>}
        items={[
          {
            id: 'reply',
            group: 'primary',
            label: 'Yanıtla',
            icon: <Plus className="w-4 h-4" />,
            onClick: onReply,
          },
          {
            id: 'reminder',
            group: 'utility',
            label: 'Hatırlatıcı Oluştur',
            hasSubmenu: true,
            onClick: vi.fn(),
          },
          {
            id: 'delete',
            group: 'danger',
            label: 'Mesajı Sil',
            tone: 'danger',
            icon: <Trash2 className="w-4 h-4" />,
            onClick: onDelete,
          },
        ]}
        onClose={onClose}
      />
    );

    expect(screen.getByText('Hızlı Tepkiler')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kapat' })).not.toBeInTheDocument();
    expect(screen.getByText('Hatırlatıcı Oluştur')).toBeInTheDocument();
    expect(screen.getByText('Mesajı Sil')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Yanıtla' }));
    expect(onReply).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
