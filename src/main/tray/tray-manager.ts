import { deflateSync } from 'node:zlib';
import {
  Menu,
  Tray,
  nativeImage,
  type MenuItemConstructorOptions,
  type NativeImage,
} from 'electron';

export interface TrayActions {
  openDashboard: () => void;
  showPet: () => void;
  hidePet: () => void;
  toggleTracking?: () => void;
  openSettings: () => void;
  quit: () => void;
}

export interface TrayDependencies {
  TrayCtor?: typeof Tray;
  MenuApi?: Pick<typeof Menu, 'buildFromTemplate'>;
  nativeImageApi?: Pick<typeof nativeImage, 'createFromBuffer'>;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    c = (CRC_TABLE[(c ^ buffer[i]!) & 0xff]! ^ (c >>> 8)) >>> 0;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, 'ascii');
  const lenBytes = Buffer.alloc(4);
  lenBytes.writeUInt32BE(data.length, 0);
  const crcBytes = Buffer.alloc(4);
  crcBytes.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);
  return Buffer.concat([lenBytes, typeBytes, data, crcBytes]);
}

function encodeRgbaPng(rgba: Buffer, width: number, height: number): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = deflateSync(raw);
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Generates a crisp 16x16 PNG icon for the Windows system tray:
 * dark charcoal rounded tile with a warm orange cat-ear silhouette.
 * Using PNG via createFromBuffer avoids Windows BGRA channel swapping.
 */
export function createCompanionTrayIcon(
  nativeImageApi: Pick<typeof nativeImage, 'createFromBuffer'> = nativeImage
): NativeImage {
  const size = 16;
  const buffer = Buffer.alloc(size * size * 4, 0);

  const setPixel = (x: number, y: number, r: number, g: number, b: number, a = 255) => {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const idx = (y * size + x) * 4;
    buffer[idx] = r;
    buffer[idx + 1] = g;
    buffer[idx + 2] = b;
    buffer[idx + 3] = a;
  };

  // Rounded dark background tile (#161922)
  for (let y = 1; y < 15; y++) {
    for (let x = 1; x < 15; x++) {
      const isCorner =
        (x === 1 || x === 14) && (y === 1 || y === 14);
      if (!isCorner) {
        setPixel(x, y, 22, 25, 34, 255);
      }
    }
  }

  // Orange cat ears (#f97316)
  const earPixels: Array<[number, number]> = [
    [4, 4], [4, 5], [5, 5],
    [11, 4], [11, 5], [10, 5],
  ];
  for (const [x, y] of earPixels) {
    setPixel(x, y, 249, 115, 22, 255);
  }

  // Orange cat head (#fb923c / #f97316)
  for (let y = 6; y <= 11; y++) {
    for (let x = 4; x <= 11; x++) {
      const edge = x === 4 || x === 11 || y === 11;
      setPixel(x, y, edge ? 234 : 251, edge ? 88 : 146, edge ? 12 : 60, 255);
    }
  }

  // Cat eyes (#111319)
  setPixel(6, 8, 17, 19, 25, 255);
  setPixel(9, 8, 17, 19, 25, 255);
  // Nose highlight (#fed7aa)
  setPixel(7, 10, 254, 215, 170, 255);
  setPixel(8, 10, 254, 215, 170, 255);

  const pngBuffer = encodeRgbaPng(buffer, size, size);
  return nativeImageApi.createFromBuffer(pngBuffer);
}

export function buildTrayMenuTemplate(
  actions: TrayActions,
  petVisible: boolean,
  isTrackingActive?: boolean
): MenuItemConstructorOptions[] {
  const trackingItems: MenuItemConstructorOptions[] =
    actions.toggleTracking && isTrackingActive !== undefined
      ? [
          {
            label: isTrackingActive ? 'Pause Tracking' : 'Resume Tracking',
            click: () => actions.toggleTracking?.(),
          },
          { type: 'separator' },
        ]
      : [];

  return [
    {
      label: 'Open Dashboard',
      click: () => actions.openDashboard(),
    },
    { type: 'separator' },
    ...trackingItems,
    {
      label: 'Show Pet',
      enabled: !petVisible,
      click: () => actions.showPet(),
    },
    {
      label: 'Hide Pet',
      enabled: petVisible,
      click: () => actions.hidePet(),
    },
    { type: 'separator' },
    {
      label: 'Settings',
      click: () => actions.openSettings(),
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => actions.quit(),
    },
  ];
}

export class TrayManager {
  private tray: Tray | null = null;
  private readonly actions: TrayActions;
  private readonly deps: TrayDependencies;

  constructor(actions: TrayActions, deps: TrayDependencies = {}) {
    this.actions = actions;
    this.deps = deps;
  }

  public init(petVisible: boolean, isTrackingActive?: boolean): Tray {
    if (this.tray && !this.tray.isDestroyed()) {
      this.refresh(petVisible, isTrackingActive);
      return this.tray;
    }

    const TrayCtor = this.deps.TrayCtor ?? Tray;
    const icon = createCompanionTrayIcon(this.deps.nativeImageApi);
    const tray = new TrayCtor(icon);
    tray.setToolTip('COMPANION — Desktop Pet & Productivity');
    tray.on('click', () => {
      this.actions.openDashboard();
    });

    this.tray = tray;
    this.refresh(petVisible, isTrackingActive);
    return tray;
  }

  public refresh(petVisible: boolean, isTrackingActive?: boolean): void {
    if (!this.tray || this.tray.isDestroyed()) {
      return;
    }
    const MenuApi = this.deps.MenuApi ?? Menu;
    const template = buildTrayMenuTemplate(
      this.actions,
      petVisible,
      isTrackingActive
    );
    this.tray.setContextMenu(MenuApi.buildFromTemplate(template));
  }

  public destroy(): void {
    if (this.tray && !this.tray.isDestroyed()) {
      this.tray.destroy();
    }
    this.tray = null;
  }
}
